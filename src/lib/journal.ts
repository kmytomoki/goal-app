// アプリのデータと、その変え方。画面や端末の機能には依存しない。
import { addDays, type ClockTime, defaultTargetLabel, isRestDay, logicalDate, nextActiveDay } from './dates.ts';
import { IF_THEN, questionFor, type ThemeId, THEMES, themeOf } from './questions.ts';

export interface NightEntry {
  date: string;
  theme: ThemeId;
  question: string;
  answer: string;
  followUp: { question: string; answer: string } | null;
  /** 翌朝に見せる、本人の言葉の一文。 */
  phrase: string;
  /** AIが書いたまとめ。AIを使わないときは null。 */
  summary: string | null;
  completedAt: string;
}

export interface Step {
  text: string;
  doneAt: string | null;
}

export interface Vision {
  text: string;
  updatedAt: string | null;
  /** 書き直す前の文。古い順。 */
  history: { replacedAt: string; text: string }[];
}

export interface Settings {
  targetLabel: string;
  nightOn: boolean;
  nightTime: ClockTime;
  morningOn: boolean;
  morningTime: ClockTime;
}

export type NightStage = 'question' | 'followUp' | 'step';

/** 書きかけの夜。途中で閉じても、その日のうちなら続きから始まる。 */
export interface NightDraft {
  date: string;
  stage: NightStage;
  answer: string;
  followUpQuestion: string | null;
  followUpAnswer: string;
  step: string;
}

export interface AppData {
  version: 1;
  /** 使い始めた日。null なら初回の設定がまだ。 */
  startedOn: string | null;
  settings: Settings;
  vision: Vision;
  nights: Record<string, NightEntry>;
  /** キーは「やる日」。 */
  steps: Record<string, Step>;
  draft: NightDraft | null;
  timer: { date: string; endsAt: number } | null;
}

export function createInitialData(now: Date): AppData {
  return {
    version: 1,
    startedOn: null,
    settings: {
      targetLabel: defaultTargetLabel(now),
      nightOn: true,
      nightTime: { hour: 22, minute: 0 },
      morningOn: true,
      morningTime: { hour: 7, minute: 0 },
    },
    vision: { text: '', updatedAt: null, history: [] },
    nights: {},
    steps: {},
    draft: null,
    timer: null,
  };
}

const PHRASE_MAX = 60;

/** 本人の言葉から一文を取り出す。最初の文を使い、長すぎるときだけ切る。 */
export function pickPhrase(text: string): string {
  const first = text.trim().split(/(?<=[。！？!?])|\n/)[0]?.trim() ?? '';
  return first.length > PHRASE_MAX ? `${first.slice(0, PHRASE_MAX - 1)}…` : first;
}

export function updateVision(data: AppData, text: string, now: Date): AppData {
  const next = text.trim();
  const { vision } = data;
  if (next === vision.text) return data;
  const at = now.toISOString();
  return {
    ...data,
    vision: {
      text: next,
      updatedAt: at,
      history: vision.text ? [...vision.history, { replacedAt: at, text: vision.text }] : vision.history,
    },
  };
}

/** その日の夜の続き。書きかけがあれば続きから、答え終えていれば直せる状態で始める。 */
export function openDraft(data: AppData, date: string): NightDraft {
  if (data.draft?.date === date) return data.draft;
  const entry = data.nights[date];
  return {
    date,
    stage: 'question',
    answer: entry?.answer ?? '',
    followUpQuestion: entry?.followUp?.question ?? null,
    followUpAnswer: entry?.followUp?.answer ?? '',
    step: data.steps[nextActiveDay(date)]?.text ?? '',
  };
}

export function setStep(data: AppData, date: string, text: string): AppData {
  const steps = { ...data.steps };
  const next = text.trim();
  if (!next) delete steps[date];
  else if (steps[date]?.text !== next) steps[date] = { text: next, doneAt: null };
  return { ...data, steps };
}

export function setStepDone(data: AppData, date: string, done: boolean, now: Date): AppData {
  const step = data.steps[date];
  if (!step) return data;
  return {
    ...data,
    steps: { ...data.steps, [date]: { ...step, doneAt: done ? now.toISOString() : null } },
    timer: data.timer?.date === date ? null : data.timer,
  };
}

