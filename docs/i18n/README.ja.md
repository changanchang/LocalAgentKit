# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**手元の AI アプリから、ひとつのテキスト API を使う。** OpenAI 互換の接続先を設定できるアプリなら、まず模擬モデルで接続を確認し、必要に応じて自分のローカル推論サーバーを選べます。最初の動作確認にモデルのダウンロードやプロバイダーの API キーは不要です。

> **v0.6.0-alpha.1** · 検出対象は 23 候補ありますが、23 種類のモデルを呼び出せるわけではありません。PATH 上の実行ファイル名を調べるだけで、CLI の実行、ログイン確認、利用権や無料枠の確認は行いません。WorkBuddy や Codex などのサブスクリプションを使った生成は無効です。

## 2 つの統合方法

既存の AI アプリには独立した HTTP ゲートウェイを使用できます。Node.js / TypeScript のバックエンドを開発する場合は、組み込み SDK を直接読み込み、同じプロセスから `generate` と `stream` を呼び出せます。別の LocalAgentKit サーバーは不要です。モデルの許可ルールとアダプターは共通で、プロバイダーの契約アカウントは引き続き無効です。呼び出し元の認証・認可はホストアプリが担当します。

[SDK のインストールとコード例](../sdk.md)

自分のバックエンドプロジェクト内で公開パッケージをインストールします（グローバルインストールは不要）：

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.0-alpha.1/localagentkit-0.6.0-alpha.1.tgz
```

```js
import { createLocalAgentKit } from "localagentkit";
const kit = await createLocalAgentKit();
try {
  const out = await kit.generate({ model: "demo:echo", messages: [{ role: "user", content: "Hello" }] });
  console.log(out.text); // [Demo: demo] Echo: Hello
} finally { await kit.close(); }
```

## 最初の応答を受け取る

Git と Node.js 22.18 以降が必要です。起動だけなら依存パッケージのインストールもビルドも不要です。

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. ターミナルを開いたまま、ブラウザーで **http://127.0.0.1:8318/** を開きます。ターミナルに表示された管理者キーをダッシュボードに入力して接続します。このキーをほかのアプリに渡さないでください。
2. 模擬モデル `demo:echo` を選び、次のメッセージを送ります： **`こんにちは`**

期待される応答：**`[Demo: demo] Echo: こんにちは`**。これは入力をそのまま返すテストで、推論や契約枠の消費はありません。

<details><summary>ダッシュボードの画面例（模擬データ）</summary>

![ダッシュボードの画面例（模擬データ）](../images/dashboard-preview.png)

</details>

## 自分のアプリを接続する

ダッシュボードでアプリ用キーの対象モデルに `demo:echo` を選び、**Create app key** を押します。表示は一度だけです。信頼できるローカルアプリに次の値を設定してください。

| 項目 | 設定値 |
| --- | --- |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 発行したアプリ用キー。管理者キーや外部サービスのキーではありません |
| Model ID | `demo:echo`（キーに許可したモデルと完全に一致させます） |

別のターミナル（Bash または zsh）からも確認できます。案内が出たらアプリ用キーを貼り付けます。入力は画面に表示されません。

```sh
{
  printf 'アプリ用キー: '
  IFS= read -rs LAK_KEY; printf '\n'
  printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- http://127.0.0.1:8318/v1/chat/completions \
    -H 'Content-Type: application/json' \
    -d '{"model":"demo:echo","messages":[{"role":"user","content":"こんにちは"}]}'
  unset LAK_KEY
}
```

応答 JSON の `choices[0].message.content` にテキストが入ります。アプリ用キーの有効期限は既定で 24 時間です。キーごとに同時実行数や呼び出し回数を制限でき、失効させると進行中の生成も中断されます。ゲートウェイを再起動すると、発行済みのアプリ用キーはすべて無効になります。

## 対応範囲

プレーンテキストの Chat Completions、状態を保存しない Responses、SSE ストリーミング、モデル一覧、モデル単位のアプリ認証に対応しています。ツール呼び出し、構造化出力、画像、ファイル、埋め込みには未対応です。

Ollama はサーバー側のクラウド機能が無効であることを確認します。llama.cpp と実験版 MLX-LM server v2 は、信頼できる単一モデルのローカルサーバーであることを運用者が確認する必要があります。どれも明示的に有効化する方式で、模擬サーバーでのプロトコル試験済みです。実モデルを使った実機検証はこれからです。自動ダウンロードや代替モデルへの切り替えは行いません。

## 困ったときは

- ポートが使用中の場合は `npm start -- --port 8319` で起動し、ダッシュボードの URL とアプリの Base URL も変更してください。
- 401 またはモデルのアクセス拒否：期限切れ・失効・再起動後はキーを再発行します。コロンの前の提供元名も含め、モデル ID が一致しているか確認してください。
- ゲートウェイをインターネットに公開しないでください。ゲートウェイはリクエスト本文を永続化しませんが、接続先サーバーのログ設定は別途確認してください。

管理画面の表示言語は現在、中国語と英語です。日本語版はドキュメントの翻訳です。

[詳細な使い方](../usage.md) · [候補と確認状況](../provider-matrix.md) · [ロードマップ](../roadmap.md) · [セキュリティと非公開報告](../../SECURITY.md) · [開発への参加](../../CONTRIBUTING.md) · [Apache-2.0 ライセンス](../../LICENSE)
