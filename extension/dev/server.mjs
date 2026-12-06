// A stand-in for Gmail, for developing the extension without a mailbox.
//
// It serves a page whose markup carries the same hooks the content script
// looks for in Gmail, and answers Gmail's "download original message" request
// with the synthetic emails in test/fixtures. Run `npm run build:extension`
// first, then `node extension/dev/server.mjs` and open http://localhost:4319/mail/u/0/
//
// It also serves the pages the Chrome Web Store screenshots are taken from, at
// /shot/1/, /shot/2/ and /shot/3/ (see store/make-screenshots.sh).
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

// Store screenshots: one sample email per page in a plain reader layout, with
// the real banner drawn by the real content script. Sized for a 1280x800 capture.
const SHOTS = {
  1: {
    caption: 'See why an email looks risky, before you click',
    emails: [{
      id: '18c0000000000001', subject: 'Your SendGrid subscription payment failed',
      sender: 'Dana Whitfield', address: 'dana.whitfield@countyofnowhere-example.gov', time: '09:14',
      body: `<p>Dear customer,</p><p>We were unable to process the latest payment for your SendGrid subscription. Your account will be suspended within 24 hours unless you update your billing details.</p><p><a>Update billing details</a></p>`,
    }],
  },
  2: {
    caption: 'Spots fake job interviews that ask you to run code',
    emails: [{
      id: '18c0000000000003', subject: 'Senior Backend Engineer opportunity - technical assessment',
      sender: 'Marcus Lee', address: 'marcus.lee@talent-novabridge.example', time: '15:40',
      body: `<p>Hi, I'm a recruiter at NovaBridge Labs. Before the interview, please complete a short take-home coding assignment: clone the project and run it locally.</p><p>A copy is attached as well. The archive password is nb2026.</p>`,
    }],
  },
  3: {
    caption: 'Stays quiet when there is nothing to worry about',
    emails: [
      {
        id: '18c0000000000002', subject: "Notes from Tuesday's sync",
        sender: 'Priya Nair', address: 'priya@northwind-energy.example', time: '16:21',
        body: `<p>Notes from Tuesday are in the usual doc. Main follow-up is the battery sizing review, which I'll send round next week.</p>`,
      },
      {
        id: '18c0000000000004', subject: 'Action required: confirm your password reset',
        sender: 'GitHub', address: 'noreply@github.com', time: '08:10',
        body: `<p>We heard that you lost your GitHub password. Use the link below to choose a new one.</p>`,
      },
    ],
  },
};

const shotPage = (shot) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Phishing Checker screenshot</title>
<style>
  /* Gmail supplies Roboto in every weight. A machine with only one weight installed
     would draw the banner all bold, so map the weights to a system font here. */
  @font-face { font-family: Roboto; font-weight: 100 500; src: local("Helvetica Neue"), local("Arial"); }
  @font-face { font-family: Roboto; font-weight: 600 900; src: local("Helvetica Neue Bold"), local("Arial Bold"); }
  html, body { margin: 0; height: 100%; overflow: hidden; }
  body { font: 15px/1.5 "Helvetica Neue", Helvetica, Arial, sans-serif; background: #e9eef3; color: #1f1f1f; }
  h1 { font-size: 36px; line-height: 1.2; font-weight: 700; text-align: center; margin: 0; padding: 34px 40px 24px; color: #0b3b37; letter-spacing: -0.01em; }
  .stack { zoom: 1.5; width: 720px; margin: 0 auto; display: grid; gap: 12px; }
  .card { background: #fff; border-radius: 10px; padding: 16px 22px 6px; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
  h2 { font-size: 18px; font-weight: 500; margin: 0 0 10px; }
  .sender { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  .avatar { width: 32px; height: 32px; border-radius: 50%; background: #5f6b7a; color: #fff; display: grid; place-items: center; font-weight: 600; }
  .who b { display: block; line-height: 1.2; } .who span { color: #5f5f5f; font-size: 12px; }
  .time { margin-left: auto; color: #5f5f5f; font-size: 12px; }
  .a3s p { margin: 0 0 9px; } .a3s a { color: #1a56db; text-decoration: underline; }
</style></head>
<body>
  <h1>${shot.caption}</h1>
  <div class="stack">
    ${shot.emails.map((e) => `
    <div class="card" data-legacy-message-id="${e.id}">
      <h2>${e.subject}</h2>
      <div class="sender"><div class="avatar">${e.sender[0]}</div><div class="who"><b>${e.sender}</b><span>${e.address}</span></div><div class="time">${e.time}</div></div>
      <div class="ii gt"><div class="a3s">${e.body}</div></div>
    </div>`).join('')}
  </div>
  <script src="/content.js"></script>
</body></html>`;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === '/content.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(await readFile(new URL('extension/content.js', root)));
    }
    if (url.searchParams.get('view') === 'att') {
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
    const shot = SHOTS[url.pathname.match(/^\/shot\/(\d)\/$/)?.[1]];
    if (shot) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(shotPage(shot));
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
