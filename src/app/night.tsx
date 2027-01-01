import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AiError, askFollowUp, draftVision, type NightContext, summarizeNight } from '@/lib/ai';
import { formatDate, isRestDay, nextActiveDay, WEEKDAY_LABELS, weekdayOf } from '@/lib/dates';
import { successFeedback } from '@/lib/device';
import {
  answersOfWeek,
  completeNight,
  completeRestNight,
  type NightDraft,
  openDraft,
  previousAnswer,
  setSummary,
} from '@/lib/journal';
import { presetFollowUp, questionFor, themeOf } from '@/lib/questions';
import { useApp } from '@/state/app-state';
import { Button, Card, Chip, Field, ModalHeader, Screen, Txt } from '@/ui/parts';
import { space, usePalette } from '@/ui/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Night() {
  // 開いている間に朝4時を過ぎても、始めた日の分として書き終えられるようにする。
  const [date] = useState(useApp().today);
  const [finished, setFinished] = useState(false);

  if (finished) return <GoodNight date={date} />;
  const finish = () => {
    successFeedback();
    setFinished(true);
  };
  return isRestDay(date) ? <RestNight date={date} onFinish={finish} /> : <QuestionNight date={date} onFinish={finish} />;
}

function QuestionNight({ date, onFinish }: { date: string; onFinish: () => void }) {
  const { data, update, apiKey } = useApp();
  const [draft, setDraft] = useState(() => openDraft(data, date));
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const askedFor = useRef(draft.followUpQuestion ? draft.answer : null);

  const theme = themeOf(date);
  const question = questionFor(date, data.startedOn ?? date, data.settings.targetLabel);
  const previous = previousAnswer(data, date, theme.id);

  const change = (part: Partial<NightDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    update((d) => ({ ...d, draft: next }));
  };

  const context: NightContext = {
    targetLabel: data.settings.targetLabel,
    vision: data.vision.text,
    question,
    answer: draft.answer,
    previous: previous && { date: formatDate(previous.date), answer: previous.answer },
  };

  const goToFollowUp = async () => {
    // 答えを変えずに戻ってきただけなら、同じ質問のままにする。
    if (draft.followUpQuestion && askedFor.current === draft.answer) return change({ stage: 'followUp' });
    askedFor.current = draft.answer;
    setNotice(null);
    let followUpQuestion = presetFollowUp(theme.id, draft.answer);
    if (apiKey) {
      setAsking(true);
      try {
        followUpQuestion = await askFollowUp(apiKey, context);
      } catch (e) {
        setNotice(`${e instanceof AiError ? e.message : ''}用意した問いで続けます。`);
      } finally {
        setAsking(false);
      }
    }
    change({ stage: 'followUp', followUpQuestion, followUpAnswer: '' });
  };

  const finish = (step: string) => {
    const done = { ...draft, step };
    update((d) => completeNight(d, done, new Date()));
    onFinish();
    if (apiKey && done.answer.trim()) {
      const followUp =
        done.followUpQuestion && done.followUpAnswer.trim()
          ? { question: done.followUpQuestion, answer: done.followUpAnswer }
          : null;
      // まとめは後から届けばよい。届かなくても本人の言葉は残っている。
      summarizeNight(apiKey, { ...context, followUp }).then(
        (summary) => update((d) => setSummary(d, date, summary)),
        () => {},
      );
    }
  };

  if (asking) return <Reading />;

  if (draft.stage === 'question') {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <ModalHeader title={`${formatDate(date)}　${theme.label}`} onClose={close} />
        <Txt variant="question" accessibilityRole="header">
          {question}
        </Txt>
        <Field
          label="今夜の答え"
          tall
          autoFocus={!draft.answer}
          placeholder="思い浮かんだまま、1行でも"
          value={draft.answer}
          onChangeText={(answer) => change({ answer })}
        />
        <Button label="次へ" disabled={!draft.answer.trim()} onPress={() => void goToFollowUp()} />
        <Button kind="quiet" label="今日は疲れた（15分だけ決める）" onPress={() => change({ stage: 'step' })} />
        {previous && (
          <View style={{ gap: space.xs, paddingTop: space.md }}>
            <Txt variant="note" tone="sub" bold>
              前回の「{theme.label}」（{formatDate(previous.date)}）
            </Txt>
            <Txt variant="note" tone="sub">
              {previous.answer}
            </Txt>
          </View>
        )}
      </Screen>
    );
  }

  if (draft.stage === 'followUp') {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <ModalHeader title="もう1つだけ" onClose={close} />
        <Txt variant="note" tone="sub">
          {draft.answer}
        </Txt>
        <Txt variant="question" accessibilityRole="header">
          {draft.followUpQuestion}
        </Txt>
        {notice && (
          <Txt variant="note" tone="sub">
            {notice}
          </Txt>
        )}
        <Field
          key="followUp"
          label="掘り下げの答え"
          tall
          autoFocus
          value={draft.followUpAnswer}
          onChangeText={(followUpAnswer) => change({ followUpAnswer })}
        />
        <Button label="次へ" disabled={!draft.followUpAnswer.trim()} onPress={() => change({ stage: 'step' })} />
        <Button kind="quiet" label="とばす" onPress={() => change({ stage: 'step', followUpAnswer: '' })} />
        <Button kind="quiet" label="前に戻る" onPress={() => change({ stage: 'question' })} />
      </Screen>
    );
  }

  const next = nextActiveDay(date);
  const dayName = weekdayOf(date) === 6 ? '月曜' : '明日';
  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <ModalHeader title={formatDate(next)} onClose={close} />
      <Txt variant="question" accessibilityRole="header">
        {dayName}、最初の15分で何をする？
      </Txt>
      <Txt tone="sub">迷わず始められるくらい、小さくします。</Txt>
      <Field
        key="step"
        label={`${dayName}の最初の15分`}
        autoFocus
        placeholder="例：見積もりの1行目を書く"
        value={draft.step}
        onChangeText={(step) => change({ step })}
        returnKeyType="done"
        onSubmitEditing={() => draft.step.trim() && finish(draft.step)}
      />
      <Button label="決めて終える" disabled={!draft.step.trim()} onPress={() => finish(draft.step)} />
      <Button kind="quiet" label="決めずに終える" onPress={() => finish('')} />
      <Button
        kind="quiet"
        label="前に戻る"
        onPress={() => change({ stage: draft.followUpQuestion ? 'followUp' : 'question' })}
      />
    </Screen>
  );
}

