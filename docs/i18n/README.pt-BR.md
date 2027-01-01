# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Português (Brasil)** · [Français](README.fr.md) · [Deutsch](README.de.md)

**Teste seu aplicativo de IA no próprio computador, sem conta nem chave de provedor.** O LocalAgentKit oferece uma API de texto compatível com a OpenAI. Comece enviando uma mensagem ao `demo:echo`. Quando tiver um modelo local confiável, mantenha o endereço da API e selecione o identificador desse modelo.

> Versão alfa `v0.6.0-alpha.1`. O `demo:echo` repete o texto enviado para testar a conexão; não gera respostas com IA. O painel está disponível em inglês e chinês.

## Dois modos de integração

Aplicações existentes podem usar o gateway HTTP independente. Se você desenvolve seu próprio backend Node.js / TypeScript, pode importar o SDK e chamar `generate` ou `stream` no mesmo processo, sem iniciar um servidor LocalAgentKit separado. Ambos compartilham as políticas de modelos e os adaptadores; contas de assinatura continuam desabilitadas. O aplicativo hospedeiro é responsável pela autenticação e autorização de seus usuários.

[Instalação e exemplos do SDK](../sdk.md)

Instale o pacote publicado no diretório do seu backend (não é necessário instalar globalmente):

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

## Primeiro teste

Você precisa do Git e do Node.js 22.18 ou superior. Não é preciso executar `npm install` nem compilar o projeto para usá-lo.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

1. Deixe o terminal aberto. Acesse o [painel local](http://127.0.0.1:8318/) e cole a **chave de administrador local** exibida no terminal. No painel em inglês, clique em **Connect & discover**.
2. Selecione `demo:echo` e envie `Olá`. O resultado esperado é `[Demo: demo] Echo: Olá`. O teste não consome créditos.
3. Em **Application keys**, selecione `demo:echo` e crie uma chave de aplicativo. Copie a chave assim que aparecer: ela só dá acesso a esse modelo e deixa de funcionar quando expira, é revogada ou o serviço reinicia.

<details>
<summary>Ver o painel com dados simulados</summary>

![Ver o painel com dados simulados](../images/dashboard-preview.png)

</details>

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
