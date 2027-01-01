# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**使い慣れたアプリと、手元のモデルをつなぐ。** OpenAI 互換のテキスト API を設定できるアプリにはローカルの接続先を、自作の Node.js アプリにはプロセス内で呼べる SDK を。まずはモデルをダウンロードせず、動作確認用の応答を試せます。 モデルを明示して呼び出すため、失敗しても別の提供元に自動で切り替わることはありません。

[ゲートウェイを試す](#gateway) · [SDK を組み込む](#sdk) · [接続例](../examples.md) · [互換性](../compatibility.md) · [よくある質問](../faq.md) · [ダウンロード](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

> **v0.6.1-alpha.1 · Alpha** · デフォルトの `demo:echo` は入力を返すだけで、AI による生成ではありません。WorkBuddy や Codex など、契約アカウントを利用した生成は無効です。

<img src="../images/hero.svg" alt="ローカル API と組み込み SDK の二つの接続方法" width="760">

## どちらの接続方法を使う？

| やりたいこと | 使うもの | アプリ側の変更 |
| --- | --- | --- |
| すでに使っているチャットアプリの接続を試す | HTTP ゲートウェイ | OpenAI 互換の接続先・アプリ用キー・モデル ID を設定 |
| 自作の執筆ツールからテキストを要求する | 組み込み SDK | 信頼できる Node.js バックエンドから関数を呼ぶ |

用途の例であり、特定アプリとの互換性を保証するものではありません。SDK で不要になるのは LocalAgentKit の HTTP サーバーです。実モデルの推論サーバーと、利用者の認証・認可は別途必要です。

<a id="gateway"></a>

## 最初の応答を受け取る

Node.js 22.18 以降を用意してください。Git を使う場合は次のコマンドで起動できます。依存パッケージのインストールやビルドは不要です。

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Git を使わない場合は、リリースの [**Source code**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1) を展開し、macOS は `start.command`、Windows は `start.bat`、Linux は `./start.sh` で起動できます。インストーラーではなく起動用のスクリプトです。

1. ターミナルを開いたまま、ブラウザーで **http://127.0.0.1:8318/** を開きます。ターミナルに表示された管理者キーをダッシュボードに入力して接続します。このキーをほかのアプリに渡さないでください。
2. 模擬モデル `demo:echo` を選び、次のメッセージを送ります： **`こんにちは`**

期待される応答：**`[Demo: demo] Echo: こんにちは`**。これは入力をそのまま返すテストで、推論や契約枠の消費はありません。

![模擬データで接続テストを行う手順](../images/quickstart.gif)

[管理画面のスクリーンショットを見る（模擬データ）](../images/dashboard-preview.png)

<a id="sdk"></a>

## 自作アプリに SDK を組み込む

[SDK のインストールとコード例](../sdk.md)

自分のバックエンドプロジェクト内で公開パッケージをインストールします（グローバルインストールは不要）：

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.1-alpha.1/localagentkit-0.6.1-alpha.1.tgz
```

```js
import { createLocalAgentKit } from "localagentkit";
const kit = await createLocalAgentKit();
try {
  const out = await kit.generate({ model: "demo:echo", messages: [{ role: "user", content: "Hello" }] });
  console.log(out.text); // [Demo: demo] Echo: Hello
} finally { await kit.close(); }
```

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

23 候補の検出は、PATH 上の実行ファイル名の確認に限られます。CLI の起動や契約残高の照会ではなく、生成できるモデル数でもありません。

プレーンテキストの Chat Completions、状態を保存しない Responses、SSE ストリーミング、モデル一覧、モデル単位のアプリ認証に対応しています。ツール呼び出し、構造化出力、画像、ファイル、埋め込みには未対応です。

Ollama はサーバー側のクラウド機能が無効であることを確認します。llama.cpp と実験版 MLX-LM server v2 は、信頼できる単一モデルのローカルサーバーであることを運用者が確認する必要があります。どれも明示的に有効化する方式で、模擬サーバーでのプロトコル試験済みです。実モデルを使った実機検証はこれからです。自動ダウンロードや代替モデルへの切り替えは行いません。

## 困ったときは

- ポートが使用中の場合は `npm start -- --port 8319` で起動し、ダッシュボードの URL とアプリの Base URL も変更してください。
- 401 またはモデルのアクセス拒否：期限切れ・失効・再起動後はキーを再発行します。コロンの前の提供元名も含め、モデル ID が一致しているか確認してください。
- ゲートウェイをインターネットに公開しないでください。ゲートウェイはリクエスト本文を永続化しませんが、接続先サーバーのログ設定は別途確認してください。

管理画面の表示言語は現在、中国語と英語です。日本語版はドキュメントの翻訳です。

[詳細な使い方](../usage.md) · [候補と確認状況](../provider-matrix.md) · [ロードマップ](../roadmap.md) · [セキュリティと非公開報告](../../SECURITY.md) · [開発への参加](../../CONTRIBUTING.md) · [Apache-2.0 ライセンス](../../LICENSE)
