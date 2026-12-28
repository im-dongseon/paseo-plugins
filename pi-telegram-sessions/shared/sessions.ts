import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** 세션 파일명 stem. 예) 2026-12-24T08-16-24-663Z_01a2a71f-6e56-7377-80b2-15236eac6a3b */
export const SESSION_ID_PATTERN = "^[A-Za-z0-9_-]{8,160}$";

export const SEED_MODES = ["auto", "full", "recent"] as const;

/** RPC 에러 메시지는 이 접두 형식으로만 코드를 싣는다(클라이언트 매핑의 단일 출처). */
export const FAILURE_PREFIX = /^(dir_missing|invalid_id|session_not_found|query_failed):/;
export function failureCodeOf(message: string): string | null {
  const matched = FAILURE_PREFIX.exec(message);
  return matched ? matched[1] : null;
}

const sessionId = z.string().regex(new RegExp(SESSION_ID_PATTERN));

export const listRpc = defineRpc({
  name: "pi.telegram.list",
  input: z.object({
    limit: z.number().int().min(1).max(200).default(50),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        messageCount: z.number(),
        lastActive: z.number().nullable(),
        cwd: z.string().nullable(),
      }),
    ),
    truncated: z.boolean(),
  }),
});

export const transcriptRpc = defineRpc({
  name: "pi.telegram.transcript",
  input: z.object({
    id: sessionId,
  }),
  output: z.object({
    id: z.string(),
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
  name: "pi.telegram.seed",
  input: z.object({
    id: sessionId,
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
