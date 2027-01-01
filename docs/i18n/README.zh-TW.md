# LocalAgentKit

**讓你正在使用或開發的應用程式，用得到本機的 AI。** 現有的文字應用程式可以連到 OpenAI 相容位址；自有的 Node.js 後端則能直接呼叫 SDK。由你決定使用哪個模型；若模型無法處理請求，LocalAgentKit 會回報錯誤，不會把內容送到另一家服務。

[**試跑示範**](#快速開始) · [**在專案中使用 SDK**](#內嵌-sdk) · [**整合範例**](../examples.md) · [**下載**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

[English](../../README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

<img src="../images/hero.svg" alt="LocalAgentKit：現有應用程式使用本機閘道，自有後端可直接匯入 SDK" width="760">

**目前版本為 v0.6.1-alpha.1。** 第一次試用不用登入供應商帳號，也不必下載模型；內建示範會回傳輸入的文字。三個可選的本機推論介接已通過模擬服務測試，尚待實際模型驗證。WorkBuddy、Codex 等訂閱帳號目前不開放用於生成。[查看支援狀態 ↓](#支援狀態)

## 兩種整合模式

| 你的情況 | 建議選擇 | 如何整合 |
| --- | --- | --- |
| 聊天或寫作軟體可以自訂模型服務位址 | [本機閘道](#連接自己的應用程式) | 在軟體中設定網址、應用程式金鑰和模型 ID，受支援的純文字請求不必修改程式碼。 |
| 你正在開發 Node.js / TypeScript 後端 | [內嵌 SDK](#內嵌-sdk) | 直接在後端呼叫函式，不需要另外執行 LocalAgentKit 閘道。使用者驗證與授權由你的應用程式負責。 |

**用同一個寫作小工具，比較兩種整合方式。** [場景卡範例](../examples.md)將虛構的地點、目標和劇情轉折整理成 Markdown。在原始碼目錄執行以下指令，比較兩次回傳的接入紀錄：第一個在相同程序內呼叫 SDK，第二個暫時啟動閘道，為這次請求核發一把專用金鑰。

```sh
node examples/scene-card.mjs sdk --lang zh
node examples/scene-card.mjs gateway --lang zh
```

兩次回覆均來自 `demo:echo`，不是模型創作的小說。這驗證的是整合方式，不是第三方小說寫作軟體的完整流程。依賴向量檢索的知識庫也不在目前支援範圍內。

## 快速開始

先安裝 **[Node.js](https://nodejs.org/) 22.18 以上版本**。已經安裝 Git 的話，在終端機輸入：

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

不需要編譯、Docker 或 `npm install`。沒有 Git 也可以從[發行頁面](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)下載 **Source code** 壓縮檔，解壓縮後在 macOS 開啟 `start.command`、在 Windows 開啟 `start.bat`，或在 Linux 執行 `./start.sh`。這些是啟動指令碼，不是桌面安裝程式。

1. 保持終端機開啟，前往 **[本機管理介面](http://127.0.0.1:8318/)**。貼上終端機顯示的**本機管理員金鑰**，按下「Connect & discover」或簡體中文介面的「连接并发现」。
2. 選擇 `demo:echo`，輸入 `你好` 並送出測試請求。應該會看到 **`[Demo: demo] Echo: 你好`**。
3. 這段回覆表示連線成功，**不是語言模型產生的回答**。若要使用自己的模型，請先閱讀[本機推論服務設定](../usage.md#local-runtimes)。

![管理介面操作示範，使用模擬資料](../images/quickstart.gif)

[管理介面靜態截圖](../images/dashboard-preview.png) · [執行整合範例](../examples.md) · [排查連接埠、金鑰或權限問題](../usage.md)

## 連接自己的應用程式

保持閘道執行。在管理介面的應用程式金鑰區選擇 `demo:echo`，為用戶端建立一把專用金鑰，並於核發時複製。**不要把管理員金鑰交給其他應用程式。**

| 用戶端設定 | 設定值 |
| --- | --- |
| 供應商類型 | OpenAI 相容 |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 剛建立的應用程式金鑰，不是供應商金鑰 |
| Model ID | `demo:echo` |

可列出已獲授權的模型，透過 `/v1/chat/completions` 或無狀態的 `/v1/responses` 取得一次性或串流文字回應。OpenAI JavaScript SDK 與 LangChain ChatOpenAI 已通過獨立的**模擬文字測試**。目前不支援工具呼叫、原生結構化輸出、嵌入向量或多模態輸入。[HTTP 呼叫範例及支援範圍](../usage.md#application-api)

## 內嵌 SDK

在受信任的 Node.js 22.18+ 後端使用 ESM。下列指令安裝的是 GitHub 發行頁面上的預先編譯套件，並非從 npm 公開套件庫下載：

```sh
npm install --ignore-scripts https://github.com/changanchang/LocalAgentKit/releases/download/v0.6.1-alpha.1/localagentkit-0.6.1-alpha.1.tgz
```

將以下內容存成 `hello.mjs`，執行 `node hello.mjs`：

```js
import { createLocalAgentKit } from 'localagentkit';

const kit = await createLocalAgentKit();
try {
  const reply = await kit.generate({
    model: 'demo:echo',
    messages: [{ role: 'user', content: '你好' }],
  });
  console.log(reply.text); // [Demo: demo] Echo: 你好
} finally {
  await kit.close();
}
```

這段程式不會開啟 HTTP 監聽埠。兩種模式使用相同的模型 ID 與供應商准入規則。[查看串流回應、取消與本機模型設定](../sdk.md)

## 支援狀態

| 來源 | 可偵測的項目 | 文字生成與串流 | 目前的驗證依據 |
| --- | --- | --- | --- |
| 內建 Demo、Studio | 已就緒的模擬模型 | **模擬可用** | 可重現的回傳文字與串流行為，不需帳號 |
| Ollama | 設定後通過檢查的本機模型 | **手動啟用** | 模擬服務；須確認雲端功能已關閉，且模型來自本機 |
| llama.cpp | 一個明確設定的本機模型 | **手動啟用** | 模擬服務；操作人員須確認使用可信任的本機單一模型服務 |
| MLX-LM server v2 | 一個明確設定的本機模型 | **實驗性** | 模擬服務；限已審查的 v2 通訊協定，須由操作人員確認執行條件 |
| WorkBuddy、Codex、OpenCode 等帳號型 Agent | 僅檢查 PATH 中的候選指令名稱 | **未開放** | 特定用途的授權及隔離條件仍待確認 |

目錄列有 **23 個候選服務來源，並非 23 個可呼叫的整合**。找到指令不表示已登入、已授權或有可用額度，偵測也不會執行這些指令。[完整清單與驗證依據](../provider-matrix.md)

## 隱私與參與

閘道只監聽本機回環位址，請勿開放給公用網路。每把應用程式金鑰都可獨立設定使用限制、有效期限或撤銷。LocalAgentKit 不會將提示詞或回覆寫入持久儲存；另行啟用的模型服務可能有自己的日誌設定。[安全說明](../../SECURITY.md)

預覽版的管理介面提供簡體中文與英文。歡迎用虛構輸入重現啟動問題、協助校對翻譯，或提供供應商的公開授權依據。請勿提交金鑰、帳號資料或私人提示詞。

[完整相容性矩陣](../compatibility.md) · [常見問題](../faq.md) · [完整用法](../usage.md) · [架構](../architecture.md) · [開發規劃](../roadmap.md) · [更新記錄](../../CHANGELOG.md) · [貢獻指南](../../CONTRIBUTING.md) · [Apache-2.0](../../LICENSE)

[雙語文件站原始碼](../index.html)可在下載原始碼後使用瀏覽器本機開啟，不會啟動閘道或連接模型提供者。
