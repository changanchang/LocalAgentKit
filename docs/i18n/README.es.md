# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**Conecta tus aplicaciones con los modelos que ejecutas en tu equipo.** Si tu aplicación admite una API de texto compatible con OpenAI, dale una dirección local. Si desarrollas tu propio backend en Node.js, llama al SDK desde tu código. Puedes probar ambos caminos sin descargar un modelo. Si el modelo elegido no está disponible, se devuelve un error en lugar de reenviar el texto a otro proveedor.

[Probar la pasarela](#gateway) · [Integrar el SDK](#sdk) · [Ejemplos](../examples.md) · [Compatibilidad](../compatibility.md) · [Preguntas frecuentes](../faq.md) · [Descargar](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

> **v0.6.1-alpha.1 · Alpha** · El modelo predeterminado `demo:echo` devuelve el texto recibido, no una respuesta generada por IA. La generación con suscripciones de WorkBuddy, Codex y otros agentes está deshabilitada.

<img src="../images/hero.svg" alt="Dos formas de conectar una aplicación: API local y SDK integrado" width="760">

## Elige cómo conectarte

| Quiero… | Opción | Qué cambia en mi aplicación |
| --- | --- | --- |
| Probar un cliente de chat que ya utilizo | Pasarela HTTP | Configuro la URL compatible con OpenAI, la clave de aplicación y el modelo |
| Pedir texto desde una herramienta de escritura propia | SDK integrado | Llamo a una función en mi backend de Node.js de confianza |

Son ejemplos de uso, no certificaciones de aplicaciones concretas. El SDK evita el salto HTTP a LocalAgentKit, pero no sustituye al servidor de inferencia. La aplicación anfitriona sigue a cargo de autenticar y autorizar a sus usuarios.

<a id="gateway"></a>

## Primera prueba

Necesitas Node.js 22.18 o posterior. Si usas Git, ejecuta estos comandos; no se requiere instalar dependencias ni compilar.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Sin Git, descomprime el archivo [**Source code**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1) de la versión y usa `start.command` en macOS, `start.bat` en Windows o `./start.sh` en Linux. Son scripts de inicio, no instaladores.

1. Deja esa terminal abierta. Entra en [el panel local](http://127.0.0.1:8318/) y pega la **clave de administrador local** que aparece en la terminal. En el panel en inglés, pulsa **Connect & discover**.
2. Selecciona `demo:echo` y envía `Hola`. Debes ver `[Demo: demo] Echo: Hola`. Esta prueba no consume créditos.
3. En **Application keys**, elige `demo:echo` y crea una clave de aplicación. Cópiala en ese momento. Autoriza solo ese modelo y deja de servir cuando se revoca, caduca o reinicias el servicio.

![Prueba de conexión con datos simulados](../images/quickstart.gif)

[Ver captura del panel (datos simulados)](../images/dashboard-preview.png) · El panel está disponible en inglés y chino simplificado.

<a id="sdk"></a>

## Integrar el SDK en tu backend

[Instalación y ejemplos del SDK](../sdk.md)

Instala el paquete publicado en el directorio de tu backend (no es necesaria una instalación global):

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
