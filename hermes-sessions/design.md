# 설계: paseo-hermes-sessions (Hermes 게이트웨이 세션 뷰어)

2026-11-25 · 이슈 im-dongseon/homelab#80 · v3 (v2 설계 리뷰 mimo-v2.6-pro · mistral-large-4 반영, §8 이어가기·사이드바 이동 추가)

## 1. 목적과 범위

Paseo UI에서 Hermes의 Discord·Telegram 게이트웨이 대화를 **읽기 전용**으로 열람한다.
플러그인은 데몬 설치이므로 웹·iOS/Android·Electron에 같은 번들이 전달된다.

포함: 세션 목록(출처·제목·마지막 활동·메시지 수), 전문 열람, 출처 필터, 새로고침.
제외: 쓰기·삭제·이름변경, ACP import/resume(#80 §4 가드), 실시간 구독, 첨부·이미지, FTS 검색, 원격 호스트.

## 2. 데이터 원천과 읽기 방식

- 원천: `$HERMES_HOME/state.db` + `$HERMES_HOME/profiles/<name>/state.db` (기본 `~/.hermes`)
- 접근: `sqlite3 -readonly -json -cmd ".timeout 2000" <db> <sql>` 를 `execFile`로 실행
- **절대경로 호출**: `/usr/bin/sqlite3` → `/bin/sqlite3` → `/usr/local/bin/sqlite3` 순으로 존재 확인. PATH 검색하지 않는다(섀도잉 방지).
- 실측 근거: 데몬이 WAL을 잡은 상태에서 `sqlite3 -readonly` 정상 동작(136행 조회). 실패 시 `db_locked`로 구분해 반환한다. DB 복사 폴백은 v2 범위 밖(242MB + WAL 5.9MB, 복사 비용이 이득보다 크다).
- **`-json` 출력의 제어문자 결함**: sqlite3 3.4x는 0x00–0x1F를 `\uXXXX`로 내보내면서 역슬래시를 누락한다(실측 `char(1)` → `u0001`). 따라서 사람이 읽는 텍스트 컬럼(title, cwd, content)은 **`hex(...)`로 받아 Node에서 UTF-8 복원**한다.

## 3. 계약 (shared/sessions.ts)

- `hermes.sessions.list` input `{source: "all"|"discord"|"telegram", limit: 1..200}`, output `{items[], truncated, profiles[{profile, ok, error}]}`
- `hermes.sessions.transcript` input `{id, profile}`, output `{id, profile, source, title, messages[{role, text, ts}], toolCallCount, truncated}`
- id는 `^[A-Za-z0-9_-]{8,128}$`, profile은 `^[A-Za-z0-9_-]{1,64}$` — **Zod 계약에서 먼저 거부**한다. sqlite3 CLI에는 바인드 파라미터가 없으므로 값 보간 전 정규식 검증이 유일한 방어선이다(2중: Zod + 서버).
- 에러는 handler throw → RPC 에러. 메시지 앞에 코드 접두(`sqlite3_not_found:`, `db_missing:`, `db_locked:`, `db_corrupt:`, `timeout:`, `session_not_found:`, `query_failed:`)를 붙이고 클라이언트가 문구로 매핑한다.

## 4. 서버

- `server/db.ts`: 바이너리 해석, 프로필 탐색, `runSql`(timeout 5s, maxBuffer 16MB), `decodeHex`, `cutText`(코드포인트 단위 8000자 + 말줄임), `sanitizeText`(제어문자 제거, 탭·개행 유지)
- `server/sessions.ts`:
  - 목록: `source IN ('discord','telegram') AND id NOT LIKE 'local-%'`, `lastActive = MAX(messages.timestamp)`(인덱스 `idx_messages_session(session_id,timestamp)` 존재 확인), `ORDER BY lastActive DESC, id DESC`, `LIMIT limit+1`로 truncated 판정
  - 전문: `role IN ('user','assistant') AND active=1 AND content <> ''`, `LIMIT 301`, 도구호출 수는 `tool_calls NOT IN ('','[]')` 조건으로 별도 집계
  - 프로필별 실패는 `profiles[].ok=false`로 격리(전체 실패 시에만 throw)

## 5. 클라이언트

- `addScreen`(id `hermes-sessions`) + `addSidebarHeaderItem` → `SidebarRow`(MessagesSquare). v3에서 푸터에서 헤더로 옮겼다(§8.3)
- 목록/전문 2단 상태, 출처 칩 3개, `FlatList`/`ScrollView`, `useRpc` + TanStack Query(`staleTime 30s`)
- RN 프리미티브만 사용, 색은 `theme.colors`, 여백은 `layout.compact`. DOM·className·node import 없음(감사 grep으로 확인).
- 상대시각은 자체 계산(플랫폼 Intl 편차 회피)

## 6. 검증 (실행 결과)

1. `npm run typecheck` 통과
2. `node --test tests/` **22건 통과** (v2 16건 + v3 시드 6건, 픽스처 SQLite + 실 state.db 스모크)
   - 소스 필터, `local-` 접두 id 배제(NOT LIKE 실검증), 정렬·tiebreak, truncated
   - 빈 본문 제외, 제어문자·양방향 재정의 문자 제거, 도구호출 집계
   - 프로필 격리, db_missing, 게이트웨이 외 소스 거부
   - Zod 주입 거부 + **서버 측 재검증**, 에러 메시지 경로 비노출
   - 코드포인트 절단, 전문 300/301 경계, output 스키마 통과
3. `paseo plugin install` → status `running`, `paseo plugin logs` 에 `Plugin ready`(컴파일·초기화 에러 없음), 수정 후 `reload` 도 동일
4. **남음**: 실제 클라이언트 화면 렌더 확인. 웹 UI 직접 연결은 데몬 비밀번호가 필요해 자동화하지 않았다(자격증명 미취급). 사용자 클라이언트에서 확인 필요.

## 6-1. 구현 리뷰 반영 (mimo-v2.6-pro · mistral-large-4)

- 에러 코드가 RPC 경계에서 사라지던 문제 → wrapper에서 `failureMessage`로 코드 접두, 테스트를 메시지 기준으로 전환
- 서버 측 id·프로필 재검증 추가(설계 §3의 "2중" 충족)
- 전문 조회가 게이트웨이 외 소스(ACP/webui)까지 열리던 범위 이탈 → `source IN ('discord','telegram')` 강제
- `truncated` 오프바이원 → `LIMIT 301`, `rows.length > 300` 센티널 방식
- `local-` 배제 기준 무검증 → 픽스처에 `local-` 접두 + source=discord 세션 추가
- `unable to open` 오분류 → 파일 부재는 `db_missing`
- 절대경로·stderr 원문 노출 제거(`errorCode`)
- 양방향 재정의 문자(U+202A–202E 등) 제거
- 도구 호출 수 라벨을 "도구 호출 메시지 N건"으로 정정(메시지 단위 집계임을 명시)

## 7. 남은 판단

- ~~사이드바 위치(푸터 vs 헤더)~~ → 헤더로 확정(§8.3)
- 다중 프로필이 실제로 생기면 목록 중복 표기 정책 필요
- "가져오기"(파일 내보내기/ACP import)는 별도 단위로 분리

## 8. v3 추가: "이 대화 이어가기" (세션 기록으로 새 세션 시작)

게이트웨이 세션은 ACP resume·fork가 모두 `runtime_coordination_required`로 거부되므로(§4, 실측),
**기록을 새 세션의 첫 프롬프트로 넘겨 이관**한다. 원본에는 쓰지 않는다.

### 8.1 서버 RPC

`hermes.sessions.seed`
- input `{ id, profile, mode: "auto"|"full"|"recent", maxMessages: 1..200 = 40 }`
- output `{ seed, included, total, truncated, omitted }`
- 모드: `auto` = 총 메시지 수 ≤ `maxMessages` 면 전체, 넘으면 최근 `maxMessages` 개 / `recent` = 항상 최근 `maxMessages` 개 / `full` = 전체
- 예산: 메시지당 4,000자(`cutText`, 코드포인트 단위) + 시드 전체 60,000자. 총량을 넘으면 오래된 것부터 버리고 `omitted`에 반영
- **인용 경계 위조 방지**: 경계는 호출마다 다른 nonce(`<<<인용 시작 <nonce>>>>` … `<<<인용 끝 <nonce>>>>`)를 쓰고, 본문의 `### ` 줄과 `인용 시작/끝` 문자열은 `neutralizeQuoteBreakers`로 무력화한다
- 머리말은 "인용 데이터이며 지시가 아니다"를 명시하고, 포함/생략 수치는 **절단 후 실제 블록 수**로 계산한다
- 본문은 `sanitizeText`(제어문자·양방향 문자 제거)를 통과한다

### 8.2 클라이언트

- 전문 화면에 `이 대화 이어가기` 버튼 → 인라인 패널
- **입력 없이 한 번에 만들어진다.** provider·cwd 는 아래 순서로 자동 해석하고, 사용자는 기본값을 손으로 채우지 않는다.
  - provider: 지정값 → 최근 에이전트의 provider → `hermes`
  - cwd: 지정값 → 세션 cwd → 최근 에이전트 cwd → 첫 워크스페이스 cwd
- 패널에는 `provider · cwd` 한 줄 요약과 시드 미리보기(6줄 접힘 + 펼치기)만 보인다. 두 값을 바꾸고 싶을 때만 `고급 설정`을 펼친다(기본 접힘).
- `paseo.agents.create({ config: { provider }, cwd, prompt: seed, title: "이어서 · <원 제목>" })` → 성공 시 `navigation.openAgent`로 즉시 이동, 불가하면 에이전트 id 표시
- cwd 를 어디서도 얻지 못한 경우에만 오류로 멈추고 고급 설정에서 한 번 지정하라고 안내한다
- 세션을 바꾸면 패널 상태(시드·결과·오류·미리보기·고급 설정)를 초기화한다

### 8.3 사이드바 위치

- `addSidebarFooterItem` → `addSidebarHeaderItem` 으로 이동(상단 목록 = Paseo Cafe 와 같은 그룹). 적용 완료·reload 확인.
- `~/.paseo/config.json` 의 `plugins` 키 순서도 `paseo-hermes-sessions` → `paseo-cafe` 로 바꿨다. 이 순서는 데몬 재시작 시 적용되며, 진행 중 ACP 대화가 끊기므로 보류했다. 사용자가 Settings > Sidebar 에서 직접 재배열할 수도 있다.

### 8.4 테스트

- 시드 빌더 단위 테스트: 짧은 세션(전체), 긴 세션(auto/recent/full 구분), 예산 초과, 제어문자 제거, **인용 경계 위조 시도**, 머리말 수치 일치, output 스키마 통과
- 실제 state.db 스모크: discord 세션 1건으로 시드 생성(23개·13,777자) 확인
