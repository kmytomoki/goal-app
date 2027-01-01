import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDate, logicalDate } from '@/lib/dates';
import { updateVision } from '@/lib/journal';
import { useApp } from '@/state/app-state';
import { Button, Field, ModalHeader, Screen, Txt } from '@/ui/parts';
import { space } from '@/ui/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function VisionPage() {
  const { data, update } = useApp();
  const { vision, settings } = data;
  const [editing, setEditing] = useState(!vision.text);
  const [text, setText] = useState(vision.text);

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ModalHeader title={`${settings.targetLabel}のわたし`} onClose={close} />
      {editing ? (
        <>
          <Field
            label="ビジョン"
            tall
            autoFocus
            style={{ minHeight: 220 }}
            placeholder="ある平日の、朝から夜まで。どこで、誰と、何をしているか"
            value={text}
            onChangeText={setText}
          />
          <Button
            label="残す"
            disabled={!text.trim()}
            onPress={() => {
              update((d) => updateVision(d, text, new Date()));
              setEditing(false);
            }}
          />
          <Button
            kind="quiet"
            label="やめる"
            onPress={() => {
              setText(vision.text);
              if (vision.text) setEditing(false);
              else close();
            }}
          />
        </>
      ) : (
        <>
          <Txt variant="question" style={{ fontSize: 22, lineHeight: 40 }}>
            {vision.text}
          </Txt>
          <Button kind="sub" label="書き直す" onPress={() => setEditing(true)} />
        </>
      )}

      {vision.history.length > 0 && !editing && (
        <View style={{ gap: space.md, paddingTop: space.lg }}>
          <Txt variant="note" bold>
            これまでのビジョン
          </Txt>
          {[...vision.history].reverse().map((h) => (
            <View key={h.replacedAt} style={{ gap: space.xs }}>
              <Txt variant="note" tone="sub">
                {formatDate(logicalDate(new Date(h.replacedAt)))}まで
              </Txt>
              <Txt variant="note">{h.text}</Txt>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
