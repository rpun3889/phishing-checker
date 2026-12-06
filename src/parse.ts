import PostalMime from 'postal-mime';
import { Parser } from 'htmlparser2';
import { hostInfo } from './domains.js';
import type { AttachmentInfo, AuthResult, Link, Mailbox, ParsedEmail } from './types.js';

type Raw = string | ArrayBuffer | Uint8Array;

function mailbox(name: string | undefined, address: string | undefined): Mailbox {
  const addr = (address ?? '').trim().toLowerCase();
  const host = addr.includes('@') ? addr.slice(addr.lastIndexOf('@') + 1) : '';
  return { name: (name ?? '').trim(), address: addr, host, domain: host ? hostInfo(host).domain : '' };
}

const AUTH_VALUES = new Set<AuthResult>(['pass', 'fail', 'softfail', 'neutral', 'none']);

function authValue(header: string, method: 'spf' | 'dkim' | 'dmarc'): AuthResult {
  const results = [...header.matchAll(new RegExp(`\\b${method}=([a-z]+)`, 'gi'))].map((m) => m[1]!.toLowerCase());
  if (results.length === 0) return 'unknown';
  // A message can carry several DKIM signatures; one that verifies is enough.
  if (results.includes('pass')) return 'pass';
  const first = results[0] as AuthResult;
  return AUTH_VALUES.has(first) ? first : 'unknown';
}

/**
 * Only the topmost Authentication-Results header is read: receiving servers
 * prepend theirs, so anything lower down may have been written by the sender.
 */
function parseAuth(headers: { key: string; value: string }[]): ParsedEmail['auth'] {
  const top = headers.find((h) => h.key === 'authentication-results');
  if (!top) return { present: false, spf: 'unknown', dkim: 'unknown', dmarc: 'unknown' };
  return {
    present: true,
    spf: authValue(top.value, 'spf'),
    dkim: authValue(top.value, 'dkim'),
    dmarc: authValue(top.value, 'dmarc'),
  };
}

function toLink(href: string, text: string): Link | null {
  let url: URL;
  try {
    url = new URL(href.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const info = hostInfo(url.hostname);
  return { href: url.href, text: text.replace(/\s+/g, ' ').trim(), host: info.host, domain: info.domain };
}

/** Pulls the visible text and every anchor out of an HTML body. */
function readHtml(html: string): { text: string; links: Link[] } {
  const links: Link[] = [];
  const textParts: string[] = [];
  let anchor: { href: string; text: string } | null = null;
  let skipDepth = 0;
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        if (name === 'script' || name === 'style' || name === 'head') skipDepth++;
        if (name === 'a' && attrs.href) anchor = { href: attrs.href, text: '' };
        if (name === 'br' || name === 'p' || name === 'div' || name === 'tr' || name === 'li') textParts.push('\n');
      },
      ontext(data) {
        if (skipDepth > 0) return;
        textParts.push(data);
        if (anchor) anchor.text += data;
      },
      onclosetag(name) {
        if (name === 'script' || name === 'style' || name === 'head') skipDepth = Math.max(0, skipDepth - 1);
        if (name === 'a' && anchor) {
          const link = toLink(anchor.href, anchor.text);
          if (link) links.push(link);
          anchor = null;
        }
      },
    },
    { decodeEntities: true },
  );
  parser.write(html);
  parser.end();
  const text = textParts.join('').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
  return { text, links };
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/gi;

function attachmentSize(content: ArrayBuffer | Uint8Array | string): number {
  return typeof content === 'string' ? content.length : content.byteLength;
}

export async function parseEmail(raw: Raw): Promise<ParsedEmail> {
  const mail = await PostalMime.parse(raw);

  const html = mail.html ? readHtml(mail.html) : { text: '', links: [] };
  const text = (mail.text ?? '').trim() || html.text;

  const links = [...html.links];
  const seen = new Set(links.map((l) => l.href));
  for (const match of (mail.text ?? '').matchAll(URL_IN_TEXT)) {
    const link = toLink(match[0].replace(/[.,;:!?]+$/, ''), '');
    if (link && !seen.has(link.href)) {
      seen.add(link.href);
      links.push(link);
    }
  }

  const attachments: AttachmentInfo[] = mail.attachments
    // Inline images referenced from the HTML are part of the layout, not files the reader is asked to open.
    .filter((a) => !(a.related && a.mimeType.startsWith('image/')))
    .map((a) => ({ filename: a.filename ?? '', mimeType: a.mimeType, size: attachmentSize(a.content) }));

  const fromAddr = mail.from && 'address' in mail.from ? mail.from : undefined;

  return {
    subject: mail.subject ?? '',
    from: mailbox(fromAddr?.name, fromAddr?.address),
    replyTo: (mail.replyTo ?? []).flatMap((a) => (a.address ? [mailbox(a.name, a.address)] : [])),
    returnPath: mail.returnPath ?? null,
    auth: parseAuth(mail.headers),
    text,
    links,
    attachments,
  };
}
