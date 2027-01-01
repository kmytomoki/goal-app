// 曜日ごとの問いと、掘り下げの問い。AIを使わないときは、ここにある文だけで動く。
import { daysBetween, weekdayOf } from './dates.ts';

export type ThemeId = 'rest' | 'scene' | 'people' | 'work' | 'self' | 'proof' | 'obstacle';

export interface Theme {
  id: ThemeId;
  label: string;
  /** 週ごとに順番に使う。{target} は「2027年12月」のような時期に置き換わる。 */
  questions: string[];
  /** 上から順に見て、答えにまだ出ていないことを1つだけ聞く。 */
  followUps: { ask: string; alreadyCovered?: RegExp }[];
}

const PERSON = /さん|くん|君|ちゃん|先生|仲間|友|家族|父|母|両親|妻|夫|彼|社員|メンバー|お客|顧客|チーム|一人で|ひとりで/;
const NUMBER = /[0-9０-９]|[一二三四五六七八九十百千万]+(円|人|社|件|回|分|時間|万)/;
const SPEECH = /「.+」/;

/** 「もし〇〇が起きたら、△△する」の形。 */
export const IF_THEN =
  /(もし|たら|なら|とき|時).*(する|やる|行く|書く|話す|聞く|頼む|休む|出す|戻る|始める|決める|連絡|座る)/s;

/** 添字は曜日（0 = 日曜）。 */
export const THEMES: readonly Theme[] = [
  {
    id: 'rest',
    label: '休み',
    questions: ['今のビジョンを読み返して、直したい所はありますか？'],
    followUps: [],
  },
  {
    id: 'scene',
    label: '場面',
    questions: [
      '{target}のある平日。朝どこにいて、最初に誰と何を話している？',
      '{target}のある平日の午後3時。何が見えて、何が聞こえる？',
      '{target}のある平日の夜。仕事を終えて、最初に何をする？',
      '{target}の仕事場に入ると、最初に目に入るものは何？',
    ],
    followUps: [
      { ask: 'そこに誰がいますか？', alreadyCovered: PERSON },
      { ask: 'その人と、どんな言葉を交わしていますか？', alreadyCovered: SPEECH },
      { ask: 'そのとき、体のどこでどんな気持ちを感じていますか？' },
    ],
  },
  {
    id: 'people',
    label: '人',
    questions: [
      '{target}、誰があなたに感謝している？何と言っている？',
      '{target}、一番近くで一緒に働いているのは誰？',
      '{target}のあなたを見て、一番喜んでいるのは誰？',
      '{target}、あなたに相談に来るのはどんな人？',
    ],
    followUps: [
      { ask: 'その人は、実際にどんな言葉で言いますか？', alreadyCovered: SPEECH },
      { ask: 'その人は、あなたと出会う前に何に困っていましたか？' },
    ],
  },
  {
    id: 'work',
    label: '仕事',
    questions: [
      '{target}、あなたの会社は誰のどんな困りごとを解決し、いくら払ってもらっている？',
      '{target}、お客さんがあなたの会社を選んだ理由は何？',
      '{target}、毎月くり返し入ってくる仕事は何？',
      '{target}、「もうやめた」と言える仕事は何？',
    ],
    followUps: [
      { ask: '数字で言うと、どれくらいですか？（人数、金額、回数のどれか1つ）', alreadyCovered: NUMBER },
      { ask: 'そのお客さんを1人だけ思い浮かべると、どんな人ですか？' },
    ],
  },
  {
    id: 'self',
    label: '自分',
    questions: [
      '{target}のあなたなら、今日のどの場面で違う行動をした？',
      '{target}のあなたが、今のあなたを見て「それでいい」と言うのはどこ？',
      '{target}のあなたが、もうやっていないことは何？',
      '{target}のあなたは、迷ったときに何を基準に決めている？',
    ],
    followUps: [
      { ask: 'それは今日の何時ごろ、どこでのことですか？', alreadyCovered: /[0-9０-９]+時|朝|昼|夕方|夜|午前|午後/ },
      { ask: '明日、同じ場面が来たら最初の一言や一動作は何にしますか？' },
    ],
  },
  {
    id: 'proof',
    label: '証拠',
    questions: [
      '今週、その未来に近づいた証拠は何？それを誰に見せた？',
      '今週、先週のあなたにはできなかったことは何？',
      '今週できたもののうち、来週誰かに見せるなら何？',
      '今週、誰かの反応で「進んだ」と分かったことは何？',
    ],
    followUps: [
      { ask: 'それを見せた相手、または見せたい相手は誰ですか？', alreadyCovered: PERSON },
      { ask: 'それは、先週と比べて何がどれだけ変わりましたか？', alreadyCovered: NUMBER },
      { ask: '来週の金曜に見せるなら、何ができていたらうれしいですか？' },
    ],
  },
  {
    id: 'obstacle',
    label: '障害',
    questions: [
      '一番の障害は何？「もし〇〇が起きたら、△△する」の形で答えて。',
      '今週、手が止まったのはどんなとき？「もし〇〇なら、△△する」にすると？',
      '来週、予定が崩れるとしたら何が原因？「もし〇〇なら、△△する」にすると？',
      '不安に思っていることを1つ。「もし〇〇になったら、△△する」にすると？',
    ],
    followUps: [
      { ask: '「もし〇〇が起きたら、△△する」の形にすると、どうなりますか？', alreadyCovered: IF_THEN },
      { ask: 'その△△は、5分以内に始められますか？もっと小さくすると何になりますか？' },
    ],
  },
];

const THIN_ANSWER_LENGTH = 15;
const THIN_ANSWER_FOLLOW_UP = 'もう一歩だけ具体的に。写真に撮るとしたら、何が写っていますか？';

export const themeOf = (dateKey: string): Theme => THEMES[weekdayOf(dateKey)];

export const themeById = (id: ThemeId): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** その日の問い。同じ曜日でも、使い始めてからの週数で文が変わる。 */
export function questionFor(dateKey: string, startedOn: string, targetLabel: string): string {
  const { questions } = themeOf(dateKey);
  const week = Math.max(0, Math.floor(daysBetween(startedOn, dateKey) / 7));
  return questions[week % questions.length].replaceAll('{target}', targetLabel);
}

/** AIを使わないときの掘り下げ。答えにまだ出ていないことを1つだけ聞く。 */
export function presetFollowUp(themeId: ThemeId, answer: string): string {
  const text = answer.trim();
  if (themeId !== 'obstacle' && text.length < THIN_ANSWER_LENGTH) return THIN_ANSWER_FOLLOW_UP;
  const { followUps } = themeById(themeId);
  const next = followUps.find((f) => !f.alreadyCovered?.test(text));
  return next?.ask ?? THIN_ANSWER_FOLLOW_UP;
}
