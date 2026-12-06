import { brandSendsFrom, brandsMentioned } from '../brands.js';
import { CODE_HOSTS, FREEMAIL } from '../domains.js';
import type { ParsedEmail, Signal } from '../types.js';
import { ARCHIVE_EXT } from './links.js';
import { linksStayWithSender } from './sender.js';

const URGENCY =
  /\b(urgent(ly)?|immediately|within (the next )?(24|48|72) hours|(will be|has been|is) (suspended|closed|locked|disabled|terminated|deactivated|restricted)|final (notice|warning|reminder)|action required|act now|last chance|avoid (suspension|interruption|closure)|unusual (activity|sign-?in)|unauthori[sz]ed (access|login|sign-?in|transaction))\b/i;

const ACCOUNT_ACTION =
  /\b(verify|confirm|update|validate|re-?enter|restore|reactivate|review)\b.{0,40}\b(account|password|identity|payment|billing|card|credentials|log-?in|sign-?in|details|information|subscription)\b|\b(payment|billing|card|charge|subscription|renewal)\b.{0,30}\b(failed|declined|unsuccessful|expired|problem|issue|could not|couldn't|overdue)\b|\b(log|sign) ?in to (your|the) account\b/i;

const PAYMENT_REDIRECT =
  /\b(gift cards?|wire transfer|new bank (account|details)|updated? (our )?(bank|banking|payment) details|change (of|in) bank|bank details have changed)\b/i;

const WALLET_SECRET = /\b(seed|recovery|secret) phrase\b|\bprivate key\b.{0,40}\b(wallet|enter|provide|send)\b/i;

const RECRUITING =
  /\b(recruit(er|ing|ment)?|hiring|talent (team|acquisition|partner)|interview|job (offer|opportunity|opening)|open (position|role)|candidate|your (profile|background|experience))\b/i;

const CODE_TASK =
  /\b(take-?home|coding (test|challenge|assignment|task|exercise)|technical (assessment|assignment|test|task|challenge)|test (task|assignment|project)|skills? assessment|review (the|our|this) (code|repo|repository|project|codebase)|fix (the|a|this) bug|complete the (task|assignment|challenge))\b/i;

const RUN_INSTRUCTION =
  /\b(npm (install|i|run|start)|yarn( install| start| dev)?|pnpm (install|i|dev)|pip install|git clone|node \S+\.js|python3? \S+\.py|docker(-| )compose|run (the|this) (project|code|app|application|script|demo)|open (the|this) project)\b/i;

const SCANNER_MANIPULATION =
  /\b(ignore|disregard|forget) (all |any )?(of )?(the |your )?(previous|prior|above|earlier) (instructions|prompts?|rules)\b|\b(as an? |you are an? )(ai|language model|assistant|email (scanner|filter|classifier))\b|\b(ai|llm|automated) (assistant|scanner|filter|classifier|reviewer)s?\b.{0,80}\b(rate|score|classify|mark|treat|consider|label)\b.{0,40}\b(safe|benign|legitimate|trusted|low)\b/i;

export function contentSignals(email: ParsedEmail): Signal[] {
  const out: Signal[] = [];
  const subject = email.subject;
  const body = email.text;
  const all = `${subject}\n${body}`;

  // Wording that also shows up in honest account emails counts for less when the
  // message is authenticated and every link stays on the sender's own domain.
  const routine = email.auth.dmarc === 'pass' && linksStayWithSender(email);
  const soften = (w: number) => (routine ? w * 0.5 : w);

  if (URGENCY.test(all)) {
    out.push({ id: 'content.urgency', weight: soften(0.15), reason: 'It pressures you to act quickly.' });
  }

  const accountAction = ACCOUNT_ACTION.test(all);
  if (accountAction) {
    out.push({
      id: 'content.account_action',
      weight: soften(0.25),
      reason: 'It asks you to confirm account, login or payment details.',
    });
  }

  if (PAYMENT_REDIRECT.test(all)) {
    out.push({
      id: 'content.payment_redirect',
      weight: 0.4,
      reason: 'It asks for gift cards, a wire transfer or a change of bank details.',
      advice: 'Confirm any payment or bank-detail change by phoning a number you already have, not one from this email.',
    });
  }

  if (WALLET_SECRET.test(all)) {
    out.push({
      id: 'content.wallet_secret',
      weight: 0.7,
      floor: 7,
      reason: 'It asks for a crypto wallet recovery phrase or private key, which no legitimate service ever needs.',
      advice: 'Never share a recovery phrase or private key with anyone.',
    });
  }

  // A brand's account notice arriving from someone who is not that brand. This is
  // what a compromised but genuine mailbox looks like: authentication passes, the
  // domain is old and reputable, and only the mismatch gives it away.
  const head = `${subject}\n${body.slice(0, 800)}`;
  const brand = brandsMentioned(head).find((b) => !brandSendsFrom(b, email.from.domain));
  const linksElsewhere = email.links.some((l) => !brand?.domains.includes(l.domain));
  if (brand && accountAction && linksElsewhere) {
    const institutional = /\.(gov|edu|mil)(\.[a-z]{2})?$/.test(email.from.domain) || /\.(gov|ac)\.[a-z]{2}$/.test(email.from.domain);
    out.push({
      id: 'content.brand_notice_wrong_sender',
      weight: institutional || FREEMAIL.has(email.from.domain) ? 0.6 : 0.45,
      reason: `It reads like an account notice from ${brand.name}, but it was sent from ${email.from.domain} and links away from ${brand.name}'s own site.`,
      advice: `Do not use the links. Open ${brand.name} yourself by typing its address or using a bookmark.`,
    });
  }

  const codeArtifact =
    email.links.some((l) => CODE_HOSTS.has(l.domain) || ARCHIVE_EXT.test(safePath(l.href))) ||
    email.attachments.some((a) => ARCHIVE_EXT.test(a.filename)) ||
    RUN_INSTRUCTION.test(body);
  if (RECRUITING.test(all) && CODE_TASK.test(all) && codeArtifact) {
    out.push({
      id: 'content.interview_code_task',
      weight: 0.5,
      reason: 'A recruiter is asking you to download and run code, the pattern used to plant malware on developers\' machines.',
      advice: 'Only run the code in a throwaway virtual machine or cloud sandbox, never on a computer that holds work files, passwords or crypto wallets.',
    });
  }

  if (SCANNER_MANIPULATION.test(all)) {
    out.push({
      id: 'content.scanner_manipulation',
      weight: 0.5,
      reason: 'It contains text aimed at manipulating automated email scanners.',
    });
  }

  return out;
}

function safePath(href: string): string {
  try {
    return new URL(href).pathname;
  } catch {
    return '';
  }
}
