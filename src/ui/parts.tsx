import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  type ViewStyle,
} from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';

import { tapFeedback } from '@/lib/device';

import { mincho, type Palette, radius, space, usePalette } from './theme';

type Tone = keyof Pick<Palette, 'text' | 'sub' | 'danger' | 'onButton' | 'lampLine'>;
type Variant = 'question' | 'vision' | 'title' | 'body' | 'note';

export function Txt({
  variant = 'body',
  tone = 'text',
  bold,
  center,
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone; bold?: boolean; center?: boolean }) {
  const p = usePalette();
  return (
    <Text
      {...rest}
      style={[
        styles[variant],
        { color: p[tone] },
        bold && { fontWeight: '600' },
        center && { textAlign: 'center' },
        style,
      ]}
    />
  );
}

/** 1画面分の土台。入力中はキーボードの分だけ自動で余白ができる。 */
export function Screen({
  children,
  edges = ['top', 'left', 'right'],
  center,
  header,
}: {
  children: ReactNode;
  edges?: readonly Edge[];
  center?: boolean;
  /** 中央寄せの画面で、上に固定しておく見出し */
  header?: ReactNode;
}) {
  const p = usePalette();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: p.bg }}>
      <StatusBar style={p.dark ? 'light' : 'dark'} />
      {header && <View style={styles.header}>{header}</View>}
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={[styles.screen, center && { flexGrow: 1, justifyContent: 'center' }]}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[styles.card, { backgroundColor: p.card }, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'main',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'main' | 'sub' | 'quiet' | 'danger';
  disabled?: boolean;
}) {
  const p = usePalette();
  const main = kind === 'main';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        main && { backgroundColor: p.button },
        kind === 'sub' && { borderWidth: 1, borderColor: p.line },
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Txt
        bold={main || kind === 'sub'}
        center
        tone={main ? 'onButton' : kind === 'danger' ? 'danger' : kind === 'quiet' ? 'sub' : 'text'}
      >
        {label}
      </Txt>
    </Pressable>
  );
}

export function Field({
  label,
  tall,
  style,
  ...rest
}: TextInputProps & { /** 読み上げ用の名前 */ label: string; tall?: boolean }) {
  const p = usePalette();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={p.sub}
      selectionColor={p.lampLine}
      keyboardAppearance={p.dark ? 'dark' : 'light'}
      multiline={tall}
      {...rest}
      style={[
        styles.field,
        { color: p.text, borderColor: p.line, backgroundColor: p.dark ? p.bg : p.card },
        tall && styles.fieldTall,
        style,
      ]}
    />
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        tapFeedback();
        onPress();
      }}
      style={[
        styles.chip,
        { borderColor: selected ? p.button : p.line, backgroundColor: selected ? p.button : 'transparent' },
      ]}
    >
      <Txt variant="note" bold tone={selected ? 'onButton' : 'text'}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const p = usePalette();
  return (
    <View style={styles.row}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: p.lampLine, false: p.line }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

/** 右上の「閉じる」だけを持つ、重ねて開く画面の見出し。 */
export function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.row}>
      <Txt variant="note" tone="sub" bold style={{ flex: 1 }}>
        {title}
      </Txt>
      <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12} style={styles.close}>
        <Txt tone="sub">閉じる</Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  question: { fontFamily: mincho, fontSize: 26, lineHeight: 42 },
  vision: { fontFamily: mincho, fontSize: 19, lineHeight: 34 },
  title: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 27 },
  note: { fontSize: 15, lineHeight: 23 },
  screen: {
    padding: space.lg,
    paddingBottom: space.xxl,
    gap: space.md,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  header: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { borderRadius: radius.card, padding: 20, gap: 12 },
  button: {
    minHeight: 52,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  field: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
  },
  fieldTall: { minHeight: 132, lineHeight: 27, textAlignVertical: 'top' },
  chip: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
  close: { minHeight: 44, justifyContent: 'center' },
});
