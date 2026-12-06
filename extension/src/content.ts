import { scoreEmail } from '../../src/index.js';
import type { Verdict } from '../../src/index.js';
import { createHost, showError, showPending, showVerdict } from './banner.js';

/**
 * Gmail marks each message in an open conversation with the message's id.
 * Collapsed messages carry the id too but have no body element, so they are
 * skipped until the reader expands them.
 */
const MESSAGE_SELECTOR = 'div[data-legacy-message-id]';
const BODY_SELECTOR = '.a3s';
const LEGACY_ID = /^[0-9a-f]{16,}$/;

/** One check per message for the life of the tab, however often Gmail redraws it. */
const verdicts = new Map<string, Promise<Verdict>>();

/**
 * Asks Gmail for the message exactly as it arrived, headers included. This is
 * the request behind Gmail's own "Download message", made to Gmail itself with
 * the reader's existing session; the extension talks to no other server.
 */
async function fetchRawMessage(id: string): Promise<ArrayBuffer> {
  const url = `${location.origin}${location.pathname}?view=att&th=${id}&attid=0&disp=comp&safe=1&zw`;
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Gmail answered ${response.status}`);
  const raw = await response.arrayBuffer();

  const start = new TextDecoder().decode(raw.slice(0, 4096));
  const looksLikeEmail = /^(received|delivered-to|return-path|from|date|message-id|mime-version|x-[\w-]+):/im.test(start);
  if (!looksLikeEmail || /^\s*<(!doctype|html)/i.test(start)) {
    throw new Error('Gmail did not return the original message');
  }
  return raw;
}

function check(id: string): Promise<Verdict> {
  let verdict = verdicts.get(id);
  if (!verdict) {
    verdict = fetchRawMessage(id).then((raw) => scoreEmail(raw));
    verdicts.set(id, verdict);
    // A failed attempt should not stick: the next redraw may succeed.
    verdict.catch(() => verdicts.delete(id));
  }
  return verdict;
}

function attach(message: HTMLElement): void {
  const id = message.dataset.legacyMessageId ?? '';
  if (!LEGACY_ID.test(id)) return;
  const body = message.querySelector(BODY_SELECTOR);
  if (!body) return;
  if (message.querySelector(`[data-phishcheck="${id}"]`)) return;

  const host = createHost(id);
  showPending(host);
  // Directly above the message text, below Gmail's own sender line.
  const bodyBlock = body.closest('.ii') ?? body;
  bodyBlock.before(host);

  check(id).then(
    (verdict) => showVerdict(host, verdict),
    (err) => {
      console.warn('[phishing-checker]', id, err);
      showError(host, err instanceof Error ? err.message : String(err));
    },
  );
}

function scan(): void {
  for (const message of document.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR)) attach(message);
}

// Gmail is a single-page app: conversations open, expand and redraw without a
// page load, so watch for changes and rescan shortly after things settle.
let pending: ReturnType<typeof setTimeout> | undefined;
new MutationObserver(() => {
  clearTimeout(pending);
  pending = setTimeout(scan, 250);
}).observe(document.body, { childList: true, subtree: true });

scan();
