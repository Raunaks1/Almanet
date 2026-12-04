/**
 * Company logo resolution via Logo.dev.
 *
 * Endpoint: `https://img.logo.dev/{domain}?token={publishableKey}&size=256&retina=true&format=png`
 * — high-resolution retina images (size=256 + retina doubles the delivered pixels)
 * in PNG so transparent marks stay crisp on every screen.
 *
 * `fallback=404` is appended so a missing logo returns a 404 rather than a
 * generated monogram image — the component's `<img onError>` then renders our
 * own initial-letter tile (also used for network failures or an invalid token).
 *
 * Keyless fallback: until a publishable key is configured, (and as a retry when
 * Logo.dev has no entry for a domain) we use Google's favicon service, which
 * needs no key and returns a proper 404 for nonexistent domains.
 *
 * Free-tier commercial use requires a visible backlink to logo.dev — the Jobs
 * page renders one in its footer. See https://www.logo.dev
 */

/** Replace with your free publishable key from https://www.logo.dev */
const LOGO_DEV_TOKEN: string = 'YOUR_PUBLISHABLE_KEY';

const LOGO_ENDPOINT = 'https://img.logo.dev';

/**
 * Retina render parameters. `fallback=404` makes Logo.dev return a 404 when
 * it has no logo for a domain instead of serving a generated monogram image,
 * so the component's `<img onError>` can render our own initial-letter tile.
 */
const LOGO_PARAMS = 'size=256&retina=true&format=png&fallback=404';

/**
 * While the token is still the placeholder, resolve to `null` so cards show
 * the initial-letter monogram instead of firing requests that would all 401.
 */
const HAS_LOGO_DEV_TOKEN =
  LOGO_DEV_TOKEN !== 'YOUR_PUBLISHABLE_KEY' && LOGO_DEV_TOKEN.trim().length > 0;

if (!HAS_LOGO_DEV_TOKEN && typeof window !== 'undefined') {
  console.warn(
    '[Almanet] Logo.dev token is not configured — using Google favicons as a low-res fallback. ' +
      'Set LOGO_DEV_TOKEN in src/lib/companyLogos.ts to your publishable key (starts with "pk_") ' +
      'for high-resolution retina logos. Get a free key at https://www.logo.dev',
  );
}

/**
 * Normalized company name → registrable domain.
 * Keys are lowercase alphanumerics only (see `normalizeCompanyName`).
 * Accuracy beats guessing for well-known companies.
 */
const DOMAIN_MAP: Record<string, string> = {
  // Big tech
  google: 'google.com',
  alphabet: 'abc.xyz',
  microsoft: 'microsoft.com',
  amazon: 'amazon.com',
  aws: 'aws.amazon.com',
  apple: 'apple.com',
  meta: 'meta.com',
  facebook: 'meta.com',
  instagram: 'instagram.com',
  netflix: 'netflix.com',
  nvidia: 'nvidia.com',
  intel: 'intel.com',
  amd: 'amd.com',
  qualcomm: 'qualcomm.com',
  samsung: 'samsung.com',
  sony: 'sony.com',
  tesla: 'tesla.com',
  adobe: 'adobe.com',
  oracle: 'oracle.com',
  ibm: 'ibm.com',
  salesforce: 'salesforce.com',
  sap: 'sap.com',
  vmware: 'vmware.com',
  cisco: 'cisco.com',
  servicenow: 'servicenow.com',
  atlassian: 'atlassian.com',
  github: 'github.com',
  gitlab: 'gitlab.com',
  stripe: 'stripe.com',
  paypal: 'paypal.com',
  uber: 'uber.com',
  airbnb: 'airbnb.com',
  linkedin: 'linkedin.com',
  twitter: 'x.com',
  x: 'x.com',
  spotify: 'spotify.com',
  dropbox: 'dropbox.com',
  slack: 'slack.com',
  zoom: 'zoom.us',
  shopify: 'shopify.com',
  twilio: 'twilio.com',
  datadog: 'datadoghq.com',
  snowflake: 'snowflake.com',
  palantir: 'palantir.com',
  openai: 'openai.com',
  anthropic: 'anthropic.com',

  // IT services & consulting
  tcs: 'tcs.com',
  tataconsultancyservices: 'tcs.com',
  infosys: 'infosys.com',
  wipro: 'wipro.com',
  hcl: 'hcltech.com',
  hcltech: 'hcltech.com',
  hcltechnologies: 'hcltech.com',
  techmahindra: 'techmahindra.com',
  cognizant: 'cognizant.com',
  accenture: 'accenture.com',
  capgemini: 'capgemini.com',
  deloitte: 'deloitte.com',
  pwc: 'pwc.com',
  ey: 'ey.com',
  kpmg: 'kpmg.com',
  mckinsey: 'mckinsey.com',
  bcg: 'bcg.com',
  bain: 'bain.com',
  genpact: 'genpact.com',
  mphasis: 'mphasis.com',
  ltimindtree: 'ltimindtree.com',
  mindtree: 'ltimindtree.com',
  persistent: 'persistent.com',
  coforge: 'coforge.com',
  cyient: 'cyient.com',
  zensar: 'zensar.com',
  birlasoft: 'birlasoft.com',
  hexaware: 'hexaware.com',
  virtusa: 'virtusa.com',

  // Indian product & startups
  flipkart: 'flipkart.com',
  swiggy: 'swiggy.com',
  zomato: 'zomato.com',
  paytm: 'paytm.com',
  phonepe: 'phonepe.com',
  razorpay: 'razorpay.com',
  cred: 'cred.club',
  meesho: 'meesho.com',
  zepto: 'zepto.co.in',
  ola: 'olacabs.com',
  olacabs: 'olacabs.com',
  oyo: 'oyorooms.com',
  byjus: 'byjus.com',
  unacademy: 'unacademy.com',
  vedantu: 'vedantu.com',
  zoho: 'zoho.com',
  freshworks: 'freshworks.com',
  tata: 'tata.com',
  reliance: 'ril.com',
  jio: 'jio.com',
  mahindra: 'mahindra.com',
  bajaj: 'bajajfinserv.in',
  bajajfinserv: 'bajajfinserv.in',
  hdfc: 'hdfcbank.com',
  hdfcbank: 'hdfcbank.com',
  icici: 'icicibank.com',
  icicibank: 'icicibank.com',
  axis: 'axisbank.com',
  axisbank: 'axisbank.com',
  kotak: 'kotak.com',
  sbi: 'sbi.co.in',
  airtel: 'airtel.in',
  larsentoubro: 'larsentoubro.com',
  lt: 'larsentoubro.com',
  godrej: 'godrej.com',
  itc: 'itcportal.com',
  pg: 'pg.com',
  unilever: 'unilever.com',
  nestle: 'nestle.com',
  cocacola: 'coca-cola.com',
  pepsi: 'pepsi.com',
  mcdonalds: 'mcdonalds.com',
  starbucks: 'starbucks.com',

  // Finance
  jpmorgan: 'jpmorganchase.com',
  jpmorganchase: 'jpmorganchase.com',
  chase: 'chase.com',
  goldmansachs: 'goldmansachs.com',
  morganstanley: 'morganstanley.com',
  barclays: 'barclays.com',
  hsbc: 'hsbc.com',
  citi: 'citigroup.com',
  citibank: 'citigroup.com',
  deutschebank: 'db.com',
  ubs: 'ubs.com',
  blackrock: 'blackrock.com',
  visa: 'visa.com',
  mastercard: 'mastercard.com',
  americanexpress: 'americanexpress.com',
};

