import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AiError, askFollowUp, readOutput } from './ai.ts';
import { addDays, dateAt, defaultTargetLabel, formatDate, logicalDate, nextActiveDay, shiftTime } from './dates.ts';
import {
  answersOfWeek,
  type AppData,
  completeNight,
  completeRestNight,
  createInitialData,
  morningNoteFor,
  openDraft,
  parseData,
  pickPhrase,
  planReminders,
  previousAnswer,
  serialize,
  setStep,
  setStepDone,
  twoWeeks,
  updateVision,
} from './journal.ts';
import { presetFollowUp, questionFor, THEMES, themeOf } from './questions.ts';

const at = (s: string) => new Date(s);
const SAT = '2027-01-02';
const SUN = '2027-01-03';
const MON = '2027-01-04';
const TUE = '2027-01-05';

const started = (date = SAT): AppData => ({ ...createInitialData(at(`${date}T12:00:00`)), startedOn: date });

const answerNight = (data: AppData, date: string, answer: string, step = '') =>
  completeNight(data, { ...openDraft(data, date), answer, step }, at(`${date}T22:10:00`));

test('0時を過ぎても朝4時までは前日の夜として扱う', () => {
  assert.equal(logicalDate(at('2027-01-03T00:30:00')), SAT);
  assert.equal(logicalDate(at('2027-01-03T03:59:00')), SAT);
  assert.equal(logicalDate(at('2027-01-03T04:00:00')), SUN);
});

test('日付の計算が年と月をまたいでも正しい', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(formatDate(SAT), '1月2日（土）');
  assert.deepEqual(shiftTime({ hour: 0, minute: 0 }, -15), { hour: 23, minute: 45 });
  assert.equal(dateAt(SAT, { hour: 1, minute: 0 }).getDate(), 3);
  assert.equal(defaultTargetLabel(at('2027-01-02T12:00:00')), '2027年12月');
  assert.equal(defaultTargetLabel(at('2027-09-02T12:00:00')), '2028年12月');
});

test('曜日と問いのテーマが合っている', () => {
  const labels = [0, 1, 2, 3, 4, 5, 6].map((i) => themeOf(addDays(SUN, i)).label);
  assert.deepEqual(labels, ['休み', '場面', '人', '仕事', '自分', '証拠', '障害']);
});

test('問いは週ごとに変わり、時期が埋め込まれ、一巡すると最初に戻る', () => {
  const weeks = [0, 1, 2, 3, 4].map((w) => questionFor(addDays(MON, w * 7), MON, '2027年12月'));
  assert.equal(new Set(weeks.slice(0, 4)).size, 4);
  assert.equal(weeks[4], weeks[0]);
  for (const t of THEMES) for (const q of t.questions) assert.ok(!q.replaceAll('{target}', 'X').includes('{'));
  assert.match(weeks[0], /^2027年12月のある平日/);
});

test('掘り下げは、答えにまだ出ていないことを聞く', () => {
  assert.equal(presetFollowUp('scene', '事務所にいる'), 'もう一歩だけ具体的に。写真に撮るとしたら、何が写っていますか？');
  assert.equal(presetFollowUp('scene', '朝早く海の見える事務所に着いて窓を開けている'), 'そこに誰がいますか？');
  assert.equal(presetFollowUp('scene', '海の見える事務所でメンバーと今日の予定を話している'), 'その人と、どんな言葉を交わしていますか？');
  assert.match(presetFollowUp('work', '地元の会社の在庫の確認を楽にしている'), /数字で言うと/);
  assert.match(presetFollowUp('work', '地元の会社から毎月5万円をもらっている'), /1人だけ思い浮かべる/);
  assert.match(presetFollowUp('obstacle', '疲れて動けない'), /の形にすると/);
  assert.match(presetFollowUp('obstacle', 'もし疲れていたら、15分だけ机に座って書く'), /5分以内/);
});

test('土曜に決めた最初の15分は、日曜を休んで月曜に入る', () => {
  assert.equal(nextActiveDay(SAT), MON);
  assert.equal(nextActiveDay(SUN), MON);
  assert.equal(nextActiveDay(MON), TUE);
  const data = answerNight(started(), SAT, 'もし疲れたら、15分だけやる。', '見積もりを1行書く');
  assert.equal(data.steps[MON].text, '見積もりを1行書く');
  assert.equal(data.steps[SUN], undefined);
  assert.equal(data.draft, null);
});

