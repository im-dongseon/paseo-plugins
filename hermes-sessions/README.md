# Hermes 세션 (Paseo 플러그인)

버전 `0.1.0` · 요구 Paseo `>=0.17.3`

English: [README.en.md](README.en.md)

Paseo UI에서 Hermes의 **Discord·Telegram 게이트웨이 대화를 읽기 전용으로 열람**하고, 그 기록을 새 세션의 첫 프롬프트로 넘겨 대화를 이어가는 플러그인입니다.

- 사이드바 상단에 `Hermes 세션` 항목 → 목록/전문 화면
- 출처 필터(전체·디스코드·텔레그램), 제목·마지막 활동·메시지 수 표시
- 전문 화면의 **이 대화 이어가기**: 기록을 시드로 감싸 새 Paseo 에이전트를 만들고 즉시 연다. provider·작업 디렉터리는 자동으로 해석되므로 입력 없이 한 번에 만들어진다(바꿀 때만 `고급 설정`).
- 설계: [design.md](design.md) · 이슈: [#80](https://github.com/im-dongseon/homelab/issues/80)

## 설치

```bash
cd ~/dev/paseo-plugins/hermes-sessions
npm install                     # typecheck·테스트용 devDependencies
npm run typecheck

paseo plugin install "$PWD"     # 디렉터리 설치(워킹카피가 곧 설치본)
paseo plugin ls                # STATUS=running 확인
```

이미 설치돼 있으면 경로를 유지한 채 소스만 고치고 다음으로 반영합니다.

```bash
paseo plugin reload paseo-hermes-sessions
```

## 검증

```bash
npm run typecheck
node --test tests/              # 픽스처 SQLite + 실 state.db 스모크
```

테스트는 임시 SQLite 픽스처를 만들어 목록·전문·시드 규칙을 확인하고, 마지막에 `~/.hermes/state.db`를 읽기 전용으로 한 번 조회합니다.

## 동작 방식

- 데이터: `$HERMES_HOME/state.db`(`~/.hermes`) + `profiles/*/state.db`. `sqlite3 -readonly -json` 을 **절대경로**로 실행하며 원본에 쓰지 않는다
- `sqlite3 -json` 은 0x00–0x1F 제어문자를 `\uXXXX` 로 내보내면서 역슬래시를 누락한다 → 텍스트 컬럼은 `hex()` 로 받아 UTF-8 복원
- 값 보간 전 Zod 계약 + 서버 측 정규식 재검증(2중). sqlite3 CLI에는 바인드 파라미터가 없다
- 시드: `auto`(40개 이하 전체, 초과 시 최근 40개) / `recent` / `full`. 메시지당 4,000자·전체 60,000자 예산. 인용 경계는 호출마다 다른 nonce를 쓰고, 본문의 경계 문자열과 `### ` 줄은 무력화한다

## 한계

- Paseo에서 게이트웨이 세션을 **직접 이어받지는 못한다**(ACP `session/load`·`resume`·`fork` 모두 Hermes 런타임 가드가 거부). "이어가기"는 기록을 옮겨 새 세션을 여는 방식이다
- 원본 세션의 모델·도구 상태·압축 요약은 복사되지 않는다
- 프로필이 여러 개면 목록에 프로필 라벨이 붙는다

## 제거

```bash
paseo plugin remove paseo-hermes-sessions
```

저장 설정은 없으므로 제거로 잃는 데이터는 없다.
