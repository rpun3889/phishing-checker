import type { ParsedEmail, Signal } from '../types.js';
import { ARCHIVE_EXT, EXECUTABLE_EXT } from './links.js';

const MACRO_EXT = /\.(docm|xlsm|pptm|dotm|xlsb|xlam)$/i;
const WEB_EXT = /\.(html?|xhtml|svg|shtml|mht|mhtml)$/i;
const DOUBLE_EXT = /\.(pdf|docx?|xlsx?|pptx?|txt|jpe?g|png|gif|csv)\.[a-z0-9]{2,5}$/i;
const PASSWORD_HINT = /\b(password|passcode|pass ?word is|pwd)\b.{0,40}\S|\barchive (is )?(protected|encrypted)\b/i;

export function attachmentSignals(email: ParsedEmail): Signal[] {
  const out: Signal[] = [];
  const once = (signal: Signal) => {
    if (!out.some((s) => s.id === signal.id)) out.push(signal);
  };

  for (const { filename } of email.attachments) {
    if (!filename) continue;

    if (DOUBLE_EXT.test(filename) && (EXECUTABLE_EXT.test(filename) || WEB_EXT.test(filename))) {
      once({
        id: 'attachment.disguised',
        weight: 0.8,
        floor: 8,
        reason: `The attachment "${filename}" is named to look like a document but is a program.`,
        advice: 'Do not open the attachment.',
      });
    } else if (EXECUTABLE_EXT.test(filename)) {
      once({
        id: 'attachment.executable',
        weight: 0.75,
        floor: 7,
        reason: `The attachment "${filename}" is a program or installer, not a document.`,
        advice: 'Do not open the attachment unless you were expecting it and have confirmed it with the sender another way.',
      });
    } else if (MACRO_EXT.test(filename)) {
      once({
        id: 'attachment.macro_document',
        weight: 0.6,
        reason: `The attachment "${filename}" is an Office file that can run code when opened.`,
        advice: 'If you open it, do not click "Enable content".',
      });
    } else if (WEB_EXT.test(filename)) {
      once({
        id: 'attachment.web_page',
        weight: 0.5,
        reason: `The attachment "${filename}" is a web page file, a common way to show a fake login form.`,
      });
    } else if (ARCHIVE_EXT.test(filename)) {
      const locked = PASSWORD_HINT.test(email.text);
      once({
        id: locked ? 'attachment.password_archive' : 'attachment.archive',
        weight: locked ? 0.55 : 0.3,
        reason: locked
          ? `The attachment "${filename}" is an archive with the password given in the message, which stops security scanners from checking it.`
          : `The attachment "${filename}" is an archive whose contents cannot be seen before opening it.`,
      });
    }
  }

  return out;
}
