// Shared formatting helpers used by both the owner app and the customer menu.

export const CURRENCIES: { code: string; label: string; symbol: string }[] = [
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$' },
  { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
  { code: 'AED', label: 'UAE Dirham', symbol: 'AED' },
  { code: 'SAR', label: 'Saudi Riyal', symbol: 'SAR' },
  { code: 'QAR', label: 'Qatari Riyal', symbol: 'QAR' },
  { code: 'PKR', label: 'Pakistani Rupee', symbol: '₨' },
  { code: 'BDT', label: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', label: 'Chinese Yuan', symbol: '¥' },
  { code: 'KRW', label: 'South Korean Won', symbol: '₩' },
  { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
  { code: 'MYR', label: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'IDR', label: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'TRY', label: 'Turkish Lira', symbol: '₺' },
  { code: 'BRL', label: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', label: 'Mexican Peso', symbol: 'MX$' },
  { code: 'NGN', label: 'Nigerian Naira', symbol: '₦' },
  { code: 'ZAR', label: 'South African Rand', symbol: 'R' },
  { code: 'KES', label: 'Kenyan Shilling', symbol: 'KSh' },
  { code: 'EGP', label: 'Egyptian Pound', symbol: 'E£' },
  { code: 'CHF', label: 'Swiss Franc', symbol: 'CHF' },
  { code: 'SEK', label: 'Swedish Krona', symbol: 'kr' },
  { code: 'NZD', label: 'New Zealand Dollar', symbol: 'NZ$' },
];

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string) {
  const code = (currency || 'USD').toUpperCase();
  let formatter = formatterCache.get(code);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en', {
        style: 'currency',
        currency: code,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      formatter = new Intl.NumberFormat('en', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    formatterCache.set(code, formatter);
  }
  return formatter;
}

/** Format an amount in the restaurant's currency (e.g. $12.50, €12,50, ₹12.50). */
export function formatMoney(amount: number, currency: string = 'USD'): string {
  const value = Number.isFinite(amount) ? amount : 0;
  try {
    return getFormatter(currency).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export function currencySymbol(currency: string = 'USD'): string {
  const match = formatMoney(0, currency).replace(/[\d.,\s]/g, '');
  return match || '$';
}

/** Parse a JSON array column or a comma separated list into a clean string array. */
export function parseList(raw?: string | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return (raw as unknown[]).filter(Boolean).map(String);
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
  } catch {
    // plain comma separated fallback
  }
  return raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

/** Parse a JSON object column safely (used for translations). */
export function parseTranslations(raw?: string | null): Record<string, { name?: string; description?: string }> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, { name?: string; description?: string }>;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // ignore malformed data
  }
  return {};
}

export function timeAgo(value: string): string {
  if (!value) return '';
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return value;
  const diff = Math.max(0, Date.now() - date.getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
