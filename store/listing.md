# Chrome Web Store submission

Everything to paste into the Chrome Web Store Developer Dashboard, tab by tab. Wording here matches what the extension does today; update it if the extension changes.

## Before you start

1. Decide which Google account publishes this. The account's email cannot be changed later.
2. Register it at https://chrome.google.com/webstore/devconsole, accept the developer agreement and pay the one-time fee.

## Package tab

Upload `phishing-checker-extension.zip`. Build it with:

```bash
npm run package:extension
```

## Store listing tab

**Name** (comes from the manifest)

Phishing Checker for Gmail

**Summary** (comes from the manifest, 132 characters maximum)

Shows a 0-10 phishing risk score, with reasons, on each email you open in Gmail. Runs entirely in your browser.

**Description**

```
Phishing Checker for Gmail puts a risk score from 0 to 10 above each email you open, and tells you in plain language why it gave that score.

Most phishing warnings just say "be careful". This one names what it found, so you can check it yourself:

• The sender's address does not belong to the company the email claims to be from
• A link shows one website but goes to another
• The email reads like an account notice from a well-known service, but was sent from an unrelated address
• A recruiter is asking you to download and run code
• An attachment is a program disguised as a document, or an archive with the password in the message

When there is something specific you should do, it says so: for example, open the service by typing its address instead of using the link, or only run a coding assignment inside a throwaway virtual machine.

When it finds nothing, it shows a single quiet line and stays out of your way.

PRIVATE BY DESIGN
Every check runs inside your browser. Your email is never sent to the developer, to an AI service, or to anyone else. There is no account, no tracking and no ads.

WHAT TO EXPECT
The score is a guide, not a guarantee. A low score means the checks found no warning signs; it does not prove an email is safe. A high score means you should verify before acting; occasionally a genuine email will be flagged. Use it alongside your own judgement and your organisation's security tools.

It works on Gmail in desktop Chrome. It does not cover Gmail's mobile apps.

This is an independent project. It is not affiliated with or endorsed by Google.
```

**Category**

Privacy & Security

**Language**

English

**Store icon**

Already inside the zip (`icons/icon-128.png`). Nothing to upload separately.

**Screenshots** (1280x800, upload all three in this order)

1. `store/screenshots/screenshot-1.png`: a billing notice sent from a hijacked mailbox, scored 9/10
2. `store/screenshots/screenshot-2.png`: a fake recruiter's coding assignment, scored 8/10
3. `store/screenshots/screenshot-3.png`: two ordinary emails, scored 0/10 and 2/10

The emails in the screenshots are made up, and shown in a plain layout, not Gmail's own.

**Small promo tile, marquee tile, video**

Optional. Not prepared.

## Privacy tab

**Single purpose**

```
Shows a phishing risk score, with the reasons for it, on each email the user opens in Gmail.
```

**Permission justification: host permission (mail.google.com)**

```
The extension runs a content script on mail.google.com only. It needs this to detect when the user opens an email, to request that email's original message from Gmail (the same request as Gmail's "Download message"), and to display the risk score above the email. It does not run on any other site and requests no other permissions.
```

**Are you using remote code?**

No, I am not using remote code.

**Data usage: what user data do you collect?**

Leave every box unticked. The extension reads the open email in order to score it, but does so inside the browser: nothing is collected, stored or transmitted. If the reviewer asks, the answer is in the privacy policy and in the permission justification above.

This is a judgement call about how Google defines "collect". If the form or a reviewer treats on-device reading as collection, tick "Personal communications" and "Website content", and keep the three certifications below.

**Certifications** (tick all three; all are true)

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL**

```
https://rpun3889.github.io/phishing-checker-privacy/
```

This is a published copy of `docs/privacy.html`. It lives in its own public repository, `rpun3889/phishing-checker-privacy`, as `index.html`, served by GitHub Pages, so the extension's code can stay private. If you change `docs/privacy.html`, replace `index.html` in that repository with the new version; the page updates within a minute or two.

## Distribution tab

**Visibility**

Unlisted to begin with: anyone with the link can install it and gets updates automatically, but it does not appear in store search. Switch to Public once it has had a few weeks of real use.

**Regions**

All regions.

**Pricing**

Free.

## After submitting

Google's documentation says review is usually done within a few days but can take up to a few weeks, and that new developers and new extensions are looked at more closely. Once approved, you have 30 days to press Publish before the submission reverts to a draft.

To release an update later: raise `version` in `extension/manifest.json`, run `npm run package:extension`, and upload the new zip on the Package tab.
