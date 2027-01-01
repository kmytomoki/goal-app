import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDate, formatTime, isRestDay, nextActiveDay, WEEKDAY_LABELS } from '@/lib/dates';
import { successFeedback } from '@/lib/device';
import { type DayMark, morningNoteFor, setStep, setStepDone, twoWeeks } from '@/lib/journal';
import { questionFor, themeOf } from '@/lib/questions';
import { useApp } from '@/state/app-state';
import { Button, Card, Field, Screen, Txt } from '@/ui/parts';
import { space, usePalette } from '@/ui/theme';

export default function Today() {
  const { today, saveFailed } = useApp();
  const night = usePalette().dark;
  // 昼は「最初の15分」、夜は「今夜の問い」を先に見せる。
  const cards = night ? [TonightCard, StepCard] : [StepCard, TonightCard];

  return (
    <Screen>
      <Txt variant="note" tone="sub" bold>
        {formatDate(today)}
      </Txt>
      {saveFailed && (
        <Txt variant="note" tone="danger">
          記録を保存できませんでした。iPhoneの空き容量を確かめてください。
        </Txt>
      )}
      <VisionLines />
      {cards.map((CardView) => (
        <Fragment key={CardView.name}>
          <CardView />
        </Fragment>
      ))}
      <Windows />
    </Screen>
  );
}

function VisionLines() {
  const { data } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="ビジョンを読む、直す"
      onPress={() => router.push('/vision')}
      style={{ paddingVertical: space.sm, gap: space.xs }}
    >
      <Txt variant="note" tone="sub">
        {data.settings.targetLabel}のわたし
      </Txt>
      {data.vision.text ? (
        <Txt variant="vision" numberOfLines={3}>
          {data.vision.text}
        </Txt>
      ) : (
        <Txt variant="vision" tone="sub">
          まだ書いていません。1行から書けます。
        </Txt>
      )}
    </Pressable>
  );
}

function StepCard() {
  const { data, update, today, now } = useApp();
  const night = usePalette().dark;
  const [text, setText] = useState('');
  const step = data.steps[today];
  const phrase = morningNoteFor(data, today)?.phrase;
  const running = data.timer?.date === today && data.timer.endsAt > now.getTime();

  if (isRestDay(today)) {
    return (
      <Card>
        <Txt variant="title">今日は休む日</Txt>
        <Txt tone="sub">最初の15分もお休みです。月曜からまた始めましょう。</Txt>
      </Card>
    );
  }

  if (!step) {
    // 夜になってから、終わりかけの日の予定を決めさせない。
    if (night) return null;
    return (
      <Card>
        <Txt variant="title">今日の最初の15分</Txt>
        <Field
          label="今日の最初の15分でやること"
          placeholder="例：見積もりの1行目を書く"
          value={text}
          onChangeText={setText}
          returnKeyType="done"
          onSubmitEditing={() => update((d) => setStep(d, today, text))}
        />
        <Button label="これに決める" disabled={!text.trim()} onPress={() => update((d) => setStep(d, today, text))} />
      </Card>
    );
  }

  if (step.doneAt) {
    return (
      <Card>
        <Txt variant="note" tone="lampLine" bold>
          最初の15分、できました
        </Txt>
        <Txt variant="title">{step.text}</Txt>
        <Button kind="quiet" label="まだだった（元に戻す）" onPress={() => update((d) => setStepDone(d, today, false, new Date()))} />
      </Card>
    );
  }

  return (
    <Card>
      <Txt variant="note" tone="sub" bold>
        今日の最初の15分
      </Txt>
      <Txt variant="title">{step.text}</Txt>
      {!!phrase && (
        <Txt variant="note" tone="sub">
          前の晩のことば：{phrase}
        </Txt>
      )}
      <Button label={running ? 'タイマーに戻る' : '15分はじめる'} onPress={() => router.push('/timer')} />
      <View style={styles.pair}>
        <View style={{ flex: 1 }}>
          <Button
            kind="sub"
            label="もうできた"
            onPress={() => {
              successFeedback();
              update((d) => setStepDone(d, today, true, new Date()));
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            kind="sub"
            label="変える"
            onPress={() => {
              setText(step.text);
              update((d) => ({ ...setStep(d, today, ''), timer: null }));
            }}
          />
        </View>
      </View>
    </Card>
  );
}

function TonightCard() {
  const { data, today } = useApp();
  const entry = data.nights[today];
  const rest = isRestDay(today);
  const { nightOn, nightTime, targetLabel } = data.settings;

  if (entry) {
    const next = nextActiveDay(today);
    return (
      <Card>
        <Txt variant="note" tone="sub" bold>
          今夜は終わりました
        </Txt>
        {!!entry.phrase && <Txt variant="vision">{entry.phrase}</Txt>}
        {data.steps[next] && (
          <Txt tone="sub">
            {WEEKDAY_LABELS[new Date(`${next}T12:00:00`).getDay()]}曜の最初の15分：{data.steps[next].text}
          </Txt>
        )}
        <Button kind="quiet" label="書き直す" onPress={() => router.push('/night')} />
      </Card>
    );
  }

  const writing = data.draft?.date === today && !!data.draft.answer;
  return (
    <Card>
      <Txt variant="note" tone="sub" bold>
        {rest ? '今夜は読み返すだけ' : `今夜の問い：${themeOf(today).label}`}
      </Txt>
      <Txt variant="vision">{questionFor(today, data.startedOn ?? today, targetLabel)}</Txt>
      <Button label={writing ? '続きを書く' : rest ? '読み返す' : '答える'} onPress={() => router.push('/night')} />
      {nightOn && (
        <Txt variant="note" tone="sub" center>
          {formatTime(nightTime)}にお知らせします。先に答えても大丈夫です。
        </Txt>
      )}
    </Card>
  );
}

const MARK_LABELS: Record<DayMark, string> = {
  done: 'できた',
  open: '灯りなし',
  rest: '休み',
  before: '使い始める前',
  today: '今日',
  future: 'これから',
};

/** 「最初の15分」ができた日に灯る窓。先週と今週。 */
function Windows() {
  const { data, today } = useApp();
  const p = usePalette();
  const days = twoWeeks(data, today);
  const lit = days.filter((d) => d.mark === 'done').length;

  return (
    <View style={{ gap: space.sm, paddingTop: space.md }}>
      <Txt variant="note" bold>
        {lit > 0 ? `この2週間で、${lit}日灯りました` : '最初の15分ができた日に、窓が灯ります'}
      </Txt>
      <View style={styles.grid}>
        {days.map(({ date, mark }, i) => (
          <View key={date} style={styles.cell}>
            {i < 7 && (
              <Txt variant="note" tone="sub" importantForAccessibility="no" accessibilityElementsHidden>
                {WEEKDAY_LABELS[(i + 1) % 7]}
              </Txt>
            )}
            <View
              accessible
              accessibilityLabel={`${formatDate(date)} ${MARK_LABELS[mark]}`}
              style={[
                styles.window,
                { borderColor: p.line },
                mark === 'done' && { backgroundColor: p.lamp, borderColor: p.lampLine },
                mark === 'today' && { borderColor: p.text, borderWidth: 2 },
                mark === 'rest' && { borderStyle: 'dashed' },
                (mark === 'before' || mark === 'future') && { opacity: 0.45 },
              ]}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  window: { width: 30, height: 36, borderRadius: 6, borderWidth: 1 },
});
