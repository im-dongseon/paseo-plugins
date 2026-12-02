import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** sqlite3 CLI에는 바인드 파라미터가 없다. 값은 호출부에서 화이트리스트 검증 후 보간한다. */
const SQLITE_CANDIDATES = ["/usr/bin/sqlite3", "/bin/sqlite3", "/usr/local/bin/sqlite3"];
const QUERY_TIMEOUT_MS = 5000;
const MAX_BUFFER = 16 * 1024 * 1024;

export type FailureCode =
  | "sqlite3_not_found"
  | "db_missing"
  | "db_locked"
  | "db_corrupt"
  | "timeout"
  | "query_failed"
  | "session_not_found";

export class HermesDbError extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode, message: string) {
    super(message);
    this.name = "HermesDbError";
    this.code = code;
  }
}

/** RPC 경계에서 코드를 보존하기 위해 메시지 앞에 코드를 붙인다. */
export function failureMessage(error: unknown): string {
  if (error instanceof HermesDbError) return error.code + ": " + error.message;
  return "query_failed: " + (error instanceof Error ? error.message : String(error));
}

/** 클라이언트로 내보낼 코드만 남긴다(절대경로·stderr 원문 비노출). */
export function errorCode(error: unknown): string {
  return error instanceof HermesDbError ? error.code : "query_failed";
}

export function sqliteBinary(): string {
  for (const candidate of SQLITE_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  throw new HermesDbError("sqlite3_not_found", "sqlite3 CLI를 찾을 수 없습니다");
}

export function hermesHome(): string {
  return process.env.HERMES_HOME || join(homedir(), ".hermes");
}

export type ProfileTarget = { profile: string; path: string };

/** default 저장소 + profiles/<name> 저장소. 존재하는 것만 돌려준다. */
export function profileTargets(): ProfileTarget[] {
  const home = hermesHome();
  const targets: ProfileTarget[] = [];
  const base = join(home, "state.db");
  if (existsSync(base)) targets.push({ profile: "default", path: base });
  const profilesDir = join(home, "profiles");
  if (existsSync(profilesDir)) {
    let names: string[] = [];
    try {
      names = readdirSync(profilesDir).sort();
    } catch {
      names = [];
    }
    for (const name of names) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) continue;
      const path = join(profilesDir, name, "state.db");
      if (existsSync(path)) targets.push({ profile: name, path });
    }
  }
  if (targets.length === 0) {
    // 절대경로는 노출하지 않는다.
    throw new HermesDbError("db_missing", "Hermes state.db를 찾을 수 없습니다");
  }
  return targets;
}

export function resolveProfile(profile: string): ProfileTarget {
  const found = profileTargets().find((target) => target.profile === profile);
  if (!found) throw new HermesDbError("db_missing", "해당 프로필의 state.db를 찾을 수 없습니다");
  return found;
}

function failureText(code: FailureCode): string {
  switch (code) {
    case "db_corrupt":
      return "state.db 파일이 손상되었습니다";
    case "db_missing":
      return "state.db 파일을 찾을 수 없습니다";
    case "db_locked":
      return "state.db 가 잠겨 있습니다";
    case "timeout":
      return "쿼리 시간이 초과되었습니다";
    case "sqlite3_not_found":
      return "sqlite3 CLI를 찾을 수 없습니다";
    default:
      return "조회에 실패했습니다";
  }
}

function classify(stderr: string): FailureCode {
  const text = stderr.toLowerCase();
  if (text.includes("file is not a database") || text.includes("malformed")) return "db_corrupt";
  // "unable to open database file" 은 잠김과 파일 부재를 모두 포함한다. 구분해서 보고한다.
  if (text.includes("no such file") || text.includes("does not exist")) return "db_missing";
  if (text.includes("unable to open") || text.includes("database is locked")) return "db_locked";
  if (text.includes("timed out") || text.includes("timeout")) return "timeout";
  return "query_failed";
}

/** `sqlite3 -readonly -json` 실행 후 행 배열을 돌려준다. 원본 DB에는 쓰지 않는다. */
export function runSql(dbPath: string, sql: string): Promise<Record<string, unknown>[]> {
  const binary = sqliteBinary();
  return new Promise((resolve, reject) => {
    execFile(
      binary,
      ["-readonly", "-json", "-cmd", ".timeout 2000", dbPath, sql],
      { timeout: QUERY_TIMEOUT_MS, maxBuffer: MAX_BUFFER },
      (error, stdout, stderr) => {
        if (error) {
          const killed = (error as { killed?: boolean }).killed === true;
          if (killed) {
            reject(new HermesDbError("timeout", "쿼리가 " + QUERY_TIMEOUT_MS + "ms 를 넘었습니다"));
            return;
          }
          // stderr 원문은 호스트 로그로만 남기고 RPC 메시지에는 싣지 않는다.
          const detail = (stderr || error.message || "").trim();
          console.error("[hermes-sessions] sqlite3 실패:", detail.slice(0, 500));
          const code = classify(detail);
          reject(new HermesDbError(code, failureText(code)));
          return;
        }
        const text = stdout.trim();
        if (!text) {
          resolve([]);
          return;
        }
        try {
          const parsed: unknown = JSON.parse(text);
          resolve(Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : []);
        } catch {
          reject(new HermesDbError("query_failed", "sqlite3 JSON 출력을 해석하지 못했습니다"));
        }
      },
    );
  });
}

/**
 * `sqlite3 -json` 은 0x00-0x1F 제어문자를 `\uXXXX` 로 내보내면서 역슬래시를 빠뜨린다
 * (실측: char(1) -> u0001). 텍스트 컬럼은 hex 로 받아 여기서 복원한다.
 */
export function decodeHex(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) return "";
  try {
    return Buffer.from(value, "hex").toString("utf8");
  } catch {
    return "";
  }
}

/** 코드포인트 안전 절단. 한글이 깨지지 않도록 코드포인트 단위로 자른다. */
export function cutText(value: string, maxCodePoints = 8000): string {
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

/**
 * 제어문자·양방향 재정의 문자 제거(탭·개행은 유지).
 * 게이트웨이 원문으로 UI를 흉내내거나 출처를 위장하지 못하게 한다.
 */
export function sanitizeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, "")
    .replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g, "");
}
