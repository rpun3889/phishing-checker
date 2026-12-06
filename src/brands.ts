import { editDistance, FREEMAIL, hostInfo, skeleton } from './domains.js';

export interface Brand {
  name: string;
  /** Other names the brand goes by in display names and body text. */
  aliases?: string[];
  /** Registrable domains the brand really sends from or links to. */
  domains: string[];
  /** Domain labels to compare against when looking for lookalikes. */
  labels: string[];
  /**
   * True when the name is also an ordinary word or first name. Such brands are
   * matched in domains, but in free text only when followed by a service word.
   */
  ambiguous?: boolean;
}

/**
 * The brands attackers impersonate most. Deliberately small: every entry is a
 * chance of a false positive, so add one only when it shows up in real phishing.
 */
export const BRANDS: Brand[] = [
  { name: 'PayPal', domains: ['paypal.com', 'paypal.me', 'paypalobjects.com'], labels: ['paypal'] },
  {
    name: 'Microsoft',
    aliases: ['Office 365', 'Microsoft 365', 'OneDrive', 'SharePoint'],
    domains: ['microsoft.com', 'office.com', 'office365.com', 'microsoftonline.com', 'sharepoint.com',
      'onedrive.com', 'azure.com', 'windows.com', 'outlook.com', 'live.com', 'msn.com'],
    labels: ['microsoft', 'office365', 'outlook', 'onedrive', 'sharepoint'],
  },
  {
    name: 'Google',
    aliases: ['Google Workspace'],
    domains: ['google.com', 'googlemail.com', 'gmail.com', 'youtube.com', 'withgoogle.com', 'goo.gl',
      'googleusercontent.com', 'gstatic.com'],
    labels: ['google', 'gmail'],
  },
  { name: 'Apple', aliases: ['iCloud', 'Apple ID'], domains: ['apple.com', 'icloud.com', 'me.com'],
    labels: ['apple', 'icloud'], ambiguous: true },
  {
    name: 'Amazon',
    aliases: ['AWS', 'Amazon Web Services'],
    domains: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.in', 'amazon.ca', 'amazon.com.au',
      'amazon.fr', 'amazon.es', 'amazon.it', 'amazon.co.jp', 'amazon.jobs', 'amazonaws.com',
      'amazonses.com', 'aws.com'],
    labels: ['amazon'],
  },
  { name: 'Netflix', domains: ['netflix.com'], labels: ['netflix'] },
  { name: 'DocuSign', domains: ['docusign.com', 'docusign.net'], labels: ['docusign'] },
  { name: 'Dropbox', domains: ['dropbox.com', 'dropboxmail.com'], labels: ['dropbox'] },
  { name: 'LinkedIn', domains: ['linkedin.com', 'lnkd.in'], labels: ['linkedin'] },
  { name: 'Facebook', domains: ['facebook.com', 'facebookmail.com', 'meta.com', 'fb.com'],
    labels: ['facebook'] },
  { name: 'Instagram', domains: ['instagram.com'], labels: ['instagram'] },
  { name: 'WhatsApp', domains: ['whatsapp.com'], labels: ['whatsapp'] },
  { name: 'Binance', domains: ['binance.com', 'binance.us'], labels: ['binance'] },
  { name: 'Coinbase', domains: ['coinbase.com'], labels: ['coinbase'] },
  { name: 'Bybit', domains: ['bybit.com'], labels: ['bybit'] },
  { name: 'MetaMask', domains: ['metamask.io'], labels: ['metamask'] },
  { name: 'SendGrid', aliases: ['Twilio SendGrid'], domains: ['sendgrid.com', 'sendgrid.net', 'twilio.com'],
    labels: ['sendgrid'] },
  { name: 'Twilio', domains: ['twilio.com', 'sendgrid.com'], labels: ['twilio'] },
  { name: 'Mailchimp', domains: ['mailchimp.com', 'intuit.com'], labels: ['mailchimp'] },
  { name: 'Stripe', domains: ['stripe.com'], labels: ['stripe'], ambiguous: true },
  { name: 'GitHub', domains: ['github.com', 'githubusercontent.com', 'github.io', 'github.blog'],
    labels: ['github'] },
  { name: 'Slack', domains: ['slack.com'], labels: ['slack'], ambiguous: true },
  { name: 'Zoom', domains: ['zoom.us', 'zoom.com'], labels: ['zoom'], ambiguous: true },
  { name: 'DHL', domains: ['dhl.com', 'dhl.de'], labels: ['dhl'] },
  { name: 'FedEx', domains: ['fedex.com'], labels: ['fedex'] },
  { name: 'UPS', domains: ['ups.com'], labels: ['ups'], ambiguous: true },
  { name: 'USPS', domains: ['usps.com'], labels: ['usps'] },
  { name: 'Chase', domains: ['chase.com', 'jpmorgan.com'], labels: ['chase'], ambiguous: true },
  { name: 'Wells Fargo', domains: ['wellsfargo.com'], labels: ['wellsfargo'] },
  { name: 'Bank of America', domains: ['bankofamerica.com'], labels: ['bankofamerica'] },
  { name: 'HSBC', domains: ['hsbc.com', 'hsbc.co.uk'], labels: ['hsbc'] },
  { name: 'Revolut', domains: ['revolut.com'], labels: ['revolut'] },
  { name: 'Adobe', domains: ['adobe.com'], labels: ['adobe'] },
  { name: 'QuickBooks', aliases: ['Intuit'], domains: ['intuit.com', 'quickbooks.com'], labels: ['quickbooks', 'intuit'] },
  { name: 'Xero', domains: ['xero.com'], labels: ['xero'] },
  { name: 'Shopify', domains: ['shopify.com'], labels: ['shopify'] },
  { name: 'Okta', domains: ['okta.com'], labels: ['okta'] },
];

