# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**Prueba tu aplicación de IA en tu propio equipo, sin cuenta ni clave de un proveedor.** LocalAgentKit ofrece una API de texto compatible con OpenAI. Empieza enviando un mensaje a `demo:echo`; cuando tengas un modelo local de confianza, podrás usar la misma dirección de API y elegir su identificador.

> Versión alfa `v0.6.0-alpha.1`. `demo:echo` repite el texto: sirve para probar la conexión, no para escribir respuestas con IA. El panel está disponible en inglés y chino.

## Dos modos de integración

Las aplicaciones existentes pueden usar la pasarela HTTP independiente. Si desarrollas tu propio backend Node.js / TypeScript, puedes importar el SDK y llamar a `generate` o `stream` dentro del mismo proceso, sin iniciar un servidor LocalAgentKit aparte. Ambos modos comparten políticas de modelos y adaptadores; las suscripciones de proveedores siguen deshabilitadas. Tu aplicación debe autenticar y autorizar a sus propios usuarios.

[Instalación y ejemplos del SDK](../sdk.md)

Instala el paquete publicado en el directorio de tu backend (no es necesaria una instalación global):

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

## Primera prueba

Necesitas Git y Node.js 22.18 o posterior. Para ejecutar el proyecto no hacen falta `npm install` ni una compilación.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. Deja esa terminal abierta. Entra en [el panel local](http://127.0.0.1:8318/) y pega la **clave de administrador local** que aparece en la terminal. En el panel en inglés, pulsa **Connect & discover**.
2. Selecciona `demo:echo` y envía `Hola`. Debes ver `[Demo: demo] Echo: Hola`. Esta prueba no consume créditos.
3. En **Application keys**, elige `demo:echo` y crea una clave de aplicación. Cópiala en ese momento. Autoriza solo ese modelo y deja de servir cuando se revoca, caduca o reinicias el servicio.

<details>
<summary>Ver el panel con datos simulados</summary>

![Ver el panel con datos simulados](../images/dashboard-preview.png)

</details>

## Conectar tu aplicación

| Campo en tu aplicación | Valor |
| --- | --- |
| URL base de OpenAI | `http://127.0.0.1:8318/v1` |
| Clave de API | La **clave de aplicación** del paso 3, no la de administrador |
| Modelo | `demo:echo` |

Para probarlo con `curl`, abre otra terminal Bash o zsh. Al ejecutar `read`, pega la clave de aplicación y pulsa Intro; no se mostrará en pantalla.

```sh
read -rs LAK_KEY
printf '\n'
printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- \
  -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Hola"}]}' \
  http://127.0.0.1:8318/v1/chat/completions
unset LAK_KEY
```

En la respuesta JSON, `choices[0].message.content` debe contener `[Demo: demo] Echo: Hola`. Si recibes `401` después de reiniciar el servicio, crea una clave nueva. Para detener el servidor, pulsa `Ctrl+C` en la primera terminal.

## Qué puedes usar hoy

- **Detección:** se buscan en `PATH` comandos de 23 proveedores candidatos, sin ejecutarlos. Encontrar uno no verifica acceso, saldo ni inicio de sesión. No son 23 integraciones activas.
- **Inferencia local opcional:** [Ollama](../usage.md) requiere el modo sin nube; [llama.cpp](../evidence-llamacpp.md) y [MLX-LM server v2 (experimental)](../evidence-mlx.md) requieren un único modelo y que el operador confirme la configuración local. Los tres adaptadores se han probado con servidores simulados, no con modelos reales en hardware. El proyecto no descarga modelos automáticamente.
- **API:** Chat Completions y Responses sin estado admiten texto y streaming. No se admiten herramientas, imágenes, embeddings ni salida estructurada. Las cuentas y suscripciones de WorkBuddy, Codex y otros proveedores siguen deshabilitadas; no hay cambio automático a servicios de pago.

Solo escucha en `127.0.0.1`. No publiques el puerto ni compartas la clave de administrador. [Seguridad](../../SECURITY.md) · [Estado de los proveedores](../provider-matrix.md) · [Próximos pasos](../roadmap.md) · [Cómo contribuir](../../CONTRIBUTING.md) · [Guía de uso](../usage.md) · [Licencia Apache-2.0](../../LICENSE)
