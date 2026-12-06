export type AuthResult = 'pass' | 'fail' | 'softfail' | 'neutral' | 'none' | 'unknown';

export interface Mailbox {
  name: string;
  address: string;
  /** Full host part of the address, lowercased. */
  host: string;
  /** Registrable domain (eTLD+1), e.g. "example.co.uk". Falls back to host. */
  domain: string;
}

export interface Link {
  href: string;
  /** Visible link text; empty for URLs found in plain text. */
  text: string;
  host: string;
  /** Registrable domain, or the host itself for IPs and unknown shapes. */
  domain: string;
}

export interface AttachmentInfo {
  filename: string;
  mimeType: string;
  size: number;
}

export interface ParsedEmail {
  subject: string;
  from: Mailbox;
  replyTo: Mailbox[];
  returnPath: string | null;
  auth: {
    /** False when the message carries no Authentication-Results header. */
    present: boolean;
    spf: AuthResult;
    dkim: AuthResult;
    dmarc: AuthResult;
  };
  /** Plain-text body (the text part, or the HTML part with tags stripped). */
  text: string;
  links: Link[];
  attachments: AttachmentInfo[];
}

export interface Signal {
  id: string;
  /** Contribution to the score, 0..1. Signals combine as a noisy-OR. */
  weight: number;
  /** Minimum final score (0..10) this signal guarantees, whatever else is found. */
  floor?: number;
  /** One sentence for the recipient, in plain language. */
  reason: string;
  /** What to do about it, when there is something specific to do. */
  advice?: string;
}

export type LlmCategory = 'benign' | 'marketing' | 'suspicious' | 'phishing' | 'malware_lure' | 'scam';

export interface LlmAssessment {
  claimedSender: string;
  identityConsistent: 'yes' | 'no' | 'unclear';
  requestedActions: string[];
  category: LlmCategory;
  /** 0..10 */
  risk: number;
  reasons: string[];
  injectionAttempt: boolean;
}

/** The view of an email handed to the LLM step. */
export interface LlmInput {
  from: { name: string; address: string };
  replyTo: string[];
  authentication: { spf: AuthResult; dkim: AuthResult; dmarc: AuthResult } | 'not available';
  subject: string;
  links: { text: string; goesTo: string }[];
  attachments: string[];
  body: string;
  bodyTruncated: boolean;
  /** What the rule-based checks already found. */
  ruleFindings: string[];
}

export type LlmAnalyzer = (input: LlmInput) => Promise<LlmAssessment>;

export type Level = 'low' | 'caution' | 'high';

export interface Verdict {
  /** 0 (no warning signs) to 10 (almost certainly malicious). */
  score: number;
  level: Level;
  /** Up to three reasons, most important first. Empty when nothing was found. */
  reasons: string[];
  advice: string[];
  signals: Signal[];
  llm: LlmAssessment | null;
  /**
   * What happened to the LLM step:
   * - `off`: none was configured, so nothing left the machine.
   * - `not_needed`: one was configured, but the rules were confident and it was not called.
   * - `used`: it was called and its assessment is in `llm`.
   * - `failed`: it was called and produced nothing; see `llmError`.
   */
  llmStatus: LlmStatus;
  llmError?: string;
  email: { subject: string; from: string };
}

export type LlmStatus = 'off' | 'not_needed' | 'used' | 'failed';

/**
 * When to call the LLM, if one is configured:
 * - `uncertain`: only when the rules land in the "caution" band (4-6).
 * - `always`: for every email.
 */
export type LlmMode = 'uncertain' | 'always';

export interface ScoreOptions {
  /** Addresses or domains the recipient already corresponds with. */
  knownSenders?: string[];
  /** Optional LLM step. Without it the score comes from the rules alone. */
  llm?: LlmAnalyzer;
  /** Defaults to `uncertain`. Ignored when `llm` is not set. */
  llmMode?: LlmMode;
}
