// 色と文字。昼は朝の空の淡い青、18時からは紺に変わる（寝る前にまぶしくないように）。
// 「灯り」の黄色は、できた日の窓と、夜の主なボタンにだけ使う。
import { Platform } from 'react-native';

import { useClockHour } from '@/state/app-state';

const LAMP = '#F4C15D';
const NAVY = '#16203A';

export interface Palette {
  dark: boolean;
  bg: string;
  card: string;
  line: string;
  text: string;
  sub: string;
  button: string;
  onButton: string;
  lamp: string;
  lampLine: string;
  danger: string;
}

export const dayPalette: Palette = {
  dark: false,
  bg: '#E9EEF4',
  card: '#FFFFFF',
  line: '#CBD5E1',
  text: NAVY,
  sub: '#51607A',
  button: NAVY,
  onButton: '#FFFFFF',
  lamp: LAMP,
  lampLine: '#A87716',
  danger: '#B3261E',
};

export const nightPalette: Palette = {
  dark: true,
  bg: '#10182E',
  card: '#1B2542',
  line: '#35415F',
  text: '#EDF0F7',
  sub: '#A9B4CB',
  button: LAMP,
  onButton: NAVY,
  lamp: LAMP,
  lampLine: LAMP,
  danger: '#FFB4AB',
};

const NIGHT_FROM = 18;
const NIGHT_UNTIL = 4;

export const isNightHour = (hour: number) => hour >= NIGHT_FROM || hour < NIGHT_UNTIL;

export const usePalette = () => (isNightHour(useClockHour()) ? nightPalette : dayPalette);

/** 問いとビジョンだけに使う明朝体。iPhoneに入っている書体なので読み込みは要らない。 */
export const mincho = Platform.select({
  ios: 'Hiragino Mincho ProN',
  android: 'serif',
  default: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif',
});

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { card: 20, control: 14 } as const;
