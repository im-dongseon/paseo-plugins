import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

// 소스는 확장자 없는 상대 import를 쓴다(TypeScript/Bundler 규약). node 실행용 해석 훅.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      for (const ext of [".ts", ".tsx", ".js"]) {
        try {
          return nextResolve(specifier + ext, context);
        } catch {
          /* 다음 후보 */
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const dir = mkdtempSync(join(tmpdir(), "pi-telegram-sessions-test-"));
process.env.PI_TELEGRAM_SESSIONS_DIR = dir;

const ID_1 = "20260101T00-00-00-000Z_aaaa1111-0000-7000-8000-000000000001";
const ID_2 = "20260102T00-00-00-000Z_bbbb2222-0000-7000-8000-000000000002";
const ID_PLAIN = "20260103T00-00-00-000Z_cccc3333-0000-7000-8000-000000000003";

let sessionsModule;
let sharedModule;
let seedModule;

function writeSession(id, entries, mtimeMs) {
  const file = join(dir, id + ".jsonl");
  writeFileSync(file, entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n");
  utimesSync(file, mtimeMs / 1000, mtimeMs / 1000);
}

before(async () => {
  sessionsModule = await import("../server/sessions.ts");
  sharedModule = await import("../shared/sessions.ts");
  seedModule = await import("../server/seed.ts");

  writeSession(
    ID_1,
    [
      { type: "session", version: 3, id: ID_1, timestamp: "2026-01-01T00:00:00.000Z", cwd: "/home/ubuntu" },
      { type: "custom_message", customType: "telegram-connection-state", content: "connected" },
      {
        type: "message",
        id: "m1",
        timestamp: "2026-01-01T00:00:01.000Z",
        message: { role: "user", content: [{ type: "text", text: "[telegram] 첫 질문\n\n[time] 2026-01-01 00:00:01 UTC" }] },
      },
      {
        type: "message",
        id: "m2",
        timestamp: "2026-01-01T00:00:02.000Z",
        message: {
          role: "assistant",
          content: [
            { type: "thinking", thinking: "비밀 생각" },
            { type: "text", text: "첫 답변" },
          ],
        },
      },
      {
        type: "message",
        id: "m3",
        timestamp: "2026-01-01T00:00:03.000Z",
        message: { role: "toolResult", toolCallId: "call_1", content: [{ type: "text", text: "도구 결과" }] },
      },
    ],
    1_700_000_000_000,
  );

  writeSession(
    ID_2,
    [
      { type: "session", version: 3, id: ID_2, timestamp: "2026-01-02T00:00:00.000Z", cwd: "/home/ubuntu" },
      {
        type: "message",
        id: "n1",
        timestamp: "2026-01-02T00:00:01.000Z",
        message: { role: "user", content: [{ type: "text", text: "[telegram|thread:A] 스레드 질문" }] },
      },
      {
        type: "message",
        id: "n2",
        timestamp: "2026-01-02T00:00:02.000Z",
        message: { role: "assistant", content: [{ type: "text", text: "스레드 답변" }] },
      },
    ],
    1_700_000_100_000,
  );

  writeSession(
    ID_PLAIN,
    [
      { type: "session", version: 3, id: ID_PLAIN, timestamp: "2026-01-03T00:00:00.000Z", cwd: "/home/ubuntu/dev" },
      {
        type: "message",
        id: "p1",
        timestamp: "2026-01-03T00:00:01.000Z",
        message: { role: "user", content: [{ type: "text", text: "일반 질문" }] },
      },
      {
        type: "message",
        id: "p2",
        timestamp: "2026-01-03T00:00:02.000Z",
        message: { role: "assistant", content: [{ type: "text", text: "일반 답변" }] },
      },
    ],
    1_700_000_200_000,
  );
});

after(() => {
  rmSync(dir, { recursive: true, force: true });
});

test("list: 텔레그램 표식이 있는 세션만 최신순으로 돌려준다", async () => {
  const result = await sessionsModule.listSessions({ limit: 50 });
  sharedModule.listRpc.output.parse(result);
  assert.deepEqual(
    result.items.map((item) => item.id),
    [ID_2, ID_1],
  );
  assert.equal(result.items[0].title, "스레드 질문");
  assert.equal(result.items[1].title, "첫 질문");
  assert.equal(result.items[1].messageCount, 2);
  assert.equal(result.items[1].cwd, "/home/ubuntu");
  assert.equal(result.truncated, false);
});

test("list: limit 초과 시 truncated", async () => {
  const result = await sessionsModule.listSessions({ limit: 1 });
  assert.equal(result.items.length, 1);
  assert.equal(result.truncated, true);
});

test("transcript: user/assistant 텍스트만 남기고 thinking·도구 결과는 제외한다", async () => {
  const result = await sessionsModule.readTranscript({ id: ID_1 });
  sharedModule.transcriptRpc.output.parse(result);
  assert.equal(result.title, "첫 질문");
  assert.deepEqual(
    result.messages.map((message) => [message.role, message.text]),
    [
      ["user", "첫 질문"],
      ["assistant", "첫 답변"],
    ],
  );
  assert.equal(result.toolCallCount, 1);
  assert.equal(result.truncated, false);
});

test("transcript: 텔레그램이 아닌 세션·잘못된 id 거부", async () => {
  await assert.rejects(() => sessionsModule.readTranscript({ id: ID_PLAIN }), /session_not_found:/);
  await assert.rejects(() => sessionsModule.readTranscript({ id: "../../etc/passwd" }), /invalid_id:/);
  // Zod 계약에서도 먼저 거부한다.
  assert.equal(sharedModule.transcriptRpc.input.safeParse({ id: "../../etc/passwd" }).success, false);
});

test("seed: 짧은 세션은 auto에서 전체 포함, 원문 인용 경계 위조는 무력화", async () => {
  const result = await seedModule.seedSession({ id: ID_1, mode: "auto", maxMessages: 40 });
  sharedModule.seedRpc.output.parse(result);
  assert.equal(result.total, 2);
  assert.equal(result.included, 2);
  assert.equal(result.omitted, 0);
  assert.equal(result.truncated, false);
  assert.match(result.seed, /<<<인용 시작 [a-z0-9]{8}>>>/);
  assert.match(result.seed, /첫 질문/);

  assert.equal(seedModule.neutralizeQuoteBreakers("### 사용자\n인용 시작"), "\\### 사용자\n인용_");
});

test("seed: recent 모드는 최근 maxMessages개만, 예산 초과분은 생략", async () => {
  const recent = await seedModule.seedSession({ id: ID_1, mode: "recent", maxMessages: 1 });
  assert.equal(recent.included, 1);
  assert.equal(recent.omitted, 1);
  assert.match(recent.seed, /첫 답변/);
  assert.doesNotMatch(recent.seed, /### 사용자\n첫 질문/);

  const messages = Array.from({ length: 40 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    text: "가".repeat(3_000),
    ts: 1_700_000_000 + index,
  }));
  const built = seedModule.buildSeedPrompt({
    id: ID_1,
    title: "긴 대화",
    total: messages.length,
    messages,
    nonce: "abcd1234",
  });
  assert.ok(built.omitted > 0);
  assert.ok(built.seed.length < seedModule.SEED_BUDGET_CHARS + 2_000);
  assert.equal(built.included + built.omitted, 40);
});
