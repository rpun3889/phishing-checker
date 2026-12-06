import type { Level, LlmAssessment, LlmStatus, ParsedEmail, Signal, Verdict } from './types.js';

/** How much of the score a maximally alarmed LLM can contribute on its own. */
const LLM_MAX_WEIGHT = 0.9;

export function levelFor(score: number): Level {
  if (score >= 7) return 'high';
  if (score >= 4) return 'caution';
  return 'low';
}

/**
 * Signals combine as a noisy-OR: each one removes a share of the remaining
 * doubt, so several weak signs add up but nothing overshoots 10.
 *
 * The LLM's view enters as one more signal. It can therefore only raise the
 * score, never lower what the rules found, and a floor set by a rule holds
 * whatever the LLM says. An email that talks the model into "this is safe"
 * gains nothing by it.
 */
export function combine(
  email: ParsedEmail,
  ruleSignals: Signal[],
  llm: LlmAssessment | null = null,
  llmRun: { status: LlmStatus; error?: string } = { status: 'off' },
): Verdict {
  const signals = [...ruleSignals];

  if (llm) {
    if (llm.risk >= 3) {
      signals.push({
        id: 'llm.assessment',
        weight: (llm.risk / 10) * LLM_MAX_WEIGHT,
        reason: llm.reasons[0] ?? `It looks like ${llm.category.replace('_', ' ')}.`,
      });
    }
    if (llm.injectionAttempt && !signals.some((s) => s.id === 'content.scanner_manipulation')) {
      signals.push({
        id: 'content.scanner_manipulation',
        weight: 0.5,
        reason: 'It contains text aimed at manipulating automated email scanners.',
      });
    }
  }

  const doubt = signals.reduce((remaining, s) => remaining * (1 - Math.min(Math.max(s.weight, 0), 1)), 1);
  const floor = Math.max(0, ...signals.map((s) => s.floor ?? 0));
  const score = Math.min(10, Math.max(Math.round((1 - doubt) * 10), floor));

  signals.sort((a, b) => b.weight - a.weight);

  // The LLM's reasons name specifics and read best, so they lead when it is
  // worried; the strongest rule findings fill whatever room is left.
  const reasons: string[] = [];
  if (llm && llm.risk >= 4) reasons.push(...llm.reasons.slice(0, 2));
  for (const s of signals) {
    if (reasons.length >= 3) break;
    if (s.id !== 'llm.assessment' && !reasons.includes(s.reason)) reasons.push(s.reason);
  }

  const advice = [...new Set(signals.flatMap((s) => (s.advice ? [s.advice] : [])))];

  return {
    score,
    level: levelFor(score),
    reasons: score === 0 ? [] : reasons.slice(0, 3),
    advice,
    signals,
    llm,
    llmStatus: llmRun.status,
    ...(llmRun.error ? { llmError: llmRun.error } : {}),
    email: { subject: email.subject, from: email.from.name ? `${email.from.name} <${email.from.address}>` : email.from.address },
  };
}
