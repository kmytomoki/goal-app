import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { AiError, askFollowUp } from '@/lib/ai';
import { getNotificationAccess, type NotificationAccess, requestNotificationAccess, sendTestReminder } from '@/lib/device';
import type { Settings } from '@/lib/journal';
import { useApp } from '@/state/app-state';
import { Button, Card, Field, Screen, SwitchRow, Txt } from '@/ui/parts';
import { MorningTimeRow, NightTimeRow } from '@/ui/time-rows';

export default function SettingsPage() {
  const { data, update } = useApp();
  const { settings } = data;
  const [target, setTarget] = useState(settings.targetLabel);
  const set = (part: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...part } }));

  return (
    <Screen>
      <Txt variant="title" accessibilityRole="header">
        設定
      </Txt>

      <Card>
        <Txt bold>お知らせ</Txt>
        <AccessNotice />
        <SwitchRow label="夜の問いを知らせる" value={settings.nightOn} onChange={(nightOn) => set({ nightOn })} />
        {settings.nightOn && <NightTimeRow />}
        <SwitchRow label="朝のひとことを知らせる" value={settings.morningOn} onChange={(morningOn) => set({ morningOn })} />
        {settings.morningOn && <MorningTimeRow />}
        <Txt variant="note" tone="sub">
          朝は、前の晩に何か書いた日だけ届きます。日曜の朝は届きません。
        </Txt>
      </Card>

      <Card>
        <Txt bold>思い描く時期</Txt>
        <Field
          label="思い描く時期"
          value={target}
          onChangeText={setTarget}
          onEndEditing={() => (target.trim() ? set({ targetLabel: target.trim() }) : setTarget(settings.targetLabel))}
          returnKeyType="done"
        />
        <Txt variant="note" tone="sub">
          毎晩の問いに、この時期が入ります。
        </Txt>
      </Card>

      <AiCard />

      <Card>
        <Txt bold>バックアップ</Txt>
        <Txt variant="note" tone="sub">
          記録はこのiPhoneの中だけにあります。Expo Goを消すと記録も消えるので、ときどき書き出してください。
        </Txt>
        <Button kind="sub" label="書き出す、戻す、すべて消す" onPress={() => router.push('/backup')} />
      </Card>
    </Screen>
  );
}

function AccessNotice() {
  const { refreshReminders, now } = useApp();
  const [access, setAccess] = useState<NotificationAccess | null>(null);
  const [test, setTest] = useState<string | null>(null);

  // iPhoneの設定から戻ってきたときにも確かめ直す（now はアプリに戻ると進む）。
  useEffect(() => {
    let live = true;
    void getNotificationAccess().then((a) => live && setAccess(a));
    return () => {
      live = false;
    };
  }, [now]);

  if (access === 'unsupported') {
    return <Txt variant="note" tone="sub">ブラウザでは通知は届きません。</Txt>;
  }
  if (access === 'unasked') {
    return (
      <Button
        label="通知を許可する"
        onPress={() =>
          void requestNotificationAccess().then((a) => {
            setAccess(a);
            refreshReminders();
          })
        }
      />
    );
  }
  if (access === 'denied') {
    return (
      <>
        <Txt variant="note" tone="danger">
          iPhoneの設定で通知が切られているため、お知らせは届きません。
        </Txt>
        <Button kind="sub" label="iPhoneの設定を開く" onPress={() => void Linking.openSettings()} />
      </>
    );
  }
  if (access !== 'granted') return null;
  return (
    <>
      <Button
        kind="sub"
        label="試しに10秒後に届ける"
        onPress={() =>
          void sendTestReminder().then(
            () => setTest('予約しました。ホーム画面に戻って待ってください。'),
            () => setTest('予約できませんでした。'),
          )
        }
      />
      {test && <Txt variant="note">{test}</Txt>}
    </>
  );
}

const TEST_CONTEXT = {
  targetLabel: '1年後',
  vision: '',
  question: '朝どこにいて、最初に誰と何を話している？',
  answer: '小さな事務所で、仲間と今日の予定を話している。',
  previous: null,
};

function AiCard() {
  const { apiKey, setApiKey } = useApp();
  const [input, setInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // 使えると確かめてから保存する。
  const check = async () => {
    const key = input.trim();
    setChecking(true);
    setMessage(null);
    try {
      await askFollowUp(key, TEST_CONTEXT);
      await setApiKey(key);
      setInput('');
    } catch (e) {
      setMessage(e instanceof AiError ? e.message : 'APIキーを保存できませんでした。');
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card>
      <Txt bold>AIの掘り下げ（なくても使えます）</Txt>
      {apiKey ? (
        <>
          <Txt variant="note" tone="sub">
            オンです。答えに合わせた質問、夜のまとめ、日曜のビジョン案をGeminiが書きます。
          </Txt>
          <Button kind="sub" label="オフにして、APIキーを消す" onPress={() => void setApiKey(null)} />
        </>
      ) : Platform.OS === 'web' ? (
        <Txt variant="note" tone="sub">ブラウザではAPIキーを安全に保存できないため、使えません。</Txt>
      ) : (
        <>
          <Txt variant="note" tone="sub">
            オフです。用意した問いで動いています。ご自分のGemini APIキーを入れると、答えに合わせて質問が変わります。
          </Txt>
          <Field
            label="Gemini APIキー"
            placeholder="Gemini APIキー"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            value={input}
            onChangeText={setInput}
          />
          <Button
            kind="sub"
            disabled={!input.trim() || checking}
            label={checking ? '確かめています' : '確かめてオンにする'}
            onPress={() => void check()}
          />
        </>
      )}
      {message && (
        <Txt variant="note" tone="danger">
          {message}
        </Txt>
      )}
      <Txt variant="note" tone="sub">
        オンの間は、ビジョンと答えがGoogleに送られます。無料枠では、送った内容がGoogleの製品改善に使われることがあります。社外に出せないことは書かないでください。
      </Txt>
    </Card>
  );
}
