#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { scoreEmail } from './index.js';
import type { LlmAnalyzer, LlmMode, Verdict } from './types.js';

const USAGE = `Usage: phishcheck [options] <file.eml> [more.eml ...]

Scores each email from 0 (no warning signs) to 10 (almost certainly malicious).
Use "-" to read one email from standard input.

By default every check runs on this machine and nothing is sent anywhere.

Options:
  --llm <mode>     Ask Claude for a second opinion. Modes:
                     off        never (default)
                     uncertain  only for emails the rules score 4-6
                     always     for every email
  --model <id>     Claude model for --llm (default: claude-opus-5-5).
  --known <file>   File of addresses or domains you already correspond with, one per line.
  --json           Print the full verdict as JSON.
  -h, --help       Show this help.

--llm needs Claude API credentials (for example ANTHROPIC_API_KEY). It sends the
sender, subject, links, attachment names and body text of the emails it checks.`;

const LLM_MODES = ['off', 'uncertain', 'always'] as const;

async function readStdin(): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

const LLM_NOTES: Record<Verdict['llmStatus'], string | null> = {
  off: null,
  not_needed: 'Checked on this machine only; the rules were confident, so Claude was not consulted.',
  used: 'Includes a second opinion from Claude.',
  failed: 'Checked on this machine only; the Claude step failed',
};

function render(file: string, v: Verdict): string {
  const lines = [
    `${v.score}/10  ${v.level.toUpperCase()}  ${file}`,
    `  From:    ${v.email.from || '(no sender)'}`,
    `  Subject: ${v.email.subject || '(no subject)'}`,
  ];
  if (v.reasons.length === 0) {
    lines.push('  No warning signs found.');
  } else {
    lines.push('  Why:');
    for (const r of v.reasons) lines.push(`    - ${r}`);
  }
  if (v.advice.length > 0) {
    lines.push('  What to do:');
    for (const a of v.advice) lines.push(`    - ${a}`);
  }
  const note = LLM_NOTES[v.llmStatus];
  if (note) lines.push(`  Note: ${note}${v.llmError ? `: ${v.llmError}` : ''}`);
  return lines.join('\n');
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      llm: { type: 'string', default: 'off' },
      model: { type: 'string' },
      known: { type: 'string' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help || positionals.length === 0) {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }

  const knownSenders = values.known
    ? (await readFile(values.known, 'utf8')).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    : undefined;

  const mode = values.llm as (typeof LLM_MODES)[number];
  if (!LLM_MODES.includes(mode)) {
    console.error(`phishcheck: --llm must be one of ${LLM_MODES.join(', ')} (got "${values.llm}")`);
    return 1;
  }
  const llmMode: LlmMode | undefined = mode === 'off' ? undefined : mode;

  let llm: LlmAnalyzer | undefined;
  if (llmMode) {
    // Loaded on demand so a rules-only run never touches the SDK.
    const { createClaudeAnalyzer } = await import('./llm/claude.js');
    try {
      llm = createClaudeAnalyzer({ model: values.model });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      llm = () => Promise.reject(new Error(message));
    }
  }

  const results: { file: string; verdict: Verdict }[] = [];
  for (const file of positionals) {
    const raw = file === '-' ? await readStdin() : await readFile(file);
    results.push({ file, verdict: await scoreEmail(raw, { knownSenders, llm, llmMode }) });
  }

  if (values.json) {
    console.log(JSON.stringify(results.length === 1 ? results[0]!.verdict : results, null, 2));
  } else {
    console.log(results.map((r) => render(r.file, r.verdict)).join('\n\n'));
  }
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(`phishcheck: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  },
);