function Reading() {
  return (
    <Screen center>
      <ActivityIndicator color={usePalette().text} />
      <Txt center tone="sub">
        答えを読んでいます
      </Txt>
    </Screen>
  );
}

function RestNight({ date, onFinish }: { date: string; onFinish: () => void }) {
  const { data, update, apiKey } = useApp();
  const [text, setText] = useState(data.vision.text);
  const [editing, setEditing] = useState(!data.vision.text);
  const [drafting, setDrafting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const week = answersOfWeek(data, date);

  const finish = (vision: string) => {
    update((d) => completeRestNight(d, date, vision, new Date()));
    onFinish();
  };

  const proposeDraft = async () => {
    if (!apiKey) return;
    setDrafting(true);
    setNotice(null);
    try {
      setText(await draftVision(apiKey, { targetLabel: data.settings.targetLabel, vision: text, answers: week }));
      setNotice('AIの案です。終えるまで、元のビジョンは変わりません。');
    } catch (e) {
      setNotice(e instanceof AiError ? e.message : '案を作れませんでした。');
    } finally {
      setDrafting(false);
    }
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <ModalHeader title={`${formatDate(date)}　休む日`} onClose={close} />
      <Txt variant="note" tone="sub">
        {data.settings.targetLabel}のわたし
      </Txt>
      {!editing ? (
        <>
          <Txt variant="question" style={{ fontSize: 22, lineHeight: 40 }}>
            {data.vision.text}
          </Txt>
          <Button label="このままでいい" onPress={() => finish(data.vision.text)} />
          <Button kind="sub" label="直したい所がある" onPress={() => setEditing(true)} />
        </>
      ) : (
        <>
          <Field
            label="ビジョン"
            tall
            style={{ minHeight: 220 }}
            placeholder="ある平日の、朝から夜まで。どこで、誰と、何をしているか"
            value={text}
            onChangeText={setText}
          />
          {notice && (
            <Txt variant="note" tone="sub">
              {notice}
            </Txt>
          )}
          <Button label="直して終える" disabled={!text.trim() || drafting} onPress={() => finish(text)} />
          {week.length > 0 && (
            <Card>
              <Txt variant="note" bold>
                今週の答えから書き足す
              </Txt>
              <View style={{ gap: space.sm, alignItems: 'flex-start' }}>
                {week.map((n) => (
                  <Chip
                    key={n.date}
                    label={n.phrase}
                    onPress={() => setText((t) => (t.trim() ? `${t.trimEnd()}\n${n.phrase}` : n.phrase))}
                  />
                ))}
              </View>
              {apiKey && (
                <Button
                  kind="sub"
                  disabled={drafting}
                  label={drafting ? '案を作っています' : 'AIに混ぜた案を作ってもらう'}
                  onPress={() => void proposeDraft()}
                />
              )}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

function GoodNight({ date }: { date: string }) {
  const { data } = useApp();
  const entry = data.nights[date];
  const next = nextActiveDay(date);
  const step = data.steps[next];
  return (
    <Screen center edges={['top', 'left', 'right', 'bottom']}>
      {!!(entry?.summary || entry?.phrase) && <Txt variant="question">{entry.summary || entry.phrase}</Txt>}
      {step && (
        <View style={{ gap: space.xs, paddingVertical: space.md }}>
          <Txt variant="note" tone="sub" bold>
            {WEEKDAY_LABELS[weekdayOf(next)]}曜の最初の15分
          </Txt>
          <Txt variant="title">{step.text}</Txt>
        </View>
      )}
      <Txt tone="sub">今日はここまで。おやすみなさい。</Txt>
      <Button label="閉じる" onPress={close} />
    </Screen>
  );
}
