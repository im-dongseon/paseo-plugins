# pi-telegram-sessions

pi Telegram 봇의 대화 세션을 Paseo 안에서 읽기 전용으로 열람하고, 선택한 대화를 새 Paseo 에이전트의 첫 프롬프트로 이어갑니다.

English: [README.en.md](README.en.md)

## 동작 방식

- 원천: `~/.pi/agent/sessions/--home-ubuntu--/*.jsonl` (pi 텔레그램 봇의 세션 저장소). `PI_TELEGRAM_SESSIONS_DIR`로 다른 디렉터리를 지정할 수 있습니다.
- 텔레그램 표식(`[telegram]` 사용자 메시지 또는 `telegram-*` 커스텀 메시지)이 있는 파일만 표시합니다.
- 세션 목록은 날짜별로 묶어 제목, 메시지 수, 마지막 활동 시각을 보여줍니다.
- 대화 화면은 user·assistant 텍스트만 표시하고(thinking·도구 결과 제외) 메시지 시각을 함께 보여줍니다. assistant 답변은 Markdown으로 렌더링합니다.
- **이 대화 이어가기**는 대화를 인용 블록으로 감싼 시드 프롬프트로 새 에이전트를 만듭니다. 기본값은 provider `pi`, 모델 `ollama-cloud/deepseek-v4.1-flash:1214`, 작업 디렉터리 `/home/ubuntu/scratch/pi`이며 고급 설정에서 바꿀 수 있습니다.
- 대화 전체 또는 시드를 클립보드로 복사할 수 있습니다.

## 설치

```bash
git clone https://github.com/im-dongseon/paseo-plugins.git
paseo plugin install "$PWD/paseo-plugins/pi-telegram-sessions"
```

Paseo 0.18.2 이상이 필요합니다.

## 권한과 한계

- 서버 코드는 위 세션 디렉터리의 `.jsonl` 파일만 읽습니다. 세션 id는 파일명 stem과 1:1이며 정규식으로 검증합니다.
- 읽은 내용은 로컬 Paseo 데몬 안에서만 쓰이고 외부로 전송하지 않습니다.
- 세션 파일의 수정·삭제나 실시간 구독은 지원하지 않습니다.
