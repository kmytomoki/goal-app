// 端末に頼る部分：保存・通知・APIキー・触覚。
// Web は画面の確認用なので、通知と触覚は何もせず、APIキーは保存しない。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { type AppData, parseData, type Reminder, serialize } from './journal.ts';

const DATA_KEY = 'goal-app/data';
const BROKEN_KEY = 'goal-app/data-unreadable';
const API_KEY = 'goal-app.gemini-key';
const isWeb = Platform.OS === 'web';

export type LoadResult = { kind: 'empty' } | { kind: 'ok'; data: AppData } | { kind: 'broken'; raw: string };

export async function loadData(): Promise<LoadResult> {
  const raw = await AsyncStorage.getItem(DATA_KEY);
  if (raw === null) return { kind: 'empty' };
  const data = parseData(raw);
  return data ? { kind: 'ok', data } : { kind: 'broken', raw };
}

let writing: Promise<void> = Promise.resolve();

/** 保存は呼んだ順に1つずつ行う（入力中の連続保存で古い内容が後から書かれないように）。 */
export function saveData(data: AppData): Promise<void> {
  const raw = serialize(data);
  writing = writing.catch(() => {}).then(() => AsyncStorage.setItem(DATA_KEY, raw));
  return writing;
}

/** 読めなかったデータは消さず、別の場所に残す。 */
export const keepUnreadable = (raw: string) => AsyncStorage.setItem(BROKEN_KEY, raw);

export const loadApiKey = async () => (isWeb ? null : SecureStore.getItemAsync(API_KEY));

export async function saveApiKey(key: string | null): Promise<void> {
  if (isWeb) return;
  if (key) await SecureStore.setItemAsync(API_KEY, key);
  else await SecureStore.deleteItemAsync(API_KEY);
}

if (!isWeb) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export type NotificationAccess = 'granted' | 'denied' | 'unasked' | 'unsupported';

const toAccess = (p: Notifications.NotificationPermissionsStatus): NotificationAccess =>
  p.granted ? 'granted' : p.canAskAgain ? 'unasked' : 'denied';

export const getNotificationAccess = async (): Promise<NotificationAccess> =>
  isWeb ? 'unsupported' : toAccess(await Notifications.getPermissionsAsync());

export const requestNotificationAccess = async (): Promise<NotificationAccess> =>
  isWeb ? 'unsupported' : toAccess(await Notifications.requestPermissionsAsync());

let scheduling: Promise<void> = Promise.resolve();
let wanted = 0;

/** 予約を全部入れ直す。続けて呼ばれたら、最後の予定だけを反映する。 */
export function syncReminders(reminders: Reminder[]): Promise<void> {
  if (isWeb) return Promise.resolve();
  const turn = ++wanted;
  scheduling = scheduling
    .catch(() => {})
    .then(async () => {
      if (turn !== wanted) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      if ((await getNotificationAccess()) !== 'granted') return;
      for (const r of reminders) {
        if (turn !== wanted) return;
        await Notifications.scheduleNotificationAsync({
          identifier: r.id,
          content: { title: r.title, body: r.body, sound: true, data: { route: r.route } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
        });
      }
    });
  return scheduling;
}

/** 10秒後に1件だけ届ける。通知が本当に届くかを確かめるため。 */
export async function sendTestReminder(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: 'test',
    content: { title: 'お知らせの確認', body: 'この形で、夜の問いが届きます。', sound: true, data: { route: '/night' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 10_000) },
  });
}

/** 通知を押して開いたとき、その行き先を渡す。 */
export function onReminderOpened(go: (route: Reminder['route']) => void): () => void {
  if (isWeb) return () => {};
  const open = (response: Notifications.NotificationResponse | null) => {
    const route = response?.notification.request.content.data?.route;
    if (route === '/night' || route === '/' || route === '/timer') go(route);
  };
  open(Notifications.getLastNotificationResponse());
  Notifications.clearLastNotificationResponse();
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  return () => subscription.remove();
}

export const tapFeedback = () => {
  if (!isWeb) void Haptics.selectionAsync().catch(() => {});
};

export const successFeedback = () => {
  if (!isWeb) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};
