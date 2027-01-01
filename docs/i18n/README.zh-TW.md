# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**讓你的 AI 應用程式共用一個本機文字 API。** 如果應用程式能設定自訂的 OpenAI 相容端點，就能先用模擬模型測試連線，再視需要啟用自己的本機推論服務。第一次試用不必下載模型，也不需要供應商的 API 金鑰。

> **v0.6.0-alpha.1** · 目錄中的 23 個是 PATH 偵測候選項目，不是 23 個可呼叫的整合。偵測不會執行 CLI，也不能確認已登入、有使用權或有免費額度。WorkBuddy、Codex 等訂閱帳號目前無法用於生成。

## 兩種整合模式

現有 AI 應用可使用獨立 HTTP 閘道；若自行開發 Node.js / TypeScript 後端，也可直接匯入內嵌 SDK，在相同程序中呼叫 `generate` 與 `stream`，無需另外啟動 LocalAgentKit 服務。兩種模式共用模型授權與配接器，會員帳號仍未開放；宿主應用需自行負責驗證與權限控制。

[查看 SDK 安裝與程式碼範例](../sdk.md)

在自己的後端專案目錄中安裝發佈套件（不需全域安裝）：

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

## 快速開始

需要 Git 與 Node.js 22.18 以上版本。啟動前不必安裝專案相依套件，也不必編譯。

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. 保持終端機開啟，在瀏覽器前往 **http://127.0.0.1:8318/**。將終端機顯示的管理員金鑰貼到管理介面以連線；不要把這把金鑰交給其他應用程式。
2. 選擇模擬模型 `demo:echo`，傳送 **`你好`**

預期回覆：**`[Demo: demo] Echo: 你好`**。這是本機回傳的測試文字，沒有執行模型推論，也不會使用訂閱額度。

<details><summary>查看管理介面截圖（模擬資料）</summary>

![查看管理介面截圖（模擬資料）](../images/dashboard-preview.png)

</details>

## 連接自己的應用程式

在管理介面的應用程式金鑰區選取 `demo:echo`，建立專用金鑰並複製只顯示一次的值。在受信任的本機應用程式中設定：

| 欄位 | 設定值 |
| --- | --- |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 剛建立的應用程式金鑰，不是管理員或供應商的金鑰 |
| Model ID | `demo:echo`（必須與這把金鑰授權的模型完全一致） |

也可以開啟第二個終端機（Bash 或 zsh）測試；在提示處貼上應用程式金鑰，輸入時不會顯示。

```sh
{
  printf '應用程式金鑰: '
  IFS= read -rs LAK_KEY; printf '\n'
  printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- http://127.0.0.1:8318/v1/chat/completions \
    -H 'Content-Type: application/json' \
    -d '{"model":"demo:echo","messages":[{"role":"user","content":"你好"}]}'
  unset LAK_KEY
}
```

回應 JSON 的 `choices[0].message.content` 會包含回傳文字。應用程式金鑰預設 24 小時後到期，可分別限制同時請求數和呼叫次數。撤銷時會取消該金鑰進行中的生成請求；重新啟動閘道後，所有應用程式金鑰都會失效。

## 目前支援的功能

純文字 Chat Completions、無狀態 Responses、SSE 串流、模型清單和單一模型授權。尚不支援工具呼叫、結構化回應、圖片、檔案或嵌入向量。

Ollama 必須通過伺服器端已關閉雲端功能的檢查；llama.cpp 和實驗性 MLX-LM server v2 需要使用者確認服務為受信任的本機單一模型服務。這三種介接都通過了模擬服務測試，尚待以實際模型和硬體驗證。預設皆不啟用，也不會自動下載或改用其他模型。

## 常見問題

- 連接埠已占用：改用 `npm start -- --port 8319`，記得一併更新管理介面網址和應用程式的 Base URL。
- 401 或無權使用模型：到期、撤銷或重新啟動後，請重新產生金鑰，同時確認模型 ID 包含正確的來源前綴。
- 請勿將閘道暴露到公用網路。閘道不會將請求本文寫入持久儲存空間，但使用實際推論服務前仍須檢查其自身的日誌設定。

管理介面目前支援中文和英文；其他語言僅提供文件翻譯。

[完整使用指南](../usage.md) · [候選項目](../provider-matrix.md) · [開發規劃](../roadmap.md) · [安全性與私下通報](../../SECURITY.md) · [參與貢獻](../../CONTRIBUTING.md) · [Apache-2.0 授權條款](../../LICENSE)
