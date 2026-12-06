import { parse as parseHost } from 'tldts';

export interface HostInfo {
  host: string;
  /** Registrable domain, or the host itself when there is none (IPs, bare names). */
  domain: string;
  /** Registrable domain without its public suffix: "paypal" for paypal.co.uk. */
  label: string;
  suffix: string;
  subdomain: string;
  isIp: boolean;
  /** True when the suffix is a real, registered TLD rather than something that merely looks like one. */
  realSuffix: boolean;
}

export function hostInfo(rawHost: string): HostInfo {
  const host = rawHost.trim().toLowerCase().replace(/\.$/, '');
  const p = parseHost(host);
  return {
    host,
    domain: p.domain ?? host,
    label: p.domainWithoutSuffix ?? host,
    suffix: p.publicSuffix ?? '',
    subdomain: p.subdomain ?? '',
    isIp: p.isIp === true,
    realSuffix: p.isIcann === true,
  };
}

export const FREEMAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'outlook.com',
  'hotmail.com', 'hotmail.co.uk', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com',
  'mac.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.de', 'gmx.net', 'mail.com',
  'yandex.com', 'yandex.ru', 'zoho.com', 'tutanota.com', 'tuta.io', 'qq.com', '163.com',
]);

export const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly',
  'cutt.ly', 'shorturl.at', 't.ly', 'rb.gy', 'tiny.cc', 'lnkd.in', 's.id', 'qrco.de',
]);

/** TLDs that are cheap or unrestricted enough to be heavily over-represented in abuse feeds. */
export const SUSPICIOUS_TLDS = new Set([
  'zip', 'mov', 'top', 'xyz', 'tk', 'ml', 'ga', 'cf', 'gq', 'icu', 'cyou', 'cfd', 'sbs',
  'rest', 'quest', 'buzz', 'click', 'monster',
]);

/** Free hosting and tunnels where anyone can publish a page under a reputable parent domain. */
export const FREE_HOSTING = [
  'ngrok.io', 'ngrok-free.app', 'trycloudflare.com', 'pages.dev', 'workers.dev', 'r2.dev',
  'web.app', 'firebaseapp.com', 'netlify.app', 'vercel.app', 'github.io', 'glitch.me',
  'weebly.com', 'wixsite.com', 'blob.core.windows.net', 'herokuapp.com', 'replit.app',
];

export const CODE_HOSTS = new Set([
  'github.com', 'gitlab.com', 'bitbucket.org', 'npmjs.com', 'codeberg.org', 'sourceforge.net',
]);

export function isFreeHosted(host: string): boolean {
  return FREE_HOSTING.some((h) => host === h || host.endsWith('.' + h));
}

/** Normalises common character swaps so "paypa1" and "rnicrosoft" compare equal to the real name. */
export function skeleton(label: string): string {
  return label
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/[1|!]/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's');
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}
