import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { type ClockTime, formatTime, shiftTime } from '@/lib/dates';
import { tapFeedback } from '@/lib/device';
import type { Settings } from '@/lib/journal';
import { useApp } from '@/state/app-state';

import { Txt } from './parts';
import { space, usePalette } from './theme';

const STEP = 15;
const same = (a: ClockTime, b: ClockTime) => a.hour === b.hour && a.minute === b.minute;

/** 15分ずつ動かす。1日の切り替わり（朝4時）をまたがないよう、選べる範囲を決めておく。 */
function TimeRow({ label, field, min, max }: {
  label: string;
  field: 'nightTime' | 'morningTime';
  min: ClockTime;
  max: ClockTime;
}) {
  const { data, update } = useApp();
  const value = data.settings[field];
  const move = (minutes: number) => {
    tapFeedback();
    update((d) => ({
      ...d,
      settings: { ...d.settings, [field]: shiftTime(d.settings[field], minutes) } satisfies Settings,
    }));
  };

  return (
    <View style={styles.row}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Arrow name="remove" label={`${label}を15分早く`} disabled={same(value, min)} onPress={() => move(-STEP)} />
      <Txt variant="title" center style={styles.value}>
        {formatTime(value)}
      </Txt>
      <Arrow name="add" label={`${label}を15分遅く`} disabled={same(value, max)} onPress={() => move(STEP)} />
    </View>
  );
}

function Arrow({ name, label, disabled, onPress }: {
  name: 'add' | 'remove';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.arrow, { borderColor: p.line, opacity: disabled ? 0.35 : 1 }]}
    >
      <Ionicons name={name} size={22} color={p.text} />
    </Pressable>
  );
}

export const NightTimeRow = () => (
  <TimeRow label="夜の問い" field="nightTime" min={{ hour: 18, minute: 0 }} max={{ hour: 1, minute: 0 }} />
);

export const MorningTimeRow = () => (
  <TimeRow label="朝のひとこと" field="morningTime" min={{ hour: 4, minute: 0 }} max={{ hour: 12, minute: 0 }} />
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64 },
  value: { width: 76, fontVariant: ['tabular-nums'] },
  arrow: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
