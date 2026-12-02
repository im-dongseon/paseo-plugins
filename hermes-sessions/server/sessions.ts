import type { RpcInput } from "@getpaseo/plugin";
import { SESSION_ID_PATTERN, PROFILE_PATTERN, listSessionsRpc, transcriptRpc } from "../shared/sessions";
import { z } from "zod";
import {
  HermesDbError,
  type ProfileTarget,
  cutText,
  decodeHex,
  errorCode,
  failureMessage,
  profileTargets,
  resolveProfile,
  runSql,
  sanitizeText,
} from "./db";

const MAX_TRANSCRIPT_ROWS = 300;
const MAX_TRANSCRIPT_CHARS = 8000;
const GATEWAY_FILTER = "s.source IN ('discord','telegram')";

const idSchema = z.string().regex(new RegExp(SESSION_ID_PATTERN));
const profileSchema = z.string().regex(new RegExp(PROFILE_PATTERN));

/** Zod 계약을 통과한 값이라도 보간 전에 서버에서 한 번 더 검증한다(sqlite3 CLI에는 바인드가 없다). */
export function assertId(id: string): string {
  if (!idSchema.safeParse(id).success) {
    throw new HermesDbError("query_failed", "세션 id 형식이 올바르지 않습니다");
  }
  return id;
}

export function assertProfile(profile: string): string {
  if (!profileSchema.safeParse(profile).success) {
    throw new HermesDbError("query_failed", "프로필 이름 형식이 올바르지 않습니다");
  }
  return profile;
}

function sourceClause(source: "all" | "discord" | "telegram"): string {
  if (source === "all") return GATEWAY_FILTER;
  return source === "discord" ? "s.source = 'discord'" : "s.source = 'telegram'";
}

function listSql(source: "all" | "discord" | "telegram", limit: number): string {
  return [
    "SELECT s.id AS id, s.source AS source, hex(COALESCE(s.title,'')) AS titleHex,",
    "COALESCE(s.message_count,0) AS messageCount,",
    "COALESCE((SELECT MAX(m.timestamp) FROM messages m WHERE m.session_id = s.id), s.started_at) AS lastActive,",
    "hex(COALESCE(s.cwd,'')) AS cwdHex",
    "FROM sessions s",
    "WHERE " + sourceClause(source) + " AND s.id NOT LIKE 'local-%'",
    "ORDER BY lastActive DESC, s.id DESC",
    "LIMIT " + String(limit + 1),
  ].join(" ");
}

function toListRow(raw: Record<string, unknown>, target: ProfileTarget) {
  return {
    id: String(raw.id ?? ""),
    profile: target.profile,
    source: (raw.source === "telegram" ? "telegram" : "discord") as "discord" | "telegram",
    title: cutText(sanitizeText(decodeHex(raw.titleHex)), 200),
    messageCount: typeof raw.messageCount === "number" ? raw.messageCount : 0,
    lastActive: typeof raw.lastActive === "number" ? raw.lastActive : null,
    cwd: decodeHex(raw.cwdHex) || null,
  };
}

async function listSessionsImpl({ source, limit }: RpcInput<typeof listSessionsRpc>) {
  const targets = profileTargets();
  const profiles: { profile: string; ok: boolean; error: string | null }[] = [];
  const merged: ReturnType<typeof toListRow>[] = [];

  for (const target of targets) {
    try {
      const rows = await runSql(target.path, listSql(source, limit));
      for (const row of rows) merged.push(toListRow(row, target));
      profiles.push({ profile: target.profile, ok: true, error: null });
    } catch (error) {
      // stderr 원문·절대경로는 클라이언트로 보내지 않는다.
      profiles.push({ profile: target.profile, ok: false, error: errorCode(error) });
    }
  }

  if (merged.length === 0 && profiles.every((entry) => !entry.ok)) {
    throw new HermesDbError("query_failed", "모든 프로필의 state.db 조회에 실패했습니다");
  }

  merged.sort((a, b) => {
    const diff = (b.lastActive ?? 0) - (a.lastActive ?? 0);
    return diff !== 0 ? diff : b.id.localeCompare(a.id);
  });

  return {
    items: merged.slice(0, limit),
    truncated: merged.length > limit,
    profiles,
  };
}

async function readTranscriptImpl({ id, profile }: RpcInput<typeof transcriptRpc>) {
  const safeId = assertId(id);
  const safeProfile = assertProfile(profile);
  const target = resolveProfile(safeProfile);

  const meta = await runSql(
    target.path,
    "SELECT source AS source, hex(COALESCE(title,'')) AS titleHex FROM sessions s WHERE s.id = '" +
      safeId +
      "' AND " +
      GATEWAY_FILTER +
      " LIMIT 1",
  );
  const head = meta[0];
  if (!head) {
    throw new HermesDbError("session_not_found", "세션을 찾을 수 없습니다");
  }

  const rows = await runSql(
    target.path,
    [
      "SELECT role AS role, hex(COALESCE(content,'')) AS contentHex, timestamp AS ts FROM messages",
      "WHERE session_id = '" + safeId + "'",
      "AND role IN ('user','assistant') AND active = 1 AND COALESCE(content,'') <> ''",
      "ORDER BY timestamp ASC, id ASC",
      "LIMIT " + String(MAX_TRANSCRIPT_ROWS + 1),
    ].join(" "),
  );

  const counted = await runSql(
    target.path,
    [
      "SELECT COUNT(*) AS n FROM messages WHERE session_id = '" + safeId + "'",
      "AND tool_calls IS NOT NULL AND tool_calls <> '' AND tool_calls <> '[]'",
    ].join(" "),
  );

  const sliced = rows.slice(0, MAX_TRANSCRIPT_ROWS);
  const messages = sliced.map((row) => ({
    role: (row.role === "user" ? "user" : "assistant") as "user" | "assistant",
    text: cutText(sanitizeText(decodeHex(row.contentHex)), MAX_TRANSCRIPT_CHARS),
    ts: typeof row.ts === "number" ? row.ts : 0,
  }));

  return {
    id: safeId,
    profile: target.profile,
    source: (head.source === "telegram" ? "telegram" : "discord") as "discord" | "telegram",
    title: cutText(sanitizeText(decodeHex(head.titleHex)), 200),
    messages,
    toolCallCount: typeof counted[0]?.n === "number" ? (counted[0].n as number) : 0,
    truncated: rows.length > MAX_TRANSCRIPT_ROWS,
  };
}

/** RPC 경계: 예외 메시지에 실패 코드를 남겨 클라이언트가 문구로 매핑할 수 있게 한다. */
export async function listSessions(input: RpcInput<typeof listSessionsRpc>) {
  try {
    return await listSessionsImpl(input);
  } catch (error) {
    throw new Error(failureMessage(error));
  }
}

export async function readTranscript(input: RpcInput<typeof transcriptRpc>) {
  try {
    return await readTranscriptImpl(input);
  } catch (error) {
    throw new Error(failureMessage(error));
  }
}