/** Legal suffixes that never help a domain guess ("Google Inc." → "google"). */
const LEGAL_SUFFIXES = new Set([
  'inc',
  'llc',
  'corp',
  'corporation',
  'ltd',
  'limited',
  'pvt',
  'private',
  'gmbh',
  'plc',
  'co',
  'company',
]);

/** Trailing location/market words ("Google India" → "google"). */
const LOCATION_SUFFIXES = new Set([
  'india',
  'usa',
  'us',
  'uk',
  'global',
  'international',
  'worldwide',
]);

/**
 * Lowercase the name, drop legal suffixes, and keep alphanumerics only.
 * "Tata Consultancy Services, Ltd." → "tataconsultancyservices"
 * "L&T" → "lt"
 */
export function normalizeCompanyName(companyName: string): string {
  return companyName
    .toLowerCase()
    .replace(/&/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((word) => !LEGAL_SUFFIXES.has(word))
    .join('');
}

/** Drop trailing location words from an already-normalized key. */
function stripLocationSuffix(key: string): string {
  let stripped = key;
  let changed = true;
  while (changed) {
    changed = false;
    for (const suffix of LOCATION_SUFFIXES) {
      if (stripped.length > suffix.length && stripped.endsWith(suffix)) {
        stripped = stripped.slice(0, -suffix.length);
        changed = true;
        break;
      }
    }
  }
  return stripped;
}

const GOOGLE_FAVICON_ENDPOINT = 'https://www.google.com/s2/favicons';

function logoDevUrlForDomain(domain: string): string {
  return `${LOGO_ENDPOINT}/${domain}?token=${LOGO_DEV_TOKEN}&${LOGO_PARAMS}`;
}

/** Keyless fallback: Google's favicon service (128px — fine for a 48px tile @2x). */
function faviconUrlForDomain(domain: string): string {
  return `${GOOGLE_FAVICON_ENDPOINT}?domain=${encodeURIComponent(domain)}&sz=128`;
}

/**
 * Resolve a company name to an ordered list of logo image URLs.
 *
 * Domain resolution:
 * 1. Exact dictionary hit (most accurate).
 * 2. Dictionary hit after trimming trailing location words.
 * 3. A `{slug}.com` guess for everything else.
 *
 * URL chain:
 * 1. Logo.dev at 256px retina — only when a publishable key is configured.
 * 2. Google's keyless favicon service — used while no key is set, and as a
 *    retry when Logo.dev has no entry for the domain (it 404s thanks to
 *    `fallback=404`).
 *
 * The component walks this list on image error and finally falls back to the
 * initial-letter monogram.
 */
export function getCompanyLogoCandidates(companyName: string): string[] {
  if (!companyName || !companyName.trim()) return [];

  const key = normalizeCompanyName(companyName);
  if (!key) return [];

  const trimmedKey = stripLocationSuffix(key);
  const domain = DOMAIN_MAP[key] ?? DOMAIN_MAP[trimmedKey] ?? `${key}.com`;

  const urls: string[] = [];
  if (HAS_LOGO_DEV_TOKEN) urls.push(logoDevUrlForDomain(domain));
  urls.push(faviconUrlForDomain(domain));
  return urls;
}

/**
 * Resolve a company name to its best available logo image URL, or `null` for
 * an empty name. Returns Logo.dev when a key is configured, otherwise the
 * keyless favicon fallback.
 */
export function getCompanyLogoUrl(companyName: string): string | null {
  return getCompanyLogoCandidates(companyName)[0] ?? null;
}
