import type { CurrencyCode, ShopService } from '../types';

export const KURDISH_FLAG_BG = '/src/assets/images/kurdish_flag_bg_1798535590723.jpg';

export const KURDISTAN_CITIES: string[] = [
  'هەولێر',
  'سلێمانی',
  'دهۆک',
  'هەڵەبجە',
  'کەرکووک',
  'زاخۆ',
  'ڕانیە',
  'سۆران',
  'کەلار',
  'ئاکرێ',
  'شوێنی تر',
];

export const TIME_SLOTS: string[] = [
  '09:00',
  '09:45',
  '10:30',
  '11:15',
  '12:00',
  '13:00',
  '13:45',
  '14:30',
  '15:15',
  '16:00',
  '16:45',
  '17:30',
  '18:15',
  '19:00',
  '19:45',
  '20:30',
];

export const QUICK_MESSAGE_PROMPTS: string[] = [
  'سڵاو، ئایا ئەمڕۆ کاتی بەتاڵت هەیە؟',
  '٥ خولەک دوا دەکەوم، کێشە نییە؟',
  'دەکرێت قژ و ڕیش پێکەوە بێت؟',
  'ناونیشانی وردی سەرتاشخانە چییە؟',
];

export const STARTER_SERVICE_TEMPLATE: ShopService[] = [
  { id: 'haircut', name: 'قژبڕینی مۆدێرن', durationMinutes: 30, price: 10000 },
  { id: 'beard-trim', name: 'چاککردنی ڕیش', durationMinutes: 20, price: 5000 },
  { id: 'hair-and-beard', name: 'قژ و ڕیش پێکەوە', durationMinutes: 45, price: 15000 },
];

export const KURDISH_WEEKDAYS = [
  'یەکشەممە',
  'دووشەممە',
  'سێشەممە',
  'چوارشەممە',
  'پێنجشەممە',
  'هەینی',
  'شەممە',
];

export const KURDISH_WEEKDAYS_SHORT = [
  'یەک',
  'دوو',
  'سێ',
  'چوار',
  'پێنج',
  'هەینی',
  'شەممە',
];

export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  EMAIL_PATTERN: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  NAME_MAX: 80,
  CITY_MAX: 60,
  ADDRESS_MAX: 160,
  HOURS_MAX: 80,
  BIO_MAX: 400,
  EMAIL_MAX: 160,
  NOTE_MAX: 400,
  LAST_MESSAGE_MAX: 300,
  MESSAGE_MAX: 1000,
  MAX_SERVICES: 12,
} as const;

export function sanitizeText(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export function slugifyServiceId(raw: string, fallbackIndex: number): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `svc-${fallbackIndex + 1}-${Date.now().toString(36).slice(-4)}`;
}

export function buildSlotId(shopOwnerId: string, date: string, time: string): string {
  return `${shopOwnerId}_${date}_${time.replace(':', '')}`;
}

export function buildConversationId(clientId: string, shopOwnerId: string): string {
  return `${clientId}_${shopOwnerId}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getUpcomingDates(count = 14): { iso: string; dayShort: string; dayNum: string; monthNum: string }[] {
  const out: { iso: string; dayShort: string; dayNum: string; monthNum: string }[] = [];
  const base = new Date();
  for (let offset = 0; offset < count; offset += 1) {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
    out.push({
      iso: formatDateISO(dt),
      dayShort: KURDISH_WEEKDAYS_SHORT[dt.getDay()],
      dayNum: String(dt.getDate()),
      monthNum: String(dt.getMonth() + 1).padStart(2, '0'),
    });
  }
  return out;
}

export function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return `${KURDISH_WEEKDAYS[dt.getDay()]} ${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
}

export function formatTimestampTime(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const dt = ts.toDate();
  const now = new Date();
  const sameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();
  if (sameDay) {
    return dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function formatPrice(amount: number, currency: CurrencyCode): string {
  const formatted = Number(amount || 0).toLocaleString('en-US');
  return currency === 'USD' ? `$${formatted}` : `${formatted} د.ع`;
}

export function statusLabelKu(status: 'pending' | 'confirmed' | 'completed' | 'cancelled'): {
  text: string;
  color: string;
} {
  switch (status) {
    case 'pending':
      return { text: 'چاوەڕێی پەسەندکردن', color: 'text-[#FACC15]' };
    case 'confirmed':
      return { text: 'پەسەندکراو', color: 'text-white' };
    case 'completed':
      return { text: 'تەواوبوو', color: 'text-[#C4C4BC]' };
    case 'cancelled':
      return { text: 'هەڵوەشاوەتەوە', color: 'text-[#F87171]' };
  }
}
