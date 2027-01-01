import { Stack } from 'expo-router';
import { View } from 'react-native';

import { AppStateProvider, useApp } from '@/state/app-state';
import { Button, Screen, Txt } from '@/ui/parts';
import { usePalette } from '@/ui/theme';

export default function RootLayout() {
  return (
    <AppStateProvider renderLoading={() => <Blank />} renderBroken={(startOver) => <Broken startOver={startOver} />}>
      <Routes />
    </AppStateProvider>
  );
}

function Routes() {
  const started = useApp().data.startedOn !== null;
  const p = usePalette();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
      <Stack.Protected guard={!started}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={started}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="night" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="timer" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="vision" options={{ presentation: 'modal' }} />
        <Stack.Screen name="backup" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

function Blank() {
  return <View style={{ flex: 1, backgroundColor: usePalette().bg }} />;
}

function Broken({ startOver }: { startOver: () => void }) {
  return (
    <Screen center>
      <Txt variant="title">保存した記録を読めませんでした</Txt>
      <Txt>
        アプリを閉じて開き直すと直ることがあります。直らないときは新しく始めてください。バックアップがあれば、始めたあとに戻せます。
      </Txt>
      <Txt variant="note" tone="sub">
        読めなかった記録は消さずに、このiPhoneの中に残します。
      </Txt>
      <Button label="新しく始める" onPress={startOver} />
    </Screen>
  );
}
