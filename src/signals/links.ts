import { brandInSubdomain, lookalikeOf } from '../brands.js';
import { hostInfo, isFreeHosted, SHORTENERS, SUSPICIOUS_TLDS } from '../domains.js';
import type { Link, ParsedEmail, Signal } from '../types.js';

export const ARCHIVE_EXT = /\.(zip|rar|7z|tar|tgz|gz|bz2|xz|cab|ace)$/i;
export const EXECUTABLE_EXT =
  /\.(exe|scr|com|pif|bat|cmd|ps1|vbs|vbe|js|jse|wsf|wsh|hta|lnk|jar|msi|msix|appx|dmg|pkg|app|iso|img|vhd|vhdx|apk|deb|rpm|sh|command|scpt|reg|dll|chm)$/i;

const DOMAIN_IN_TEXT = /\b((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?#]|\b)/i;

function downloadName(link: Link): string | null {
  try {
    const last = decodeURIComponent(new URL(link.href).pathname).split('/').pop() ?? '';
    return ARCHIVE_EXT.test(last) || EXECUTABLE_EXT.test(last) ? last : null;
  } catch {
    return null;
  }
}

/** The domain a link's visible text claims to go to, when the text is itself an address. */
function claimedDomain(link: Link): string | null {
  if (!link.text || /\s/.test(link.text.trim())) return null;
  const match = link.text.match(DOMAIN_IN_TEXT);
  if (!match) return null;
  const info = hostInfo(match[1]!);
  // Words like "invoice.pdf" look like domains; a real one ends in a registered TLD.
  return info.realSuffix ? info.domain : null;
}

export function linkSignals(email: ParsedEmail): Signal[] {
  const out: Signal[] = [];
  const once = (signal: Signal) => {
    if (!out.some((s) => s.id === signal.id)) out.push(signal);
  };

  for (const link of email.links) {
    const info = hostInfo(link.host);
    let url: URL;
    try {
      url = new URL(link.href);
    } catch {
      continue;
    }

    if (url.username || url.password) {
      once({
        id: 'link.hidden_destination',
        weight: 0.6,
        reason: `A link is written to look like it goes to "${url.username}" but really goes to ${link.host}.`,
      });
    }

    if (info.isIp) {
      once({ id: 'link.ip_address', weight: 0.5, reason: `A link goes to a bare IP address (${link.host}) instead of a named site.` });
    }

    if (link.host.split('.').some((l) => l.startsWith('xn--'))) {
      once({
        id: 'link.punycode',
        weight: 0.4,
        reason: `A link uses look-alike international characters in its address (${link.host}).`,
      });
    }

    const lookalike = lookalikeOf(link.domain);
    if (lookalike) {
      once({
        id: 'link.lookalike_domain',
        weight: 0.7,
        floor: 6,
        reason: `A link goes to ${link.domain}, which imitates ${lookalike.brand.name} but does not belong to it.`,
      });
    }

    const sub = brandInSubdomain(link.host);
    if (sub && !lookalike) {
      once({
        id: 'link.brand_in_subdomain',
        weight: sub.fullDomain ? 0.65 : 0.4,
        reason: `A link puts "${sub.brand.name}" at the front of its address (${link.host}), but the site is really ${link.domain}.`,
      });
    }

    const claimed = claimedDomain(link);
    if (claimed && claimed !== link.domain) {
      once({
        id: 'link.text_mismatch',
        weight: 0.35,
        reason: `A link displays ${claimed} but actually goes to ${link.domain}.`,
      });
    }

    const file = downloadName(link);
    if (file) {
      once({
        id: 'link.direct_download',
        weight: 0.35,
        reason: `A link downloads a file (${file}) rather than opening a page.`,
      });
    }

    if (SHORTENERS.has(link.domain) || SHORTENERS.has(link.host)) {
      once({ id: 'link.shortener', weight: 0.2, reason: `A link is shortened (${link.host}), which hides where it really goes.` });
    }

    if (SUSPICIOUS_TLDS.has(info.suffix.split('.').pop() ?? '')) {
      once({
        id: 'link.suspicious_tld',
        weight: 0.2,
        reason: `A link goes to a .${info.suffix} address (${link.domain}), a kind often used for throwaway scam sites.`,
      });
    }

    if (isFreeHosted(link.host)) {
      once({
        id: 'link.free_hosting',
        weight: 0.15,
        reason: `A link goes to a page on free hosting (${link.host}) that anyone can set up in minutes.`,
      });
    }
  }

  return out;
}