test('朝のひとことは前の晩の言葉と最初の15分。日曜の朝には出ない', () => {
  let data = answerNight(started(), SAT, 'もし疲れたら、15分だけやる。残りは明日。', '見積もりを1行書く');
  assert.equal(morningNoteFor(data, SUN), null);
  assert.deepEqual(morningNoteFor(data, MON), { phrase: 'もし疲れたら、15分だけやる。', step: '見積もりを1行書く' });
  data = completeRestNight(data, SUN, '朝7時、海の見える事務所にいる。', at(`${SUN}T22:00:00`));
  assert.deepEqual(morningNoteFor(data, MON), { phrase: '朝7時、海の見える事務所にいる。', step: '見積もりを1行書く' });
});

test('疲れた日は問いに答えず、最初の15分だけで終えられる', () => {
  const data = answerNight(started(MON), MON, '', '机に座る');
  assert.equal(data.nights[MON].answer, '');
  assert.deepEqual(morningNoteFor(data, TUE), { phrase: '', step: '机に座る' });
});

test('答え直すと上書きされ、同じ内容の15分は「できた」が消えない', () => {
  let data = answerNight(started(MON), MON, '最初の答え', '机に座る');
  data = setStepDone(data, TUE, true, at(`${TUE}T07:20:00`));
  assert.equal(openDraft(data, MON).answer, '最初の答え');
  data = answerNight(data, MON, '直した答え', '机に座る');
  assert.equal(Object.keys(data.nights).length, 1);
  assert.equal(data.nights[MON].answer, '直した答え');
  assert.ok(data.steps[TUE].doneAt);
  assert.equal(setStep(data, TUE, '別のこと').steps[TUE].doneAt, null);
});

test('書きかけは同じ日なら続きから、翌日なら新しく始まる', () => {
  const draft = { ...openDraft(started(MON), MON), answer: '書きかけ' };
  const data = { ...started(MON), draft };
  assert.equal(openDraft(data, MON).answer, '書きかけ');
  assert.equal(openDraft(data, TUE).answer, '');
});

test('前回の同じテーマの答えと、その週の答えを取り出せる', () => {
  let data = answerNight(started(MON), MON, '1週目の場面');
  data = answerNight(data, TUE, '1週目の人');
  data = answerNight(data, addDays(MON, 7), '2週目の場面');
  assert.equal(previousAnswer(data, addDays(MON, 7), 'scene')?.answer, '1週目の場面');
  assert.equal(previousAnswer(data, MON, 'scene'), null);
  assert.deepEqual(answersOfWeek(data, addDays(MON, 6)).map((n) => n.answer), ['1週目の場面', '1週目の人']);
});

test('ビジョンを直すと前の文が残り、同じ文なら何も増えない', () => {
  let data = updateVision(started(), '最初', at(`${SAT}T10:00:00`));
  assert.equal(data.vision.history.length, 0);
  data = updateVision(data, '次', at(`${SAT}T11:00:00`));
  assert.deepEqual(data.vision.history.map((h) => h.text), ['最初']);
  assert.equal(updateVision(data, ' 次 ', at(`${SAT}T12:00:00`)), data);
});

test('一文の取り出し', () => {
  assert.equal(pickPhrase('海の見える事務所。朝は静か。'), '海の見える事務所。');
  assert.equal(pickPhrase('1行目\n2行目'), '1行目');
  assert.equal(pickPhrase(''), '');
  assert.equal(pickPhrase('あ'.repeat(100)).length, 60);
});

test('通知は毎晩1件。答え終えた夜と過ぎた時刻は予約しない', () => {
  const now = at(`${SAT}T12:00:00`);
  const plan = planReminders(started(), now, dateAt);
  assert.equal(plan.length, 28);
  assert.equal(plan[0].id, `night-${SAT}`);
  assert.equal(plan[0].at.getHours(), 22);
  assert.equal(plan[0].title, '今夜の問い：障害');
  assert.equal(plan[1].title, '今日は休む日');

  const done = answerNight(started(), SAT, 'もし疲れたら、15分だけやる。', '1行書く');
  const after = planReminders(done, now, dateAt);
  assert.ok(!after.some((r) => r.id === `night-${SAT}`));
  const morning = after.filter((r) => r.id.startsWith('morning-'));
  assert.deepEqual(morning.map((r) => r.id), [`morning-${MON}`]);
  assert.equal(morning[0].title, '最初の15分：1行書く');
  assert.equal(morning[0].body, 'もし疲れたら、15分だけやる。');
  assert.ok(after.every((r) => r.at > now));
  assert.ok(after.length <= 64);

  const late = planReminders(started(), at(`${SAT}T22:30:00`), dateAt);
  assert.equal(late[0].id, `night-${SUN}`);
});

test('通知を切ると予約されず、初回設定の前も予約されない', () => {
  const off = started();
  off.settings = { ...off.settings, nightOn: false, morningOn: false };
  assert.deepEqual(planReminders(off, at(`${SAT}T12:00:00`), dateAt), []);
  assert.deepEqual(planReminders(createInitialData(at(`${SAT}T12:00:00`)), at(`${SAT}T12:00:00`), dateAt), []);
});

