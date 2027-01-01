# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Português (Brasil)** · [Français](README.fr.md) · [Deutsch](README.de.md)

**Conecte seus aplicativos aos modelos que rodam no seu computador.** Se o aplicativo aceita uma API de texto compatível com a OpenAI, configure um endereço local. Se o backend em Node.js é seu, chame o SDK direto no código. Você pode testar os dois caminhos sem baixar um modelo. Se o modelo escolhido estiver indisponível, você recebe um erro; o texto não vai para outro provedor.

[Testar o gateway](#gateway) · [Integrar o SDK](#sdk) · [Exemplos](../examples.md) · [Compatibilidade](../compatibility.md) · [Perguntas frequentes](../faq.md) · [Baixar](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

> **v0.6.1-alpha.1 · Alpha** · O modelo padrão `demo:echo` devolve o texto recebido, sem inferência de IA. A geração com assinaturas do WorkBuddy, do Codex e de outros agentes está desativada.

<img src="../images/hero.svg" alt="Duas formas de conectar um aplicativo: API local e SDK integrado" width="760">

## Escolha como conectar

| Quero… | Opção | O que muda no aplicativo |
| --- | --- | --- |
| Testar um cliente de chat que já uso | Gateway HTTP | Configuro a URL compatível com a OpenAI, a chave do aplicativo e o modelo |
| Pedir texto em uma ferramenta de escrita que estou desenvolvendo | SDK integrado | Chamo uma função no meu backend Node.js de confiança |

São exemplos de uso, não uma lista de aplicativos homologados. O SDK elimina a chamada HTTP ao LocalAgentKit, mas não dispensa o servidor de inferência. O aplicativo que incorpora o SDK cuida da autenticação e das permissões de seus usuários.

<a id="gateway"></a>

## Primeiro teste

Você precisa do Node.js 22.18 ou posterior. Com Git, use os comandos abaixo. Não é necessário instalar dependências nem compilar.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Sem Git, extraia o arquivo [**Source code**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1) da versão e execute `start.command` no macOS, `start.bat` no Windows ou `./start.sh` no Linux. São scripts de inicialização, não instaladores.

1. Deixe o terminal aberto. Acesse o [painel local](http://127.0.0.1:8318/) e cole a **chave de administrador local** exibida no terminal. No painel em inglês, clique em **Connect & discover**.
2. Selecione `demo:echo` e envie `Olá`. O resultado esperado é `[Demo: demo] Echo: Olá`. O teste não consome créditos.
3. Em **Application keys**, selecione `demo:echo` e crie uma chave de aplicativo. Copie a chave assim que aparecer: ela só dá acesso a esse modelo e deixa de funcionar quando expira, é revogada ou o serviço reinicia.

![Teste de conexão com dados simulados](../images/quickstart.gif)

[Ver captura do painel (dados simulados)](../images/dashboard-preview.png) · O painel está disponível em inglês e chinês simplificado.

<a id="sdk"></a>

## Integrar o SDK ao seu backend

[Instalação e exemplos do SDK](../sdk.md)

Instale o pacote publicado no diretório do seu backend (não é necessário instalar globalmente):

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

## Conectar seu aplicativo

| Campo no aplicativo | Valor |
| --- | --- |
| URL base da API OpenAI | `http://127.0.0.1:8318/v1` |
| Chave de API | A **chave de aplicativo** do passo 3, não a de administrador |
| Modelo | `demo:echo` |

Para testar com `curl`, abra outro terminal Bash ou zsh. Quando o comando `read` aguardar a entrada, cole a chave de aplicativo e pressione Enter; ela não aparecerá na tela.

```sh
read -rs LAK_KEY
printf '\n'
printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- \
  -H 'Content-Type: application/json' \
  -d '{"model":"demo:echo","messages":[{"role":"user","content":"Olá"}]}' \
  http://127.0.0.1:8318/v1/chat/completions
unset LAK_KEY
```

No JSON de resposta, procure `[Demo: demo] Echo: Olá` em `choices[0].message.content`. Se receber `401` após reiniciar o serviço, crie outra chave. Use `Ctrl+C` no primeiro terminal para encerrar o servidor.

## O que está disponível

- **Detecção:** a busca no `PATH` verifica se há comandos de 23 possíveis provedores, sem executá-los. A presença de um comando não comprova login, saldo ou permissão de uso. Não são 23 integrações ativas.
- **Inferência local opcional:** o [Ollama](../usage.md) exige o modo sem nuvem. O [llama.cpp](../evidence-llamacpp.md) e o [MLX-LM server v2 (experimental)](../evidence-mlx.md) exigem um único modelo e a confirmação do operador sobre a configuração local. Os três adaptadores foram testados com servidores simulados, não com modelos reais em hardware. Não há download automático de modelos.
- **API:** Chat Completions e Responses sem estado aceitam texto e streaming. Não há suporte a ferramentas, imagens, embeddings ou saída estruturada. O uso de contas e assinaturas do WorkBuddy, Codex e demais provedores continua desabilitado. Não há troca automática para serviços pagos.

O serviço escuta apenas em `127.0.0.1`. Não exponha a porta à internet nem compartilhe a chave de administrador. [Segurança](../../SECURITY.md) · [Situação dos provedores](../provider-matrix.md) · [Próximos passos](../roadmap.md) · [Como contribuir](../../CONTRIBUTING.md) · [Guia de uso](../usage.md) · [Licença Apache-2.0](../../LICENSE)