/** 平日と土曜の夜を終える。問いに答えず、最初の15分だけ決めて終えてもよい。 */
export function completeNight(data: AppData, draft: NightDraft, now: Date): AppData {
  const { date } = draft;
  const answer = draft.answer.trim();
  const followUpAnswer = draft.followUpAnswer.trim();
  const theme = themeOf(date).id;
  // 朝に障害だけを見せても力にならない。「もし〜なら〜する」を掘り下げで書いたなら、そちらを残す。
  const planned = theme === 'obstacle' && !IF_THEN.test(answer) && IF_THEN.test(followUpAnswer);
  const entry: NightEntry = {
    date,
    theme,
    question: questionFor(date, data.startedOn ?? date, data.settings.targetLabel),
    answer,
    followUp:
      draft.followUpQuestion && followUpAnswer
        ? { question: draft.followUpQuestion, answer: followUpAnswer }
        : null,
    phrase: pickPhrase(planned ? followUpAnswer : answer),
    summary: null,
    completedAt: now.toISOString(),
  };
  const next = setStep(data, nextActiveDay(date), draft.step);
  return { ...next, nights: { ...next.nights, [date]: entry }, draft: null };
}

/** 日曜の夜を終える。ビジョンを読み返し、必要なら直す。 */
export function completeRestNight(data: AppData, date: string, visionText: string, now: Date): AppData {
  const next = updateVision(data, visionText, now);
  const entry: NightEntry = {
    date,
    theme: 'rest',
    question: THEMES[0].questions[0],
    answer: '',
    followUp: null,
    phrase: pickPhrase(next.vision.text),
    summary: null,
    completedAt: now.toISOString(),
  };
  return { ...next, nights: { ...next.nights, [date]: entry }, draft: null };
}

export function setSummary(data: AppData, date: string, summary: string): AppData {
  const entry = data.nights[date];
  return entry ? { ...data, nights: { ...data.nights, [date]: { ...entry, summary } } } : data;
}

export function deleteNight(data: AppData, date: string): AppData {
  const nights = { ...data.nights };
  delete nights[date];
  return { ...data, nights };
}

/** 新しい順の記録。 */
export function listNights(data: AppData): NightEntry[] {
  return Object.values(data.nights).sort((a, b) => b.date.localeCompare(a.date));
}

/** 同じテーマの、前回の答え。 */
export function previousAnswer(data: AppData, date: string, theme: ThemeId): NightEntry | null {
  return listNights(data).find((n) => n.date < date && n.theme === theme && n.answer) ?? null;
}

/** 日曜に読み返す、その週に書いた答え。 */
export function answersOfWeek(data: AppData, sunday: string): NightEntry[] {
  const from = addDays(sunday, -6);
  return listNights(data)
    .filter((n) => n.date >= from && n.date < sunday && n.answer)
    .reverse();
}

export interface MorningNote {
  phrase: string;
  step: string;
}

/** 朝のひとこと。前の晩の言葉と、最初の15分。どちらもなければ null。 */
export function morningNoteFor(data: AppData, date: string): MorningNote | null {
  const phrase =
    listNights(data).find((n) => n.date < date && nextActiveDay(n.date) === date && n.phrase)?.phrase ?? '';
  const step = data.steps[date]?.text ?? '';
  return phrase || step ? { phrase, step } : null;
}

export type DayMark = 'done' | 'open' | 'rest' | 'before' | 'today' | 'future';

/** 今週と先週の2週間分（月曜始まり）。 */
export function twoWeeks(data: AppData, today: string): { date: string; mark: DayMark }[] {
  let monday = today;
  while (new Date(`${monday}T12:00:00`).getDay() !== 1) monday = addDays(monday, -1);
  return Array.from({ length: 14 }, (_, i) => {
    const date = addDays(monday, i - 7);
    return { date, mark: markOf(data, date, today) };
  });
}

function markOf(data: AppData, date: string, today: string): DayMark {
  if (data.steps[date]?.doneAt) return 'done';
  if (isRestDay(date)) return 'rest';
  if (date > today) return 'future';
  if (date === today) return 'today';
  if (!data.startedOn || date < data.startedOn) return 'before';
  return 'open';
}

export interface Reminder {
  id: string;
  at: Date;
  title: string;
  body: string;
  route: '/night' | '/' | '/timer';
}

/** iOSで予約できる通知は64件まで。開くたびに予約し直すので、4週間分で足りる。 */
const REMINDER_DAYS = 28;

