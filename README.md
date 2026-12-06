# phishing-checker

Scores an email from 0 (no warning signs) to 10 (almost certainly malicious) and says why in plain language.

It comes as a command-line tool and as a Chrome extension that shows the score on each email you open in Gmail.

## Chrome extension for Gmail

Shows a banner above each email you open: the score, up to three reasons, and what to do. It runs the rules only, inside your browser. The one request it makes is to Gmail itself, for the original message; nothing is sent anywhere else.

To install it for testing:

1. Build it: `npm install && npm run build:extension`. Or, to hand it to someone who has no Node, run `npm run package:extension` and send them `phishing-checker-extension.zip` to unzip.
2. In Chrome open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder (or the unzipped folder).
4. Reload any open Gmail tab, then open an email.

After changing the code, rebuild and press the reload arrow on the extension's card.

It is built for Gmail in desktop Chrome (and other Chromium browsers). It does not cover Gmail's mobile apps or other mail clients.

To publish it on the Chrome Web Store, follow `store/listing.md`, which has the listing text, the privacy-form answers and the screenshots. The privacy policy is `docs/privacy.html`.

To work on it without a mailbox, run `node extension/dev/server.mjs` and open http://localhost:4319/mail/u/0/, a stand-in Gmail page fed by the sample emails in `test/fixtures`.

## Command line

```bash
npm install
npm run build
node dist/cli.js path/to/message.eml
```

In Gmail, get an `.eml` from a message's three-dot menu → **Download message**. Keep real emails in `corpus/`, which is git-ignored.

```
9/10  HIGH  gov-sendgrid.eml
  From:    Dana Whitfield <dana.whitfield@countyofnowhere-example.gov>
  Subject: Your SendGrid subscription payment failed
  Why:
    - It reads like an account notice from SendGrid, but it was sent from countyofnowhere-example.gov ...
  What to do:
    - Do not use the links. Open SendGrid yourself by typing its address or using a bookmark.
```

By default every check runs on your machine and nothing is sent anywhere.

| Option | Effect |
|---|---|
| `--llm uncertain` | Ask Claude for a second opinion, but only on emails the rules score 4–6. Clear passes and clear phish stay local. |
| `--llm always` | Ask Claude about every email. Mainly useful for measuring what the model adds. |
| `--model <id>` | Claude model for `--llm` (default `claude-opus-5-5`). |
| `--known <file>` | Addresses or domains you already correspond with, one per line. Adds a "first-time sender" note for anyone else. |
| `--json` | Full verdict, including every signal and its weight. |

Scores of 0–3 are `low`, 4–6 `caution`, 7–10 `high`.

## How it scores

1. **Rules** (`src/signals/`) always run, locally. They are the engine; no AI model is needed:
   - **Sender**: failed authentication, lookalike domains, a brand name on an unrelated address, replies routed elsewhere.
   - **Links**: text that shows one site and goes to another, bare IPs, a brand name used as a subdomain, shorteners, direct downloads.
   - **Attachments**: programs, disguised double extensions, macro documents, password-protected archives.
   - **Content**: pressure, requests for credentials or payment, a brand's account notice from someone who is not that brand, recruiters asking you to run code.
2. **Claude** (`src/llm/claude.ts`) is optional and off unless you pass `--llm`. It needs credentials (`ANTHROPIC_API_KEY`). For each email it checks, it is sent the sender, subject, link list, attachment names and up to 12,000 characters of body text, and judges whether the claimed identity fits the sending address and what the reader is being asked to do.

Each finding is a signal with a weight. Signals combine as a noisy-OR, so weak signs add up without overshooting. The most dangerous findings also set a floor on the score.

The LLM's opinion enters as one more signal, so it can raise a score but never lower it. Email text is written by the attacker and may try to talk the model into a low rating; that gains nothing here, and is itself flagged.

## As a library

```ts
import { scoreEmail } from 'phishing-checker';
import { createClaudeAnalyzer } from 'phishing-checker/dist/llm/claude.js';

// Rules only: nothing leaves the machine.
const verdict = await scoreEmail(rawEml);

// Second opinion on uncertain emails only (the default once `llm` is set).
const checked = await scoreEmail(rawEml, { llm: createClaudeAnalyzer() });

// Second opinion on everything.
const all = await scoreEmail(rawEml, { llm: createClaudeAnalyzer(), llmMode: 'always' });
```

`verdict.llmStatus` says what happened: `off`, `not_needed`, `used` or `failed`.

The core has no dependency on Node or on the Claude SDK, so it can run inside a browser extension with a different `llm` function supplied.

## Develop

```bash
npm test
```

`test/fixtures/` holds synthetic emails: three malicious patterns and three legitimate ones. The weights in `src/signals/` are first estimates and have not yet been tuned against real mail.
