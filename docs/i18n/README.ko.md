# LocalAgentKit

[English](../../README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md)

**쓰던 앱에서 내 컴퓨터의 모델에 연결하세요.** OpenAI 호환 텍스트 API를 설정할 수 있는 앱에는 로컬 주소를 입력하고, 직접 만든 Node.js 앱에서는 SDK 함수를 호출하세요. 모델을 내려받기 전에 모의 응답으로 연결부터 확인할 수 있습니다. 지정한 모델을 사용할 수 없으면 다른 공급자로 보내지 않고 오류를 반환합니다.

[게이트웨이 실행](#gateway) · [SDK 연결](#sdk) · [연동 예제](../examples.md) · [호환성](../compatibility.md) · [자주 묻는 질문](../faq.md) · [다운로드](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1)

> **v0.6.1-alpha.1 · Alpha** · 기본 모델 `demo:echo`는 입력을 그대로 돌려주는 테스트용 모델입니다. AI 추론을 수행하지 않으며 WorkBuddy·Codex 등 구독 계정을 통한 생성도 비활성화되어 있습니다.

<img src="../images/hero.svg" alt="로컬 API와 내장형 SDK의 두 가지 연결 방식" width="760">

## 어떤 방식으로 연결할까요?

| 사용 상황 | 방식 | 내 앱에서 할 일 |
| --- | --- | --- |
| 기존 채팅 앱의 연결을 시험할 때 | HTTP 게이트웨이 | OpenAI 호환 주소, 앱 키, 모델 ID 입력 |
| 직접 만든 글쓰기 도구에서 텍스트를 요청할 때 | 내장형 SDK | 신뢰할 수 있는 Node.js 백엔드에서 함수 호출 |

특정 앱과의 호환성을 검증했다는 뜻이 아니라 연동 방식을 고르기 위한 예시입니다. SDK를 쓰면 LocalAgentKit HTTP 서버는 필요 없지만 실제 모델의 추론 서버는 별개이며 이용자의 인증·권한 관리는 호스트 앱이 담당합니다.

<a id="gateway"></a>

## 첫 응답 받기

Node.js 22.18 이상이 필요합니다. Git을 사용한다면 아래처럼 시작하세요. 별도 패키지 설치나 빌드는 필요 없습니다.

```sh
git clone https://github.com/changanchang/LocalAgentKit.git
cd LocalAgentKit
npm start
```

Git 없이 시작하려면 릴리스의 [**Source code**](https://github.com/changanchang/LocalAgentKit/releases/tag/v0.6.1-alpha.1) 압축 파일을 풀고 macOS에서는 `start.command`, Windows에서는 `start.bat`, Linux에서는 `./start.sh`를 실행하세요. 설치 프로그램이 아니라 실행 스크립트입니다.

1. 터미널을 열어 둔 채 브라우저에서 **http://127.0.0.1:8318/** 에 접속하세요. 터미널에 표시된 관리자 키를 대시보드에 입력해 연결합니다. 이 키를 다른 앱에 제공하지 마세요.
2. 모의 모델 `demo:echo`를 선택하고 다음 메시지를 보내세요: **`안녕하세요`**

예상 응답: **`[Demo: demo] Echo: 안녕하세요`**. 입력을 그대로 돌려주는 테스트이므로 실제 추론이나 구독 할당량 소모는 없습니다.

![모의 데이터로 연결을 확인하는 과정](../images/quickstart.gif)

[실제 대시보드 화면 보기 (모의 데이터)](../images/dashboard-preview.png)

<a id="sdk"></a>

## 내 백엔드에 SDK 넣기

[SDK 설치 및 코드 예제](../sdk.md)

자신의 백엔드 프로젝트 디렉터리에서 공개 패키지를 설치합니다(전역 설치 불필요):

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

## 내 앱 연결하기

대시보드의 앱 키 설정에서 `demo:echo`를 선택한 뒤 **Create app key**를 눌러 키를 발급하세요. 키는 한 번만 표시됩니다. 신뢰하는 로컬 앱에 다음 값을 입력합니다.

| 항목 | 값 |
| --- | --- |
| Base URL | `http://127.0.0.1:8318/v1` |
| API Key | 방금 발급한 앱 키. 관리자 키나 외부 제공업체의 키가 아닙니다 |
| Model ID | `demo:echo` (앱 키에 지정한 모델과 정확히 일치해야 합니다) |

두 번째 터미널(Bash 또는 zsh)에서도 테스트할 수 있습니다. 안내가 나오면 앱 키를 붙여 넣으세요. 입력한 키는 화면에 표시되지 않습니다.

```sh
{
  printf '앱 키: '
  IFS= read -rs LAK_KEY; printf '\n'
  printf 'Authorization: Bearer %s\n' "$LAK_KEY" | curl -fsS -H @- http://127.0.0.1:8318/v1/chat/completions \
    -H 'Content-Type: application/json' \
    -d '{"model":"demo:echo","messages":[{"role":"user","content":"안녕하세요"}]}'
  unset LAK_KEY
}
```

응답 JSON의 `choices[0].message.content`에서 텍스트를 확인하세요. 앱 키의 기본 유효기간은 24시간입니다. 키별 동시 요청 수와 호출 횟수를 제한할 수 있고, 키를 폐기하면 해당 키로 진행 중인 생성도 중단됩니다. 게이트웨이를 재시작하면 기존 앱 키는 모두 무효화됩니다.

## 지금 사용할 수 있는 기능

23개 후보에 대한 검색은 PATH에서 실행 파일 이름만 확인합니다. CLI를 실행하거나 계정 권한·잔액을 조회하지 않으며, 실제 호출 가능한 모델 수를 뜻하지 않습니다.

일반 텍스트 Chat Completions, 상태를 저장하지 않는 Responses, SSE 스트리밍, 모델 목록과 모델 단위 접근 제어를 지원합니다. 도구 호출, 구조화된 출력, 이미지, 파일, 임베딩은 아직 지원하지 않습니다.

Ollama는 서버의 클라우드 기능이 꺼져 있는지 확인합니다. llama.cpp와 실험 단계의 MLX-LM server v2는 신뢰할 수 있는 단일 모델 로컬 서버인지 운영자가 확인해야 합니다. 세 어댑터 모두 모의 서버로 프로토콜을 검증했으며 실제 모델을 탑재한 하드웨어 검증은 아직 남아 있습니다. 기본값은 모두 비활성 상태이며 자동 다운로드나 다른 모델로의 대체 호출은 없습니다.

## 문제 해결

- 포트를 이미 사용 중이라면 `npm start -- --port 8319`로 시작한 뒤 대시보드 주소와 앱의 Base URL을 함께 바꾸세요.
- 401 오류 또는 모델 접근 거부: 키가 만료·폐기되었거나 게이트웨이를 재시작했다면 새로 발급하세요. 콜론 앞의 출처 이름까지 모델 ID가 일치하는지 확인하세요.
- 게이트웨이를 인터넷에 공개하지 마세요. 게이트웨이는 요청 본문을 영구 저장하지 않지만, 실제 추론 서버의 로그 설정은 별도로 확인해야 합니다.

현재 대시보드 언어는 중국어와 영어이며 한국어는 문서 번역입니다.

[상세 사용법](../usage.md) · [후보별 검증 상태](../provider-matrix.md) · [로드맵](../roadmap.md) · [보안 및 비공개 제보](../../SECURITY.md) · [기여 안내](../../CONTRIBUTING.md) · [Apache-2.0 라이선스](../../LICENSE)
