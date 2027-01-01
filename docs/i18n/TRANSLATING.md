# Documentation languages / 文档语言

The user interface currently supports **English and Simplified Chinese**. The following documentation translations explain the same alpha functionality; they do not indicate extra UI languages or provider support.

| Language | Getting started |
| --- | --- |
| English | [README](../../README.md) |
| 简体中文 | [README](README.zh-CN.md) |
| 繁體中文 | [README](README.zh-TW.md) |
| 日本語 | [README](README.ja.md) |
| 한국어 | [README](README.ko.md) |
| Español | [README](README.es.md) |
| Português (Brasil) | [README](README.pt-BR.md) |
| Français | [README](README.fr.md) |
| Deutsch | [README](README.de.md) |

## Contribution checklist

- Use the English overview and [detailed usage](../usage.md) as the canonical interface contract. Preserve code, route names, model IDs, commands, and configuration keys.
- Keep the Alpha notice, simulation vs local inference distinction, candidate-vs-callable distinction, account authorization gate and security warning conspicuous.
- Localize headings and prose, but keep a complete language switcher and working relative links. Avoid unsupported claims or invented translations of interface labels.
- Test any changed command through the supplied launcher or an isolated mock fixture; use `npm run verify` for code changes.
- Submit a pull request with the locale(s) and the source section(s) updated. Report outdated or unclear translations as documentation issues.
