import { useState } from 'react';
import { View } from 'react-native';

import { logicalDate } from '@/lib/dates';
import { requestNotificationAccess } from '@/lib/device';
import { updateVision } from '@/lib/journal';
import { useApp } from '@/state/app-state';
import { BackupPanel } from '@/ui/backup-panel';
import { Button, Field, Screen, Txt } from '@/ui/parts';
import { MorningTimeRow, NightTimeRow } from '@/ui/time-rows';

export default function Welcome() {
  const { data, update, refreshReminders } = useApp();
  const [page, setPage] = useState<'vision' | 'time' | 'restore'>('vision');
  const [vision, setVision] = useState('');
  const [target, setTarget] = useState(data.settings.targetLabel);

  const start = async (withNotifications: boolean) => {
    const granted = withNotifications && (await requestNotificationAccess().catch(() => 'denied')) === 'granted';
    update((d) => {
      const now = new Date();
      const next = updateVision(d, vision, now);
      return {
        ...next,
        startedOn: logicalDate(now),
        settings: {
          ...next.settings,
          targetLabel: target.trim() || next.settings.targetLabel,
          // 許可しなかったときも、時刻の設定は残す。あとから設定画面で許可できる。
          nightOn: withNotifications,
          morningOn: withNotifications,
        },
      };
    });
    if (granted) refreshReminders();
  };

  if (page === 'restore') return <BackupPanel onClose={() => setPage('vision')} />;

  if (page === 'vision') {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <Txt variant="question" accessibilityRole="header">
          どんな1日を{'\n'}送っていたいですか？
        </Txt>
        <Txt tone="sub">
          目標ではなく、ある平日の様子を書きます。どこで、誰と、何をしているか。毎晩の問いで少しずつ詳しくしていくので、1行で十分です。
        </Txt>
        <Field label="思い描く時期" value={target} onChangeText={setTarget} placeholder="例：2027年12月" />
        <Field
          label="その頃の、ある平日"
          tall
          placeholder="例：朝7時。窓の大きい小さな事務所で、3人で今日やることを話している。"
          value={vision}
          onChangeText={setVision}
        />
        <Button label="次へ" disabled={!vision.trim()} onPress={() => setPage('time')} />
        <Button kind="quiet" label="あとで書く" onPress={() => setPage('time')} />
        <Button kind="quiet" label="バックアップから戻す" onPress={() => setPage('restore')} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Txt variant="question" accessibilityRole="header">
        夜に1つだけ{'\n'}問いが届きます
      </Txt>
      <Txt tone="sub">答えるのは5分ほど。最後に、明日の最初の15分を決めます。朝は、その言葉が届きます。</Txt>
      <View>
        <NightTimeRow />
        <MorningTimeRow />
      </View>
      <Txt variant="note" tone="sub">
        日曜は休む日です。ビジョンを読み返すだけで、月曜の朝まで何もありません。
      </Txt>
      <Button label="通知を許可して始める" onPress={() => void start(true)} />
      <Button kind="quiet" label="通知なしで始める" onPress={() => void start(false)} />
      <Button kind="quiet" label="前に戻る" onPress={() => setPage('vision')} />
    </Screen>
  );
}
