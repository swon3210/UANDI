// Dayjs mock for Storybook — supports the subset of API used in components/stories

const DAY_NAMES = {
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
const MONTH_NAMES_EN = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const TOKENS = /YYYY|MMM|MM|M|DD|D|ddd|dd|HH|mm/g;

/** 툴바 Locale(preview.tsx 가 <html lang>에 맞춘다) */
function mockLocale(): 'ko' | 'en' {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ko';
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function startDate(d: Date, unit?: string): Date {
  if (unit === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (unit === 'week') return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  if (unit === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
  if (unit === 'year') return new Date(d.getFullYear(), 0, 1);
  return d;
}

function toNativeDate(other: any): Date {
  return other._d || other.toDate?.() || new Date(other);
}

function compare(d: Date, other: any, unit?: string) {
  return startDate(d, unit).getTime() - startDate(toNativeDate(other), unit).getTime();
}

function dayjsObj(d: Date) {
  const obj = {
    _d: d,
    format(fmt: string) {
      const locale = mockLocale();
      const month = d.getMonth() + 1;
      const weekday = DAY_NAMES[locale][d.getDay()];
      const values: Record<string, string> = {
        YYYY: String(d.getFullYear()),
        MMM: locale === 'en' ? MONTH_NAMES_EN[month - 1] : `${month}월`,
        MM: pad(month),
        M: String(month),
        DD: pad(d.getDate()),
        D: String(d.getDate()),
        ddd: weekday,
        dd: locale === 'en' ? weekday.slice(0, 2) : weekday,
        HH: pad(d.getHours()),
        mm: pad(d.getMinutes()),
      };
      return fmt.replace(TOKENS, (token) => values[token]);
    },
    toDate() {
      return new Date(d);
    },
    year(n?: number): any {
      if (n === undefined) return d.getFullYear();
      const nd = new Date(d);
      nd.setFullYear(n);
      return dayjsObj(nd);
    },
    month(n?: number): any {
      if (n === undefined) return d.getMonth();
      const nd = new Date(d);
      nd.setMonth(n);
      return dayjsObj(nd);
    },
    valueOf() {
      return d.getTime();
    },
    date() {
      return d.getDate();
    },
    daysInMonth() {
      return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    },
    hour(n?: number): any {
      if (n === undefined) return d.getHours();
      const nd = new Date(d);
      nd.setHours(n);
      return dayjsObj(nd);
    },
    day() {
      return d.getDay();
    },
    startOf(unit: string) {
      if (unit === 'day') return dayjsObj(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
      if (unit === 'month') return dayjsObj(new Date(d.getFullYear(), d.getMonth(), 1));
      if (unit === 'week') {
        const diff = d.getDay();
        return dayjsObj(new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff));
      }
      if (unit === 'year') return dayjsObj(startDate(d, 'year'));
      return dayjsObj(new Date(d));
    },
    endOf(unit: string) {
      if (unit === 'day')
        return dayjsObj(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999));
      if (unit === 'month') return dayjsObj(new Date(d.getFullYear(), d.getMonth() + 1, 0));
      if (unit === 'week') {
        const s = startDate(d, 'week');
        return dayjsObj(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6));
      }
      if (unit === 'year') return dayjsObj(new Date(d.getFullYear(), 11, 31));
      return dayjsObj(new Date(d));
    },
    add(n: number, unit: string) {
      const nd = new Date(d);
      if (unit === 'day') nd.setDate(nd.getDate() + n);
      if (unit === 'month') nd.setMonth(nd.getMonth() + n);
      if (unit === 'year') nd.setFullYear(nd.getFullYear() + n);
      return dayjsObj(nd);
    },
    subtract(n: number, unit: string) {
      return obj.add(-n, unit);
    },
    diff(other: any, unit?: string) {
      const otherDate = other._d || other.toDate?.() || new Date(other);
      const ms = d.getTime() - otherDate.getTime();
      if (unit === 'day') return Math.floor(ms / 86400000);
      if (unit === 'month')
        return (
          (d.getFullYear() - otherDate.getFullYear()) * 12 + d.getMonth() - otherDate.getMonth()
        );
      return ms;
    },
    isBefore(other: any, unit?: string) {
      return compare(d, other, unit) < 0;
    },
    isAfter(other: any, unit?: string) {
      return compare(d, other, unit) > 0;
    },
    isSame(other: any, unit?: string) {
      return compare(d, other, unit) === 0;
    },
    isoWeekday(target?: number) {
      // ISO weekday: 1=Mon, 7=Sun
      const current = d.getDay() === 0 ? 7 : d.getDay();
      if (target === undefined) return current;
      const diff = target - current;
      const nd = new Date(d);
      nd.setDate(nd.getDate() + diff);
      return dayjsObj(nd);
    },
    locale() {
      return obj;
    },
  };
  return obj;
}

function dayjs(date?: string | Date | number) {
  const d = date !== undefined ? new Date(date) : new Date();
  return dayjsObj(d);
}

dayjs.extend = () => {};
dayjs.locale = () => {};

export default dayjs;