export function planReminders(data: AppData, now: Date, at: (key: string, time: ClockTime) => Date): Reminder[] {
  if (!data.startedOn) return [];
  const { settings, startedOn } = data;
  const today = logicalDate(now);
  const reminders: Reminder[] = [];

  for (let i = 0; i < REMINDER_DAYS; i++) {
    const date = addDays(today, i);
    if (settings.nightOn && !data.nights[date]) {
      const rest = isRestDay(date);
      reminders.push({
        id: `night-${date}`,
        at: at(date, settings.nightTime),
        title: rest ? '今日は休む日' : `今夜の問い：${themeOf(date).label}`,
        body: rest ? 'ビジョンを読み返すだけの夜です。' : questionFor(date, startedOn, settings.targetLabel),
        route: '/night',
      });
    }
    const note = settings.morningOn && !data.steps[date]?.doneAt ? morningNoteFor(data, date) : null;
    if (note) {
      reminders.push({
        id: `morning-${date}`,
        at: at(date, settings.morningTime),
        title: note.step ? `最初の15分：${note.step}` : 'おはようございます',
        body: note.phrase || '始めるだけで十分です。',
        route: '/',
      });
    }
  }

  if (data.timer) {
    reminders.push({
      id: 'timer',
      at: new Date(data.timer.endsAt),
      title: '15分たちました',
      body: '続けても、ここで終えても大丈夫です。',
      route: '/timer',
    });
  }
  return reminders.filter((r) => r.at.getTime() > now.getTime());
}

// --- 保存とバックアップ ---

export const serialize = (data: AppData) => JSON.stringify(data);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const isDateKey = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown): v is ClockTime =>
  isObject(v) && Number.isInteger(v.hour) && Number.isInteger(v.minute) &&
  (v.hour as number) >= 0 && (v.hour as number) < 24 && (v.minute as number) >= 0 && (v.minute as number) < 60;

const isNight = (v: unknown): v is NightEntry =>
  isObject(v) && isText(v.date) && THEMES.some((t) => t.id === v.theme) && isText(v.question) &&
  isText(v.answer) && isText(v.phrase) && isText(v.completedAt) &&
  (v.summary === null || isText(v.summary)) &&
  (v.followUp === null || (isObject(v.followUp) && isText(v.followUp.question) && isText(v.followUp.answer)));

const isStep = (v: unknown): v is Step =>
  isObject(v) && isText(v.text) && (v.doneAt === null || isText(v.doneAt));

const isVision = (v: unknown): v is Vision =>
  isObject(v) && isText(v.text) && (v.updatedAt === null || isText(v.updatedAt)) && Array.isArray(v.history) &&
  v.history.every((h) => isObject(h) && isText(h.replacedAt) && isText(h.text));

const isSettings = (v: unknown): v is Settings =>
  isObject(v) && isText(v.targetLabel) && typeof v.nightOn === 'boolean' && typeof v.morningOn === 'boolean' &&
  isTime(v.nightTime) && isTime(v.morningTime);

const isDraft = (v: unknown): v is NightDraft =>
  isObject(v) && isText(v.date) && ['question', 'followUp', 'step'].includes(v.stage as string) &&
  isText(v.answer) && (v.followUpQuestion === null || isText(v.followUpQuestion)) &&
  isText(v.followUpAnswer) && isText(v.step);

/** 保存した文字列を読む。形が違えば null（中途半端に読み込んで記録を失わないため）。 */
export function parseData(raw: string): AppData | null {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(v) || v.version !== 1) return null;
  if (!(v.startedOn === null || (isText(v.startedOn) && isDateKey(v.startedOn)))) return null;
  if (!isSettings(v.settings) || !isVision(v.vision) || !isObject(v.nights) || !isObject(v.steps)) return null;
  if (!Object.entries(v.nights).every(([k, n]) => isDateKey(k) && isNight(n) && n.date === k)) return null;
  if (!Object.entries(v.steps).every(([k, s]) => isDateKey(k) && isStep(s))) return null;
  const timer = v.timer;
  return {
    version: 1,
    startedOn: v.startedOn,
    settings: v.settings,
    vision: v.vision,
    nights: v.nights as Record<string, NightEntry>,
    steps: v.steps as Record<string, Step>,
    draft: isDraft(v.draft) ? v.draft : null,
    timer: isObject(timer) && isText(timer.date) && typeof timer.endsAt === 'number'
      ? { date: timer.date, endsAt: timer.endsAt }
      : null,
  };
}
