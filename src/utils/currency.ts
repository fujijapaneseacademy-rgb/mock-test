export type CurrencyCode = 'INR' | 'AED' | 'USD' | 'EUR' | 'GBP';
export type PlanId = 'monthly' | 'annual' | 'lifetime';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  region: string;
  prices: Record<PlanId, number>;
}

export const CURRENCY_CONFIGS: Record<CurrencyCode, CurrencyConfig> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'INR (₹)',
    region: 'India',
    prices: { monthly: 499, annual: 2999, lifetime: 7999 },
  },
  AED: {
    code: 'AED',
    symbol: 'AED ',
    label: 'AED (د.إ)',
    region: 'Dubai / UAE',
    prices: { monthly: 39, annual: 179, lifetime: 449 },
  },
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    region: 'United States / Global',
    prices: { monthly: 10, annual: 49, lifetime: 129 },
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€)',
    region: 'Europe',
    prices: { monthly: 9, annual: 45, lifetime: 119 },
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'GBP (£)',
    region: 'United Kingdom',
    prices: { monthly: 8, annual: 39, lifetime: 99 },
  },
};

const STORAGE_KEY = 'fuji_preferred_currency';

export function detectDefaultCurrency(): CurrencyCode {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEY) as CurrencyCode | null;
    if (saved && saved in CURRENCY_CONFIGS) {
      return saved;
    }

    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
      if (tz === 'Asia/Dubai' || tz === 'Asia/Muscat' || tz === 'Asia/Qatar' || tz === 'Asia/Riyadh') return 'AED';
      if (tz === 'Europe/London') return 'GBP';
      if (tz.startsWith('Europe/')) return 'EUR';
      if (tz.startsWith('America/')) return 'USD';
    } catch {
      // Fallback below
    }
  }
  return 'INR';
}

export function savePreferredCurrency(currency: CurrencyCode): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, currency);
  }
}

export function getPlanAmount(planId: PlanId, currency: CurrencyCode): number {
  return CURRENCY_CONFIGS[currency]?.prices[planId] ?? CURRENCY_CONFIGS.INR.prices[planId];
}

export function formatPlanPrice(planId: PlanId, currency: CurrencyCode): string {
  const cfg = CURRENCY_CONFIGS[currency] || CURRENCY_CONFIGS.INR;
  const amount = cfg.prices[planId];
  const formattedNumber =
    currency === 'INR'
      ? amount.toLocaleString('en-IN')
      : amount.toLocaleString('en-US');
  return `${cfg.symbol}${formattedNumber}`;
}

/**
 * Convert an IST (UTC+5:30) hour & minute into the visitor's local timezone.
 */
export function formatISTToLocal(
  istHour: number,
  istMinute: number = 0
): {
  istTimeStr: string;
  localTimeStr: string;
  localTimeZone: string;
} {
  const istPeriod = istHour >= 12 ? 'PM' : 'AM';
  const istHour12 = istHour % 12 === 0 ? 12 : istHour % 12;
  const istTimeStr = `${istHour12}:${String(istMinute).padStart(2, '0')} ${istPeriod} IST`;

  try {
    const now = new Date();
    // Create UTC timestamp corresponding to today's IST hour/minute (IST = UTC + 330 mins)
    const utcMillis =
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), istHour, istMinute) -
      330 * 60 * 1000;
    const targetDate = new Date(utcMillis);

    const localTimeStr = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(targetDate);

    const tzParts = new Intl.DateTimeFormat(undefined, {
      timeZoneName: 'short',
    }).formatToParts(targetDate);
    const localTimeZone = tzParts.find((p) => p.type === 'timeZoneName')?.value || 'Local';

    return { istTimeStr, localTimeStr, localTimeZone };
  } catch {
    return {
      istTimeStr,
      localTimeStr: istTimeStr,
      localTimeZone: 'IST',
    };
  }
}
