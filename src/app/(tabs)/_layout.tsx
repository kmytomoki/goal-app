import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { onReminderOpened } from '@/lib/device';
import { usePalette } from '@/ui/theme';

export default function TabLayout() {
  const p = usePalette();
  const { bottom } = useSafeAreaInsets();
  const active = p.dark ? p.lamp : p.text;
  const icon = (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ focused, size }: { focused: boolean; size: number }) {
      return <Ionicons name={name} size={size} color={focused ? active : p.sub} />;
    };

  useEffect(() => onReminderOpened((route) => router.navigate(route)), []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: active,
        tabBarInactiveTintColor: p.sub,
        tabBarStyle: { backgroundColor: p.card, borderTopColor: p.line, height: 58 + bottom },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 17 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: '今日', tabBarIcon: icon(p.dark ? 'moon-outline' : 'sunny-outline') }} />
      <Tabs.Screen name="log" options={{ title: '記録', tabBarIcon: icon('book-outline') }} />
      <Tabs.Screen name="settings" options={{ title: '設定', tabBarIcon: icon('settings-outline') }} />
    </Tabs>
  );
}
