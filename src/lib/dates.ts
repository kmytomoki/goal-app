// 日付の扱い。「1日」は朝4時に切り替わる（0時を過ぎて答えても、その夜の分として残す）。
// 日付は端末の時刻で計算し、"YYYY-MM-DD" の文字列で持つ。

export const DAY_START_HOUR = 4;

export interface ClockTime {
  hour: number;
  minute: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** アプリ上の「今日」。朝4時より前は前日として扱う。 */
export function logicalDate(now: Date): string {
  const d = new Date(now);
  if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1);
  return toKey(d);
}

function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: string, days: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return toKey(d);
}

/** 0 = 日曜 … 6 = 土曜 */
export function weekdayOf(key: string): number {
  return parseKey(key).getDay();
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86_400_000);
}

/** 日曜は休む日。 */
export const isRestDay = (key: string) => weekdayOf(key) === 0;

/** その夜に決めた「最初の15分」をやる日。土曜の夜に決めた分は、日曜を休んで月曜にやる。 */
export function nextActiveDay(key: string): string {
  const next = addDays(key, 1);
  return isRestDay(next) ? addDays(next, 1) : next;
}

/** その日付の、指定した時刻。朝4時より前の時刻は、暦の上では翌日になる。 */
export function dateAt(key: string, time: ClockTime): Date {
  const d = parseKey(key);
  if (time.hour < DAY_START_HOUR) d.setDate(d.getDate() + 1);
  d.setHours(time.hour, time.minute, 0, 0);
  return d;
}

export const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

export function formatDate(key: string): string {
  const d = parseKey(key);
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAY_LABELS[d.getDay()]}）`;
}

export const formatTime = (t: ClockTime) => `${t.hour}:${pad(t.minute)}`;

export function shiftTime(t: ClockTime, minutes: number): ClockTime {
  const total = (t.hour * 60 + t.minute + minutes + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

/** ビジョンで思い描く時期の初期値。11〜12か月ほど先の12月にそろえる。 */
export function defaultTargetLabel(now: Date): string {
  const year = now.getMonth() < 6 ? now.getFullYear() : now.getFullYear() + 1;
  return `${year}年12月`;
}
