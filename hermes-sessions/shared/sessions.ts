import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** 게이트웨이 세션 id 형식: 예) 20261125_204139_c773a92b */
export const SESSION_ID_PATTERN = "^[A-Za-z0-9_-]{8,128}$";
/** 프로필 이름: default 또는 디렉토리명 */
export const PROFILE_PATTERN = "^[A-Za-z0-9_-]{1,64}$";

export const SOURCES = ["discord", "telegram"] as const;
export const SEED_MODES = ["auto", "full", "recent"] as const;

/** RPC 에러 메시지는 이 접두 형식으로만 코드를 싣는다(클라이언트 매핑의 단일 출처). */
export const FAILURE_PREFIX = /^(sqlite3_not_found|db_missing|db_locked|db_corrupt|timeout|query_failed|session_not_found):/;
export function failureCodeOf(message: string): string | null {
  const matched = FAILURE_PREFIX.exec(message);
  return matched ? matched[1] : null;
}

const sessionId = z.string().regex(new RegExp(SESSION_ID_PATTERN));
const profileName = z.string().regex(new RegExp(PROFILE_PATTERN));

export const listSessionsRpc = defineRpc({
  name: "hermes.sessions.list",
  input: z.object({
    source: z.enum(["all", "discord", "telegram"]).default("all"),
    limit: z.number().int().min(1).max(200).default(50),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        profile: z.string(),
        source: z.enum(SOURCES),
        title: z.string(),
        messageCount: z.number(),
        lastActive: z.number().nullable(),
        cwd: z.string().nullable(),
      }),
    ),
    truncated: z.boolean(),
    profiles: z.array(
      z.object({
        profile: z.string(),
        ok: z.boolean(),
        error: z.string().nullable(),
      }),
    ),
  }),
});

export const transcriptRpc = defineRpc({
  name: "hermes.sessions.transcript",
  input: z.object({
    id: sessionId,
    profile: profileName,
  }),
  output: z.object({
    id: z.string(),
    profile: z.string(),
    source: z.enum(SOURCES),
    title: z.string(),
    messages: z.array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string(),
        ts: z.number(),
      }),
    ),
    toolCallCount: z.number(),
    truncated: z.boolean(),
  }),
});

export const seedRpc = defineRpc({
  name: "hermes.sessions.seed",
  input: z.object({
    id: sessionId,
    profile: profileName,
    mode: z.enum(SEED_MODES).default("auto"),
    maxMessages: z.number().int().min(1).max(200).default(40),
  }),
  output: z.object({
    seed: z.string(),
    included: z.number(),
    total: z.number(),
    truncated: z.boolean(),
    omitted: z.number(),
  }),
});
