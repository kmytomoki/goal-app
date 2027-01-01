// Gemini への問い合わせ。鍵は本人が設定画面で入れたものだけを使い、コードには書かない。
// 失敗したときは例外を投げる。呼び出し側は用意した問いに切り替え、夜の流れを止めない。

const MODEL = 'gemini-3.5-flash-lite';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TIMEOUT_MS = 12_000;

export type AiErrorKind = 'key' | 'limit' | 'network' | 'other';

export class AiError extends Error {
  readonly kind: AiErrorKind;
  constructor(kind: AiErrorKind) {
    super(
      {
        key: 'APIキーが正しくないか、使えない状態です。',
        limit: '利用の上限に達しています。時間をおいてください。',
        network: 'AIにつながりませんでした。',
        other: 'AIから答えを受け取れませんでした。',
      }[kind],
    );
    this.kind = kind;
  }
}

/** 応答から、モデルが最後に書いた文章だけを取り出す。 */
export function readOutput(response: unknown): string {
  const steps = (response as { steps?: unknown })?.steps;
  if (!Array.isArray(steps)) return '';
  const output = steps.filter((s) => s?.type === 'model_output').at(-1);
  if (!Array.isArray(output?.content)) return '';
  return output.content
    .filter((c: { type?: string; text?: unknown }) => c?.type === 'text' && typeof c.text === 'string')
    .map((c: { text: string }) => c.text)
    .join('')
    .trim();
}

async function ask(apiKey: string, system: string, input: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        // store: false … 会話を Google 側の履歴に残さない
        body: JSON.stringify({ model: MODEL, system_instruction: system, input, store: false }),
        signal: controller.signal,
      });
    } catch {
      throw new AiError('network');
    }
    if (res.status === 429) throw new AiError('limit');
    if (res.status === 401 || res.status === 403) throw new AiError('key');
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      throw new AiError(JSON.stringify(body).includes('API_KEY') ? 'key' : 'other');
    }
    const text = readOutput(body);
    if (!text) throw new AiError('other');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

const LISTENER = `あなたは、利用者が将来の自分を具体的に思い描くのを手伝う聞き手です。
- 敬語の話し言葉で、短く書く。絵文字や記号の飾りは使わない。
- 褒めない。説教しない。助言しない。
- 会社の方向性や利用者の気持ちを決めつけない。書かれていないことを足さない。`;

export interface NightContext {
  targetLabel: string;
  vision: string;
  question: string;
  answer: string;
  previous: { date: string; answer: string } | null;
}

const describe = (c: NightContext) =>
  [
    `思い描く時期：${c.targetLabel}`,
    `今のビジョン：${c.vision || '（まだ書いていない）'}`,
    c.previous && `同じテーマの前回の答え（${c.previous.date}）：${c.previous.answer}`,
    `今夜の問い：${c.question}`,
    `今夜の答え：${c.answer}`,
  ]
    .filter(Boolean)
    .join('\n');

/** 答えのあいまいな所を1つだけ聞く。 */
export async function askFollowUp(apiKey: string, context: NightContext): Promise<string> {
  const text = await ask(
    apiKey,
    `${LISTENER}
今夜の答えを読んで、掘り下げる質問を1つだけ書いてください。
- 場所、人、会話、数字、気持ちのうち、まだあいまいなものを1つ選ぶ。
- 前回の答えやビジョンとはっきり食い違うときは、違いを短く示して理由を聞く。
- 60字以内。質問文だけを出力する。`,
    describe(context),
  );
  return text.split('\n').filter(Boolean)[0].trim();
}

/** 1〜2文のまとめ。 */
export function summarizeNight(
  apiKey: string,
  context: NightContext & { followUp: { question: string; answer: string } | null },
): Promise<string> {
  const extra = context.followUp
    ? `\n掘り下げの質問：${context.followUp.question}\nその答え：${context.followUp.answer}`
    : '';
  return ask(
    apiKey,
    `${LISTENER}
今夜の答えを、利用者の言葉をできるだけ使って1〜2文、100字以内でまとめてください。
質問や感想は書かず、まとめだけを出力する。`,
    describe(context) + extra,
  );
}

/** 今週の答えを混ぜた、ビジョンの書き直し案。採用するかは本人が決める。 */
export function draftVision(
  apiKey: string,
  input: { targetLabel: string; vision: string; answers: { question: string; answer: string }[] },
): Promise<string> {
  return ask(
    apiKey,
    `${LISTENER}
今のビジョンに今週の答えを混ぜて、${input.targetLabel}のある1日を描く1段落に書き直してください。
- 「私」の視点で、現在形で書く。250字以内。
- 利用者の書いた言葉を残す。書かれていない人名、数字、出来事は足さない。
- 段落だけを出力する。`,
    `今のビジョン：${input.vision || '（まだ書いていない）'}\n\n今週の答え：\n${input.answers
      .map((a) => `・${a.question}\n　${a.answer}`)
      .join('\n')}`,
  );
}
