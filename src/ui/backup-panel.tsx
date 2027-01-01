import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Share } from 'react-native';

import { createInitialData, parseData, serialize } from '@/lib/journal';
import { useApp } from '@/state/app-state';

import { Button, Card, Field, ModalHeader, Screen, Txt } from './parts';

/** 書き出す・戻す・すべて消す。初回の画面では「戻す」だけを出す。 */
export function BackupPanel({ onClose }: { onClose: () => void }) {
  const { data, update, setApiKey } = useApp();
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'restore' | 'erase' | null>(null);
  const started = data.startedOn !== null;
  const incoming = input.trim() ? parseData(input.trim()) : null;

  const restore = () => {
    if (!incoming) return;
    onClose();
    update(() => ({ ...incoming, draft: null, timer: null }));
  };

  return (
    <Screen edges={started ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']}>
      <ModalHeader title="バックアップ" onClose={onClose} />

      {started && (
        <Card>
          <Txt bold>書き出す</Txt>
          <Txt variant="note" tone="sub">
            ビジョンと記録を1つの文字列にします。「メモ」などに貼って残してください。APIキーは含みません。
          </Txt>
          <Button label="共有して残す" onPress={() => void Share.share({ message: serialize(data) }).catch(() => {})} />
          <Button
            kind="sub"
            label="コピーする"
            onPress={() =>
              void Clipboard.setStringAsync(serialize(data)).then(
                () => setMessage('コピーしました。'),
                () => setMessage('コピーできませんでした。'),
              )
            }
          />
          {message && <Txt variant="note">{message}</Txt>}
        </Card>
      )}

      <Card>
        <Txt bold>戻す</Txt>
        <Field
          label="書き出した文字列"
          tall
          placeholder="書き出した文字列を貼り付け"
          autoCapitalize="none"
          autoCorrect={false}
          value={input}
          onChangeText={(text) => {
            setInput(text);
            setConfirming(null);
          }}
        />
        {!!input.trim() && !incoming && (
          <Txt variant="note" tone="danger">
            読めない文字列です。最初の「{'{'}」から最後の「{'}'}」まで、全部貼り付けてください。
          </Txt>
        )}
        {incoming && (
          <Txt variant="note">
            {Object.keys(incoming.nights).length}日分の記録が入っています。
            {started && `今の${Object.keys(data.nights).length}日分は、この内容に置き換わります。`}
          </Txt>
        )}
        {confirming === 'restore' ? (
          <Button label="置き換えて戻す" onPress={restore} />
        ) : (
          <Button
            kind="sub"
            label="この内容に戻す"
            disabled={!incoming}
            onPress={() => (started ? setConfirming('restore') : restore())}
          />
        )}
      </Card>

      {started && (
        <Card>
          <Txt bold>すべて消す</Txt>
          <Txt variant="note" tone="sub">
            ビジョン、記録、設定、APIキーを消して、最初の画面に戻ります。元には戻せません。
          </Txt>
          {confirming === 'erase' ? (
            <>
              <Button
                kind="danger"
                label="本当にすべて消す"
                onPress={() => {
                  onClose();
                  void setApiKey(null);
                  update(() => createInitialData(new Date()));
                }}
              />
              <Button kind="quiet" label="やめる" onPress={() => setConfirming(null)} />
            </>
          ) : (
            <Button kind="danger" label="すべて消す" onPress={() => setConfirming('erase')} />
          )}
        </Card>
      )}
    </Screen>
  );
}
