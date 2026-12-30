# ollama-usage

Paseo 사용량 목록에 Ollama Cloud의 5시간 세션 창과 7일 주간 창을, Ollama가 알려주는 리셋 시각과 함께 표시합니다.

```
Session   8.7% used · resets 12-02 04:00Z
Weekly   15.1% used · resets 12-07 00:00Z
```

English: [README.en.md](README.en.md)

## 동작 방식

Paseo 사용량 소스입니다. 갱신할 때마다 환경변수 `OLLAMA_API_KEY`를 우선 확인하고, 없을 때만 OpenCode의 `~/.local/share/opencode/auth.json`(또는 `$XDG_DATA_HOME/opencode/auth.json`)에서 Ollama Cloud API 키를 읽어 `GET https://ollama.com/api/balance`를 호출합니다. 키는 저장하거나 로깅하거나 반환하지 않고, 계정 식별에는 해시만 씁니다. Paseo는 사용량 리포트를 5분 캐시합니다.

크레딧 플랜(월 USD 한도)에는 세션·주간 창이 없으므로, 그때는 남은 포함 크레딧을 대신 표시합니다.

## 설치

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
paseo plugin install "$PWD/paseo-plugins/ollama-usage"
```

Paseo 0.11 이상과 `OLLAMA_API_KEY` 환경변수 또는 OpenCode에 등록된 Ollama Cloud 로그인이 필요합니다.

## 참고

- `GET ollama.com/api/balance`는 <https://docs.ollama.com/api/balance>에 문서화되어 있습니다.
- 로컬 모델은 두 창에 포함되지 않습니다.
