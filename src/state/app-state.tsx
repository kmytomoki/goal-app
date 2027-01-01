import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { dateAt, logicalDate } from '@/lib/dates';
import { keepUnreadable, loadApiKey, loadData, saveApiKey, saveData, syncReminders } from '@/lib/device';
import { type AppData, createInitialData, planReminders } from '@/lib/journal';

interface AppStateValue {
  data: AppData;
  update: (change: (data: AppData) => AppData) => void;
  /** 今の時刻。1分ごとと、アプリに戻ったときに進む。 */
  now: Date;
  /** アプリ上の今日（朝4時に切り替わる）。 */
  today: string;
  apiKey: string | null;
  setApiKey: (key: string | null) => Promise<void>;
  /** 通知の許可が変わったあとに呼ぶと、予約を入れ直す。 */
  refreshReminders: () => void;
  saveFailed: boolean;
}

const Context = createContext<AppStateValue | null>(null);

export function useApp(): AppStateValue {
  const value = use(Context);
  if (!value) throw new Error('AppStateProvider の外で useApp が呼ばれました');
  return value;
}

/** 画面の明るさを決めるための時刻。読み込み中でも使える。 */
export const useClockHour = () => (use(Context)?.now ?? new Date()).getHours();

type Loaded = { kind: 'loading' } | { kind: 'broken'; raw: string } | { kind: 'ready' };

interface ProviderProps {
  children: ReactNode;
  renderLoading: () => ReactNode;
  renderBroken: (startOver: () => void) => ReactNode;
}

export function AppStateProvider({ children, renderLoading, renderBroken }: ProviderProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [data, setData] = useState<AppData>(() => createInitialData(new Date()));
  const [apiKey, setApiKeyState] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [reminderTurn, setReminderTurn] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    void (async () => {
      const [result, key] = await Promise.all([loadData(), loadApiKey().catch(() => null)]);
      setApiKeyState(key);
      if (result.kind === 'ok') setData(result.data);
      setLoaded(result.kind === 'broken' ? result : { kind: 'ready' });
    })();
  }, []);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60_000);
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && tick());
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  const ready = loaded.kind === 'ready';

  useEffect(() => {
    if (!ready) return;
    saveData(data).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  }, [ready, data]);

  // 予定の中身が変わったときだけ予約し直す（入力のたびには動かさない）。
  const today = logicalDate(now);
  const plan = useMemo(
    () => JSON.stringify(planReminders(data, new Date(), dateAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 日付が変わったら予定を作り直す
    [data, today],
  );
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const reminders = JSON.parse(plan).map((r: { at: string }) => ({ ...r, at: new Date(r.at) }));
      syncReminders(reminders).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [ready, plan, reminderTurn]);

  const update = useCallback((change: (d: AppData) => AppData) => setData(change), []);
  const setApiKey = useCallback(async (key: string | null) => {
    await saveApiKey(key);
    setApiKeyState(key);
  }, []);
  const refreshReminders = useCallback(() => setReminderTurn((n) => n + 1), []);

  const value = useMemo(
    () => ({ data, update, now, today, apiKey, setApiKey, refreshReminders, saveFailed }),
    [data, update, now, today, apiKey, setApiKey, refreshReminders, saveFailed],
  );

  if (loaded.kind === 'loading') return renderLoading();
  if (loaded.kind === 'broken') {
    const { raw } = loaded;
    return renderBroken(() => {
      void keepUnreadable(raw).then(() => setLoaded({ kind: 'ready' }));
    });
  }
  return <Context value={value}>{children}</Context>;
}
