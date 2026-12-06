// A stand-in for Gmail, for developing the extension without a mailbox.
//
// It serves a page whose markup carries the same hooks the content script
// looks for in Gmail, and answers Gmail's "download original message" request
// with the synthetic emails in test/fixtures. Run `npm run build:extension`
// first, then `node extension/dev/server.mjs` and open http://localhost:4319/mail/u/0/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = 4319;
const root = new URL('../../', import.meta.url);

const MESSAGES = {
  '18c0000000000001': { fixture: 'gov-sendgrid', sender: 'Dana Whitfield', preview: 'We were unable to process the latest payment for your SendGrid subscription…' },
  '18c0000000000002': { fixture: 'colleague', sender: 'Priya Nair', preview: 'Notes from Tuesday are in the usual doc…' },
  '18c0000000000003': { fixture: 'interview-lure', sender: 'Marcus Lee', preview: 'Before the interview we ask every candidate to complete a short take-home…' },
  '18c0000000000004': { fixture: 'password-reset', sender: 'GitHub', preview: 'We heard that you lost your GitHub password…' },
  // Gmail answers with a web page, not a message, when the session has expired.
  '18c0000000000009': { fixture: null, sender: 'Unreadable message', preview: 'The mock answers this one with a sign-in page.' },
};

const message = (id, m, expanded = true) => `
  <div class="adn ads" data-legacy-message-id="${id}" data-message-id="#msg-f:${parseInt(id.slice(-4), 16)}">
    <div class="sender"><b>${m.sender}</b> <span>to me</span></div>
    ${expanded ? `<div class="ii gt"><div class="a3s">${m.preview}</div></div>` : '<div class="collapsed">(collapsed)</div>'}
  </div>`;

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Mock Gmail</title>
<style>
  body { font: 14px/1.5 Roboto, Arial, sans-serif; margin: 0; background: #f6f8fc; color: #1f1f1f; }
  main { max-width: 820px; margin: 24px auto; background: #fff; border-radius: 16px; padding: 20px 28px; }
  .adn { border-bottom: 1px solid #e5e5e5; padding: 16px 0; }
  .sender { margin-bottom: 10px; } .sender span { color: #5f5f5f; font-size: 12px; }
  .collapsed { color: #8a8a8a; }
  button { margin-top: 16px; }
</style></head>
<body><main>
  <h2>Mock Gmail conversation</h2>
  <div id="thread">
    ${message('18c0000000000001', MESSAGES['18c0000000000001'])}
    ${message('18c0000000000002', MESSAGES['18c0000000000002'])}
    ${message('18c0000000000004', MESSAGES['18c0000000000004'])}
    ${message('18c0000000000003', MESSAGES['18c0000000000003'], false)}
    ${message('18c0000000000009', MESSAGES['18c0000000000009'])}
  </div>
  <button id="expand">Expand the collapsed message</button>
</main>
<script>
  document.getElementById('expand').addEventListener('click', () => {
    const el = document.querySelector('[data-legacy-message-id="18c0000000000003"]');
    el.querySelector('.collapsed')?.remove();
    if (!el.querySelector('.a3s')) el.insertAdjacentHTML('beforeend', ${JSON.stringify(`<div class="ii gt"><div class="a3s">${MESSAGES['18c0000000000003'].preview}</div></div>`)});
  });
</script>
<script src="/content.js"></script>
</body></html>`;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/content.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(await readFile(new URL('extension/content.js', root)));
    }
    if (url.pathname === '/mail/u/0/' && url.searchParams.get('view') === 'att') {
      const m = MESSAGES[url.searchParams.get('th')];
      if (!m?.fixture) {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end('<!doctype html><html><body>Sign in to continue to Gmail</body></html>');
      }
      res.writeHead(200, { 'content-type': 'message/rfc822' });
      return res.end(await readFile(new URL(`test/fixtures/${m.fixture}.eml`, root)));
    }
    if (url.pathname === '/mail/u/0/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(page);
    }
    if (url.pathname === '/') {
      res.writeHead(302, { location: '/mail/u/0/' });
      return res.end();
    }
    res.writeHead(404).end('Not found');
  } catch (err) {
    res.writeHead(500).end(String(err));
  }
}).listen(PORT, () => console.log(`Mock Gmail at http://localhost:${PORT}/mail/u/0/`));
