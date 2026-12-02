# paseo-plugins

[Paseo](https://paseo.sh) 플러그인 모음입니다. 폴더 하나가 플러그인 하나이고, 각 폴더는 자체 manifest·`package.json`·README·CHANGELOG·라이선스 사본을 갖춘 독립 플러그인입니다.

English: [README.en.md](README.en.md)

| 플러그인 | 버전 | 요구 사항 |
| --- | --- | --- |
| [`hermes-sessions`](hermes-sessions) | 0.1.0 | Paseo >= 0.17.3 |
| [`ollama-usage`](ollama-usage) | 0.1.0 | Paseo >= 0.11.0 |

## hermes-sessions — 0.1.0

Hermes 게이트웨이의 Discord·Telegram 대화를 Paseo 안에서 읽기 전용으로 열람합니다. 출처 필터(전체·디스코드·텔레그램), 제목, 마지막 활동, 메시지 수를 보여줍니다. 아무 대화나 **이어가기**로 새 Paseo 에이전트의 시드로 넘길 수 있고, 추가 입력 없이 그 에이전트가 바로 열립니다.

데몬 머신에 Hermes 게이트웨이 대화 DB(`$HERMES_HOME/state.db`)가 있어야 합니다. 자세한 내용은 [`hermes-sessions/README.md`](hermes-sessions/README.md)와 [`design.md`](hermes-sessions/design.md)에 있습니다.

```bash
paseo plugin install "$PWD/paseo-plugins/hermes-sessions"
```

## ollama-usage — 0.1.0

Paseo 사용량 목록에 Ollama Cloud를 추가합니다. 5시간 세션 창과 7일 주간 창의 사용률을, Ollama가 알려주는 리셋 시각과 함께 표시합니다. 두 창이 없는 크레딧 플랜에서는 남은 포함 크레딧을 대신 보여줍니다.

OpenCode가 `auth.json`에 저장한 Ollama Cloud API 키를 읽어 `ollama.com/api/balance`를 호출하며, 키는 저장하거나 반환하지 않습니다. Paseo는 사용량 리포트를 5분 캐시합니다. 자세한 내용은 [`ollama-usage/README.md`](ollama-usage/README.md)에 있습니다.

```bash
paseo plugin install "$PWD/paseo-plugins/ollama-usage"
```

## 설치

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
```

그다음 원하는 플러그인의 명령으로 설치합니다. 디렉터리 설치는 워킹카피를 그대로 쓰므로, `git pull` 후 `paseo plugin reload <id>`로 변경을 반영합니다.

## 플러그인 추가

`plugin-id/` 폴더를 `paseo plugin init`(또는 직접)으로 만들고, 그 안에서 `npm run typecheck`가 통과하는지 확인한 뒤 CHANGELOG 항목과 LICENSE 사본을 넣고 위 표에 행을 추가합니다.

## 라이선스

Apache-2.0. [LICENSE](LICENSE) 참고.
