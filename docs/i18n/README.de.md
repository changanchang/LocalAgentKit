# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · **Deutsch**

**Teste deine KI-Anwendung auf dem eigenen Rechner, ohne Anbieterkonto oder API-Schlüssel eines Anbieters.** LocalAgentKit stellt eine OpenAI-kompatible Text-API bereit. Sende zuerst eine Nachricht an `demo:echo`. Wenn du später ein vertrauenswürdiges lokales Modell einrichtest, kannst du dieselbe API-Adresse beibehalten und die Modell-ID wechseln.

> Alpha-Version `v0.6.0-alpha.1`. `demo:echo` gibt deine Eingabe zurück, um die Verbindung zu prüfen. Es erzeugt keine KI-Antwort. Das Dashboard ist auf Englisch und Chinesisch verfügbar.

## Zwei Integrationsmodi

Vorhandene Anwendungen können das eigenständige HTTP-Gateway verwenden. Für ein eigenes Node.js-/TypeScript-Backend kannst du das SDK importieren und `generate` oder `stream` im selben Prozess aufrufen, ohne einen separaten LocalAgentKit-Server. Beide Modi verwenden dieselben Modellrichtlinien und Adapter; Abonnementkonten bleiben deaktiviert. Die Host-Anwendung muss ihre Aufrufer selbst authentifizieren und autorisieren.

[SDK-Installation und Codebeispiele](../sdk.md)

Installiere das veröffentlichte Paket im Verzeichnis deines Backends (keine globale Installation nötig):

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

## Erster Test

Du brauchst Git und Node.js ab Version 22.18. Zum Starten ist weder `npm install` noch ein Build nötig.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. Lass das Terminal geöffnet. Öffne das [lokale Dashboard](http://127.0.0.1:8318/) und füge den **lokalen Administratorschlüssel** aus dem Terminal ein. Klicke im englischen Dashboard auf **Connect & discover**.
2. Wähle `demo:echo` und sende `Hallo`. Als Antwort solltest du `[Demo: demo] Echo: Hallo` sehen. Dabei fallen keine Kosten bei einem Anbieter an.
3. Wähle unter **Application keys** das Modell `demo:echo` und erstelle einen Anwendungsschlüssel. Kopiere ihn, sobald er angezeigt wird. Er gilt nur für dieses Modell und wird bei Ablauf, Widerruf oder Neustart des Dienstes ungültig.

<details>
<summary>Dashboard mit simulierten Daten anzeigen</summary>

![Dashboard mit simulierten Daten anzeigen](../images/dashboard-preview.png)

</details>

## Eine Anwendung anbinden

| Feld in deiner Anwendung | Wert |
| --- | --- |
| OpenAI-Basis-URL | `http://127.0.0.1:8318/v1` |
| API-Schlüssel | Der **Anwendungsschlüssel** aus Schritt 3, nicht der Administratorschlüssel |
| Modell | `demo:echo` |

Für einen Test mit `curl` öffnest du ein zweites Bash- oder zsh-Terminal. Füge den Anwendungsschlüssel ein, sobald `read` auf die Eingabe wartet, und drücke die Eingabetaste. Der Schlüssel wird nicht angezeigt.

```sh
read -rs LAK_KEY
printf '\n'
printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- \
  -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Hallo"}]}' \
  http://127.0.0.1:8318/v1/chat/completions
unset LAK_KEY
```

Im JSON-Ergebnis sollte `choices[0].message.content` den Text `[Demo: demo] Echo: Hallo` enthalten. Erhältst du nach einem Neustart `401`, erstelle einen neuen Schlüssel. Mit `Ctrl+C` im ersten Terminal beendest du den Server.

## Was bereits funktioniert

- **Erkennung:** LocalAgentKit sucht in `PATH` nach Befehlen für 23 mögliche Anbieter, ohne die Befehle auszuführen. Ein Treffer bestätigt weder die Anmeldung noch Guthaben oder Nutzungsrechte. Das sind keine 23 einsatzbereiten Integrationen.
- **Optionale lokale Inferenz:** Bei [Ollama](../usage.md) muss die Cloud-Funktion ausgeschaltet sein. [llama.cpp](../evidence-llamacpp.md) und der [experimentelle MLX-LM-Server v2](../evidence-mlx.md) setzen ein einzelnes Modell und eine vom Betreiber bestätigte lokale Konfiguration voraus. Die drei Adapter wurden mit simulierten Servern getestet, nicht mit echten Modellen auf Hardware. Modelle werden nicht automatisch heruntergeladen.
- **API:** Chat Completions und zustandslose Responses unterstützen Text und Streaming. Tools, Bilder, Embeddings und strukturierte Ausgaben werden nicht unterstützt. Aufrufe über WorkBuddy-, Codex- oder andere Anbieterkonten und Abonnements bleiben gesperrt. Der Dienst wechselt nicht automatisch zu einem kostenpflichtigen Anbieter.

Der Dienst lauscht nur auf `127.0.0.1`. Gib den Port nicht im Internet frei und teile den Administratorschlüssel nicht. [Sicherheit](../../SECURITY.md) · [Anbieterübersicht](../provider-matrix.md) · [Nächste Schritte](../roadmap.md) · [Mitwirken](../../CONTRIBUTING.md) · [Bedienungsanleitung](../usage.md) · [Apache-2.0-Lizenz](../../LICENSE)
