import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import { SESSION_ID_PATTERN, listRpc, transcriptRpc } from "../shared/sessions";

export const MAX_TRANSCRIPT_ROWS = 300;
export const MAX_TRANSCRIPT_CHARS = 8000;

export type FailureCode = "dir_missing" | "invalid_id" | "session_not_found" | "query_failed";

export class PiSessionError extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode, message: string) {
    super(message);
    this.name = "PiSessionError";
    this.code = code;
  }
}

/** RPC 경계에서 코드를 보존하기 위해 메시지 앞에 코드를 붙인다. */
export function failureMessage(error: unknown): string {
  if (error instanceof PiSessionError) return error.code + ": " + error.message;
  return "query_failed: " + (error instanceof Error ? error.message : String(error));
}

export type SessionMessage = { role: "user" | "assistant"; text: string; ts: number };

export type ParsedSession = {
  id: string;
  cwd: string | null;
  telegram: boolean;
  title: string;
  messages: SessionMessage[];
  toolCallCount: number;
};

/**
 * shortcut: pi 텔레그램 봇 cwd가 /home/ubuntu 고정이라 세션 디렉토리를 상수로 둔다,
 * 봇 cwd가 바뀌면 ~/.pi/agent/tmp/pi-telegram/runtime/state.json에서 유도할 것.
 */
export function sessionsDir(): string {
  return process.env.PI_TELEGRAM_SESSIONS_DIR || join(homedir(), ".pi", "agent", "sessions", "--home-ubuntu--");
}

/** 코드포인트 안전 절단. 한글이 깨지지 않도록 코드포인트 단위로 자른다. */
export function cutText(value: string, maxCodePoints = MAX_TRANSCRIPT_CHARS): string {
  if (value.length <= maxCodePoints) return value;
  let out = "";
  let count = 0;
  for (const char of value) {
    if (count >= maxCodePoints) return out + "…";
    out += char;
    count += 1;
  }
  return out;
}

/** 제어문자·양방향 재정의 문자 제거(탭·개행은 유지). */
export function sanitizeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, "")
    .replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g, "");
}

function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block): block is { type?: string; text?: string } => typeof block === "object" && block !== null)
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string)
    .join("\n");
}

/** `[telegram]` / `[telegram|thread:...]` 접두와 꼬리 `[time] ...` 제거. */
export function stripTelegramMarkers(text: string): string {
  return text
    .replace(/^\[telegram(?:\|[^\]]*)?\]\s*/, "")
    .replace(/\n\n\[time\][^\n]*$/, "")
    .trim();
}

export function parseSessionFile(filePath: string): ParsedSession {
  const id = basename(filePath).replace(/\.jsonl$/, "");
  let cwd: string | null = null;
  let telegram = false;
  const messages: SessionMessage[] = [];
  let toolCallCount = 0;

  const raw = readFileSync(filePath, "utf8");
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (entry.type === "session") {
      if (typeof entry.cwd === "string") cwd = entry.cwd;
      continue;
    }
    if (entry.type === "custom_message") {
      if (typeof entry.customType === "string" && entry.customType.startsWith("telegram-")) telegram = true;
      continue;
    }
    if (entry.type !== "message") continue;
    const message = (entry.message ?? {}) as Record<string, unknown>;
    const role = message.role;
    const ts =
      typeof entry.timestamp === "string" ? Math.floor(Date.parse(entry.timestamp) / 1000) || 0 : 0;
    if (role === "user") {
      const text = contentText(message.content);
      if (/^\[telegram(?:\|[^\]]*)?\]/.test(text)) telegram = true;
      const cleaned = sanitizeText(stripTelegramMarkers(text));
      if (cleaned) messages.push({ role: "user", text: cleaned, ts });
    } else if (role === "assistant") {
      const cleaned = sanitizeText(contentText(message.content));
      if (cleaned) messages.push({ role: "assistant", text: cleaned, ts });
    } else if (role === "toolResult") {
      toolCallCount += 1;
    }
  }

  const firstUser = messages.find((message) => message.role === "user");
  const title = cutText((firstUser?.text ?? "").split("\n")[0], 100);
  return { id, cwd, telegram, title, messages, toolCallCount };
}

/** id 는 파일명 stem과 1:1이며 정규식 검증 후에만 디렉토리 안 파일로 해석한다. */
export function loadSession(id: string): ParsedSession {
  if (!new RegExp(SESSION_ID_PATTERN).test(id)) {
    throw new PiSessionError("invalid_id", "세션 id 형식이 올바르지 않습니다");
  }
  const dir = sessionsDir();
  if (!existsSync(dir)) throw new PiSessionError("dir_missing", "pi 텔레그램 세션 폴더가 없습니다");
  const root = resolve(dir);
  const file = resolve(root, id + ".jsonl");
  if (!file.startsWith(root + sep)) {
    throw new PiSessionError("invalid_id", "세션 id 형식이 올바르지 않습니다");
  }
  if (!existsSync(file)) throw new PiSessionError("session_not_found", "세션을 찾을 수 없습니다");
  const parsed = parseSessionFile(file);
  if (!parsed.telegram) throw new PiSessionError("session_not_found", "텔레그램 세션이 아닙니다");
  return parsed;
}

async function listImpl({ limit }: RpcInput<typeof listRpc>) {
  const dir = sessionsDir();
  if (!existsSync(dir)) throw new PiSessionError("dir_missing", "pi 텔레그램 세션 폴더가 없습니다");
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => name.endsWith(".jsonl"));
  } catch {
    throw new PiSessionError("query_failed", "세션 폴더를 읽지 못했습니다");
  }

  const files = names
    .map((name) => {
      const file = join(dir, name);
      return { file, mtimeMs: statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const items: {
    id: string;
    title: string;
    messageCount: number;
    lastActive: number | null;
    cwd: string | null;
  }[] = [];
  for (const { file, mtimeMs } of files) {
    let parsed: ParsedSession;
    try {
      parsed = parseSessionFile(file);
    } catch {
      continue;
    }
    if (!parsed.telegram) continue;
    items.push({
      id: parsed.id,
      title: parsed.title,
      messageCount: parsed.messages.length,
      lastActive: Math.floor(mtimeMs / 1000),
      cwd: parsed.cwd,
    });
  }
  return { items: items.slice(0, limit), truncated: items.length > limit };
}

async function transcriptImpl({ id }: RpcInput<typeof transcriptRpc>) {
  const parsed = loadSession(id);
  const messages = parsed.messages
    .slice(0, MAX_TRANSCRIPT_ROWS)
    .map((message) => ({ ...message, text: cutText(message.text, MAX_TRANSCRIPT_CHARS) }));
  return {
    id: parsed.id,
    title: parsed.title,
    messages,
    toolCallCount: parsed.toolCallCount,
    truncated: parsed.messages.length > MAX_TRANSCRIPT_ROWS,
  };
}

export async function listSessions(input: RpcInput<typeof listRpc>) {
  try {
    return await listImpl(input);
  } catch (error) {
    throw new Error(failureMessage(error));
  }
}

export async function readTranscript(input: RpcInput<typeof transcriptRpc>) {
  try {
    return await transcriptImpl(input);
  } catch (error) {
    throw new Error(failureMessage(error));
  }
}
