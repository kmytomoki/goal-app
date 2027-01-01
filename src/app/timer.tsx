import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { successFeedback } from '@/lib/device';
import { setStepDone } from '@/lib/journal';
import { useApp } from '@/state/app-state';
import { Button, ModalHeader, Screen, Txt } from '@/ui/parts';
import { space } from '@/ui/theme';

const LENGTH_MS = 15 * 60_000;

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** 残り時間は終わる時刻から計算するので、アプリを閉じている間も正しく進む。 */
export default function Timer() {
  const { data, update, today } = useApp();
  const step = data.steps[today];
  const timer = data.timer?.date === today ? data.timer : null;
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (step && !step.doneAt && !timer) {
      update((d) => ({ ...d, timer: { date: today, endsAt: Date.now() + LENGTH_MS } }));
    }
    // 開いたときに一度だけ始める
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const left = timer ? Math.max(0, timer.endsAt - clock) : LENGTH_MS;
  const seconds = Math.min(LENGTH_MS / 1000, Math.ceil(left / 1000));
  const over = !!timer && left === 0;

  useEffect(() => {
    if (over) successFeedback();
  }, [over]);

  if (!step) {
    return (
      <Screen center>
        <Txt center>今日の最初の15分は、まだ決まっていません。</Txt>
        <Button label="戻る" onPress={close} />
      </Screen>
    );
  }

  return (
    <Screen
      center
      edges={['top', 'left', 'right', 'bottom']}
      header={<ModalHeader title="最初の15分" onClose={close} />}
    >
      <View style={{ gap: space.md, paddingVertical: space.xl }}>
        <Txt variant="title" center>
          {step.text}
        </Txt>
        <Txt
          center
          accessibilityRole="timer"
          accessibilityLabel={`残り${Math.floor(seconds / 60)}分${seconds % 60}秒`}
          style={{ fontSize: 76, lineHeight: 92, fontWeight: '200', fontVariant: ['tabular-nums'] }}
        >
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </Txt>
        <Txt center tone="sub">
          {over ? '15分たちました。続けても、ここで終えても大丈夫です。' : '画面を閉じても、時間は進みます。'}
        </Txt>
      </View>
      <Button
        label="できた"
        onPress={() => {
          successFeedback();
          update((d) => setStepDone(d, today, true, new Date()));
          close();
        }}
      />
      <Button
        kind="quiet"
        label="今はやめておく"
        onPress={() => {
          update((d) => ({ ...d, timer: null }));
          close();
        }}
      />
    </Screen>
  );
}
