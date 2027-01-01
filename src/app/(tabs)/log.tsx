import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { formatDate, nextActiveDay } from '@/lib/dates';
import { deleteNight, listNights, type NightEntry } from '@/lib/journal';
import { type ThemeId, themeById, THEMES } from '@/lib/questions';
import { useApp } from '@/state/app-state';
import { Button, Card, Chip, Screen, Txt } from '@/ui/parts';
import { space } from '@/ui/theme';

/** テーマで絞ると、同じ問いへの答えが週ごとにどう変わったかを見比べられる。 */
export default function Log() {
  const { data } = useApp();
  const [theme, setTheme] = useState<ThemeId | null>(null);
  const [openDate, setOpenDate] = useState<string | null>(null);

  const all = listNights(data).filter((n) => n.theme !== 'rest');
  const shown = theme ? all.filter((n) => n.theme === theme) : all;

  return (
    <Screen>
      <Txt variant="title" accessibilityRole="header">
        記録
      </Txt>
      {all.length === 0 ? (
        <Txt tone="sub">今夜の問いに答えると、ここに残ります。</Txt>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Chip label="すべて" selected={theme === null} onPress={() => setTheme(null)} />
            {THEMES.filter((t) => t.id !== 'rest').map((t) => (
              <Chip key={t.id} label={t.label} selected={theme === t.id} onPress={() => setTheme(t.id)} />
            ))}
          </View>
          {shown.length === 0 && <Txt tone="sub">このテーマの記録はまだありません。</Txt>}
          {shown.map((n) => (
            <Entry
              key={n.date}
              entry={n}
              open={openDate === n.date}
              onToggle={() => setOpenDate((d) => (d === n.date ? null : n.date))}
            />
          ))}
        </>
      )}
    </Screen>
  );
}

function Entry({ entry, open, onToggle }: { entry: NightEntry; open: boolean; onToggle: () => void }) {
  const { data, update } = useApp();
  const step = data.steps[nextActiveDay(entry.date)];

  const remove = () => update((d) => deleteNight(d, entry.date));
  const confirmRemove = () => {
    // Web の Alert は何も出さないので、確認用の画面では標準の確認を使う。
    if (Platform.OS === 'web') {
      if (window.confirm('この日の記録を消しますか？')) remove();
      return;
    }
    Alert.alert('この日の記録を消しますか？', '元には戻せません。', [
      { text: 'やめる', style: 'cancel' },
      { text: '消す', style: 'destructive', onPress: remove },
    ]);
  };

  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ gap: space.xs }}>
        <Txt variant="note" tone="sub" bold>
          {formatDate(entry.date)}　{themeById(entry.theme).label}
        </Txt>
        <Txt numberOfLines={open ? undefined : 2}>{entry.answer || '問いは休んで、最初の15分だけ決めた日'}</Txt>
      </Pressable>
      {open && (
        <View style={{ gap: space.md }}>
          <Labeled label="問い" text={entry.question} />
          {entry.followUp && <Labeled label={entry.followUp.question} text={entry.followUp.answer} />}
          {entry.summary && <Labeled label="AIのまとめ" text={entry.summary} />}
          {step && <Labeled label="次の日の最初の15分" text={`${step.text}${step.doneAt ? '（できた）' : ''}`} />}
          <Button kind="danger" label="この日の記録を消す" onPress={confirmRemove} />
        </View>
      )}
    </Card>
  );
}

function Labeled({ label, text }: { label: string; text: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Txt variant="note" tone="sub">
        {label}
      </Txt>
      <Txt variant="note">{text}</Txt>
    </View>
  );
}