const SERVICE_WORDS =
  '(?:support|security|billing|team|service|services|account|accounts|alerts?|notifications?|help|bank|online|pay|payments?|id|admin|customer)';

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const mentionPatterns = new Map<Brand, RegExp>(
  BRANDS.map((b) => {
    const names = [b.name, ...(b.aliases ?? [])].map(escapeRe).join('|');
    const pattern = b.ambiguous
      ? new RegExp(`(?:^|[^\\w])(?:${names})(?:\\s+${SERVICE_WORDS}\\b|\\s*$)`, 'i')
      : new RegExp(`(?:^|[^\\w])(?:${names})(?![\\w])`, 'i');
    return [b, pattern];
  }),
);

/** Brands named in a piece of free text (a display name, subject or body). */
export function brandsMentioned(text: string): Brand[] {
  return BRANDS.filter((b) => mentionPatterns.get(b)!.test(text));
}

export function brandOwning(domain: string): Brand | undefined {
  return BRANDS.find((b) => b.domains.includes(domain));
}

/** True when mail from this domain can be taken as coming from the brand itself. */
export function brandSendsFrom(brand: Brand, domain: string): boolean {
  return brand.domains.includes(domain) && !FREEMAIL.has(domain);
}

export interface Lookalike {
  brand: Brand;
  kind: 'homoglyph' | 'typo' | 'brand-in-name';
}

/**
 * Is this registrable domain dressed up to look like a brand's?
 * Returns nothing for the brand's own domains.
 */
export function lookalikeOf(domain: string): Lookalike | undefined {
  if (brandOwning(domain)) return undefined;
  const { label } = hostInfo(domain);
  const skel = skeleton(label);
  const tokens = label.split('-');
  for (const brand of BRANDS) {
    for (const bl of brand.labels) {
      if (bl.length >= 4 && skel === bl) return { brand, kind: 'homoglyph' };
      if (bl.length >= 6 && editDistance(label, bl) === 1) return { brand, kind: 'typo' };
      if (tokens.length > 1 && tokens.some((t) => skeleton(t) === bl) && (bl.length >= 5 || !brand.ambiguous)) {
        return { brand, kind: 'brand-in-name' };
      }
    }
  }
  return undefined;
}

/** A brand's name or full domain used as a subdomain of someone else's domain. */
export function brandInSubdomain(host: string): { brand: Brand; fullDomain: boolean } | undefined {
  const info = hostInfo(host);
  if (!info.subdomain || info.isIp || brandOwning(info.domain)) return undefined;
  const sub = info.subdomain;
  for (const brand of BRANDS) {
    if (brand.domains.some((d) => sub === d || sub.endsWith('.' + d) || sub.includes(d + '.'))) {
      return { brand, fullDomain: true };
    }
    if (brand.ambiguous) continue;
    const tokens = sub.split(/[.-]/).map(skeleton);
    if (brand.labels.some((bl) => bl.length >= 5 && tokens.includes(bl))) return { brand, fullDomain: false };
  }
  return undefined;
}
