import { brandOwning, brandSendsFrom, brandsMentioned, lookalikeOf } from '../brands.js';
import { FREEMAIL, hostInfo } from '../domains.js';
import type { ParsedEmail, ScoreOptions, Signal } from '../types.js';

const EMAIL_IN_NAME = /[\w.+-]+@([\w-]+\.)+[a-z]{2,}/i;

export function senderSignals(email: ParsedEmail, options: ScoreOptions): Signal[] {
  const out: Signal[] = [];
  const { from, auth } = email;
  if (!from.address) return out;
  const fromIsFreemail = FREEMAIL.has(from.domain);

  // One signal for the worst authentication result, so SPF and DKIM failing together count once.
  if (auth.dmarc === 'fail') {
    out.push({
      id: 'sender.dmarc_fail',
      weight: 0.6,
      reason: `Failed the check that proves it came from ${from.domain} (DMARC), so the sender address is probably forged.`,
    });
  } else if ((auth.spf === 'fail' || auth.spf === 'softfail') && auth.dkim !== 'pass') {
    out.push({
      id: 'sender.spf_fail',
      weight: 0.35,
      reason: `Sent from a server ${from.domain} has not authorised, and it carries no valid signature.`,
    });
  } else if (auth.dkim === 'fail') {
    out.push({ id: 'sender.dkim_fail', weight: 0.2, reason: 'Its digital signature does not verify.' });
  }

  const lookalike = lookalikeOf(from.domain);
  if (lookalike) {
    out.push({
      id: 'sender.lookalike_domain',
      weight: 0.75,
      floor: 7,
      reason: `The sender's domain ${from.domain} imitates ${lookalike.brand.name} but does not belong to it.`,
    });
  }

  const impersonated = brandsMentioned(from.name).find((b) => !brandSendsFrom(b, from.domain));
  if (impersonated && !lookalike) {
    out.push({
      id: 'sender.display_name_brand',
      weight: fromIsFreemail ? 0.7 : 0.55,
      reason: `The sender name says "${from.name}" but the address is at ${from.domain}, which does not belong to ${impersonated.name}.`,
    });
  }

  const nameAddress = from.name.match(EMAIL_IN_NAME)?.[0].toLowerCase();
  if (nameAddress && nameAddress !== from.address) {
    out.push({
      id: 'sender.name_shows_other_address',
      weight: 0.5,
      reason: `The sender name displays ${nameAddress}, but the message really comes from ${from.address}.`,
    });
  }

  const reply = email.replyTo.find((r) => r.domain && r.domain !== from.domain);
  if (reply) {
    const toFreemail = FREEMAIL.has(reply.domain) && !fromIsFreemail;
    out.push({
      id: 'sender.reply_to_mismatch',
      weight: toFreemail ? 0.45 : 0.2,
      reason: `Replies go to ${reply.address}, not to the ${from.domain} address it claims to come from.`,
    });
  }

  if (options.knownSenders && !isKnown(email, options.knownSenders)) {
    out.push({ id: 'sender.first_time', weight: 0.1, reason: `You have not corresponded with ${from.address} before.` });
  }

  return out;
}

function isKnown(email: ParsedEmail, known: string[]): boolean {
  const entries = new Set(known.map((k) => k.trim().toLowerCase()).filter(Boolean));
  if (entries.has(email.from.address)) return true;
  // A whole domain counts as known only when it is an organisation's own, not a public mail provider.
  return !FREEMAIL.has(email.from.domain) && (entries.has(email.from.domain) || entries.has(hostInfo(email.from.host).host));
}

/** True when every link stays on the sender's own domain (or its brand's other domains). */
export function linksStayWithSender(email: ParsedEmail): boolean {
  const brand = brandOwning(email.from.domain);
  return email.links.every((l) => l.domain === email.from.domain || (brand?.domains.includes(l.domain) ?? false));
}