test('2週間の表は月曜始まりで、休みと未来を「できなかった」にしない', () => {
  let data = answerNight(started(MON), MON, '答え', '1行書く');
  data = setStepDone(data, TUE, true, at(`${TUE}T07:20:00`));
  const days = twoWeeks(data, '2027-01-06');
  assert.equal(days[0].date, '2026-12-28');
  assert.deepEqual(days.slice(7).map((d) => d.mark), ['open', 'done', 'today', 'future', 'future', 'future', 'rest']);
  assert.ok(days.slice(0, 6).every((d) => d.mark === 'before'));
  assert.equal(twoWeeks(data, SUN).at(-1)?.date, SUN);
});

test('バックアップは元どおりに戻り、壊れたものは受け付けない', () => {
  let data = updateVision(started(MON), '海の見える事務所', at(`${MON}T10:00:00`));
  data = answerNight(data, MON, '答え', '1行書く');
  assert.deepEqual(parseData(serialize(data)), data);
  for (const bad of ['', 'メモ', '[]', '{"version":2}', serialize(data).slice(0, -5)]) assert.equal(parseData(bad), null);
  const broken = JSON.parse(serialize(data));
  broken.nights[MON].answer = 3;
  assert.equal(parseData(JSON.stringify(broken)), null);
});

test('AIの応答から本文だけを取り出す', () => {
  const response = {
    steps: [
      { type: 'thought', content: [{ type: 'text', text: '考え中' }] },
      { type: 'model_output', content: [{ type: 'text', text: ' そこに誰が' }, { type: 'text', text: 'いますか？ ' }] },
    ],
  };
  assert.equal(readOutput(response), 'そこに誰がいますか？');
  assert.equal(readOutput({ error: {} }), '');
  assert.equal(readOutput(null), '');
});

test('障害の夜は、対処まで書いた文を翌朝に残す', () => {
  const night = (answer: string, followUpAnswer: string) =>
    completeNight(
      started(),
      { ...openDraft(started(), SAT), answer, followUpQuestion: '形にすると？', followUpAnswer },
      at(`${SAT}T22:10:00`),
    ).nights[SAT].phrase;
  assert.equal(night('疲れて机に向かえない', 'もし疲れていたら、15分だけ机に座る'), 'もし疲れていたら、15分だけ机に座る');
  assert.equal(night('もし疲れたら、早く寝て朝にやる', '5分でできる'), 'もし疲れたら、早く寝て朝にやる');
  assert.equal(night('疲れて机に向かえない', ''), '疲れて机に向かえない');
});

const CONTEXT = { targetLabel: '2027年12月', vision: '', question: '問い', answer: '答え', previous: null };

async function withFetch<T>(reply: () => Promise<Response>, run: (calls: RequestInit[]) => Promise<T>): Promise<T> {
  const original = globalThis.fetch;
  const calls: RequestInit[] = [];
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    calls.push(init);
    return reply();
  }) as typeof fetch;
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = original;
  }
}

test('AIには鍵をヘッダーで渡し、履歴を残さない設定で聞き、質問を1行だけ受け取る', async () => {
  const body = { steps: [{ type: 'model_output', content: [{ type: 'text', text: '誰がいますか？\n\n他には？' }] }] };
  await withFetch(
    async () => Response.json(body),
    async (calls) => {
      assert.equal(await askFollowUp('secret-key', CONTEXT), '誰がいますか？');
      assert.equal((calls[0].headers as Record<string, string>)['x-goog-api-key'], 'secret-key');
      const sent = JSON.parse(calls[0].body as string);
      assert.equal(sent.store, false);
      assert.match(sent.input, /今夜の答え：答え/);
      assert.ok(!(calls[0].body as string).includes('secret-key'));
    },
  );
});

test('AIの失敗は理由ごとに分かれ、どれも例外になる', async () => {
  const cases: [() => Promise<Response>, string][] = [
    [async () => Response.json([{ error: { details: [{ reason: 'API_KEY_INVALID' }] } }], { status: 400 }), 'key'],
    [async () => Response.json({}, { status: 429 }), 'limit'],
    [async () => Response.json({}, { status: 500 }), 'other'],
    [async () => Response.json({ steps: [] }), 'other'],
    [async () => Promise.reject(new TypeError('offline')), 'network'],
  ];
  for (const [reply, kind] of cases) {
    await withFetch(reply, () =>
      assert.rejects(askFollowUp('k', CONTEXT), (e) => e instanceof AiError && e.kind === kind),
    );
  }
});
