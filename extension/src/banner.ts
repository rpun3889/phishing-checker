import type { Verdict } from '../../src/index.js';

const STYLE = `
  :host { all: initial; display: block; margin: 0 0 12px 0; }
  .box {
    font: 13px/1.45 "Google Sans", Roboto, Helvetica, Arial, sans-serif;
    color: #1f1f1f;
    background: #f4f4f4;
    border: 1px solid #dcdcdc;
    border-left: 4px solid #8a8a8a;
    border-radius: 6px;
    padding: 8px 12px;
  }
  .box.caution { background: #fff6dc; border-color: #ecd58a; border-left-color: #b97800; }
  .box.high { background: #fde9e7; border-color: #f0b4ae; border-left-color: #c5221f; }
  .head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .score {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding: 1px 7px;
    border-radius: 10px;
    color: #fff;
    background: #6b6b6b;
    white-space: nowrap;
  }
  .caution .score { background: #9a6400; }
  .high .score { background: #c5221f; }
  .title { font-weight: 600; }
  .muted { color: #5f5f5f; }
  ul { margin: 6px 0 0 0; padding-left: 20px; }
  li { margin: 2px 0; overflow-wrap: anywhere; }
  .advice { margin-top: 8px; font-weight: 600; }
  .advice ul { font-weight: 400; margin-top: 2px; }
  .foot { margin-top: 8px; font-size: 11px; color: #6b6b6b; }
  details { margin-top: 4px; }
  summary { cursor: pointer; color: #5f5f5f; }
`;

const TITLES = { high: 'High phishing risk', caution: 'Some warning signs', low: 'Minor warning signs' } as const;

/** Creates the element that holds a banner. Its contents live in a shadow root so Gmail's styles and ours cannot collide. */
export function createHost(messageId: string): HTMLElement {
  const host = document.createElement('div');
  host.dataset.phishcheck = messageId;
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = STYLE;
  root.append(style, document.createElement('div'));
  return host;
}

// Everything shown here can contain text chosen by the email's sender (names,
// domains, file names), so it is only ever inserted as text, never as HTML.
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function list(items: string[]): HTMLUListElement {
  const ul = el('ul');
  for (const item of items) ul.append(el('li', undefined, item));
  return ul;
}

function setContent(host: HTMLElement, box: HTMLElement): void {
  host.shadowRoot!.lastElementChild!.replaceWith(box);
}

export function showPending(host: HTMLElement): void {
  const box = el('div', 'box');
  box.append(el('span', 'muted', 'Checking this email for phishing…'));
  setContent(host, box);
}

export function showError(host: HTMLElement, message: string): void {
  const box = el('div', 'box');
  box.setAttribute('role', 'note');
  box.append(el('span', 'muted', `Phishing check could not read this email: ${message}`));
  setContent(host, box);
}

export function showVerdict(host: HTMLElement, verdict: Verdict): void {
  const box = el('div', `box ${verdict.level}`);
  box.setAttribute('role', 'note');
  box.setAttribute('aria-label', `Phishing risk: ${verdict.score} out of 10`);

  const head = el('div', 'head');
  head.append(el('span', 'score', `Risk ${verdict.score}/10`));

  if (verdict.reasons.length === 0) {
    head.append(el('span', 'muted', 'Phishing check: no warning signs found.'));
    box.append(head);
    setContent(host, box);
    return;
  }

  head.append(el('span', 'title', TITLES[verdict.level]));
  box.append(head);

  if (verdict.level === 'low') {
    // Keep low scores to one line; the detail is there for anyone who wants it.
    const details = el('details');
    details.append(el('summary', undefined, 'Why this score'), list(verdict.reasons));
    box.append(details);
  } else {
    box.append(list(verdict.reasons));
    if (verdict.advice.length > 0) {
      const advice = el('div', 'advice', 'What to do');
      advice.append(list(verdict.advice));
      box.append(advice);
    }
    box.append(el('div', 'foot', 'Checked in your browser. Nothing about this email was sent anywhere.'));
  }

  setContent(host, box);
}
