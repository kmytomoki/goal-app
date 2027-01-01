# エージェント向けメモ

Expo SDK 58 / React Native 0.88 / Expo Router / TypeScript。**App StoreのExpo Goで動くこと**が条件です。

- 部品を足すときは `npx expo install`。Expo Goに入っていないネイティブ部品は使えない。
- Expo GoはSDKを1つしか動かせない。SDKを上げるのは、App StoreのExpo Goが対応してからにする。
- APIは版ごとに変わる。`https://docs.expo.dev/versions/v58.0.0/` を見てから書く。

## 作り

```
src/lib/dates.ts      日付。1日は朝4時に切り替わる。日曜は休む日
src/lib/questions.ts  曜日ごとの問いと、用意した掘り下げ
src/lib/journal.ts    データの形、変え方、通知の予定、バックアップの読み書き（端末に依存しない）
src/lib/ai.ts         Gemini。失敗したら例外を投げ、画面側が用意した問いに切り替える
src/lib/device.ts     保存、通知、APIキー、触覚（端末に依存するものはここだけ）
src/state/            データを持ち、保存と通知の予約を自動で行う
src/ui/, src/app/     部品と画面
```

- `src/lib` のうち端末に依存しないファイルは、Nodeでそのままテストする（`npm test`）。そのため import に `.ts` を付ける。
- `app.json` の `owner`・`slug`・`projectId`・`runtimeVersion` は変えない。変えると記録が見えなくなるか、Expo Goで開けなくなる。
- `vercel.json` は、このブランチでVercelの試し版を作らせないためのもの。`main` はVercelで旧Web版を公開しているので、取り込む前に本番をどうするか決める。
- 通知は、データが変わるたびに4週間分を全部入れ直す。個別に足したり消したりしない。
- データの形を変えるときは `version` を上げ、`parseData` で古い形も読めるようにする。読めないと利用者の記録が開けなくなる。

## 守ること

- 休んだ日や途切れた日を責める表示や通知を作らない。連続日数も出さない。
- 一度に聞く質問は1つだけ。
- このリポジトリは公開されている。APIキー、個人の記録、会社の内部情報を入れない。
