import { parseEmail } from './parse.js';
import { combine } from './score.js';
import { attachmentSignals } from './signals/attachments.js';
import { contentSignals } from './signals/content.js';
import { linkSignals } from './signals/links.js';
import { senderSignals } from './signals/sender.js';
import type { LlmAssessment, LlmInput, ParsedEmail, ScoreOptions, Signal, Verdict } from './types.js';

export type * from './types.js';
export { parseEmail } from './parse.js';
export { levelFor } from './score.js';

/** Body text sent to the LLM. Long newsletters are cut here and flagged as cut. */
const LLM_BODY_LIMIT = 12_000;
const LLM_LINK_LIMIT = 25;

export function ruleSignals(email: ParsedEmail, options: ScoreOptions = {}): Signal[] {
  return [...senderSignals(email, options), ...linkSignals(email), ...attachmentSignals(email), ...contentSignals(email)];
}

export function llmInputFor(email: ParsedEmail, signals: Signal[]): LlmInput {
  return {
    from: { name: email.from.name, address: email.from.address },
    replyTo: email.replyTo.map((r) => r.address),
    authentication: email.auth.present
      ? { spf: email.auth.spf, dkim: email.auth.dkim, dmarc: email.auth.dmarc }
      : 'not available',
    subject: email.subject,
    links: email.links.slice(0, LLM_LINK_LIMIT).map((l) => ({ text: l.text, goesTo: l.href })),
    attachments: email.attachments.map((a) => a.filename || `(unnamed ${a.mimeType})`),
    body: email.text.slice(0, LLM_BODY_LIMIT),
    bodyTruncated: email.text.length > LLM_BODY_LIMIT,
    ruleFindings: signals.map((s) => s.reason),
  };
}

/**
 * Scores a raw RFC 822 email (the contents of an .eml file).
 *
 * The rule-based checks always run, locally. Without `options.llm` that is the
 * whole verdict and nothing leaves the machine.
 *
 * With `options.llm`, the email is sent for a second opinion only when the
 * rules are unsure (a "caution" score), unless `llmMode` is `always`. If the
 * call fails, the verdict falls back to the rules and records why in `llmError`.
 */
export async function scoreEmail(raw: string | ArrayBuffer | Uint8Array, options: ScoreOptions = {}): Promise<Verdict> {
  const email = await parseEmail(raw);
  const signals = ruleSignals(email, options);
  const byRules = combine(email, signals);

  if (!options.llm) return byRules;
  if ((options.llmMode ?? 'uncertain') === 'uncertain' && byRules.level !== 'caution') {
    return { ...byRules, llmStatus: 'not_needed' };
  }

  let llm: LlmAssessment;
  try {
    llm = await options.llm(llmInputFor(email, signals));
  } catch (err) {
    return { ...byRules, llmStatus: 'failed', llmError: err instanceof Error ? err.message : String(err) };
  }
  return combine(email, signals, llm, { status: 'used' });
}
