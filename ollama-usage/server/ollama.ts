import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"
import {
  hashAccountKey,
  unavailable,
  windowFromUsedPct,
  type UsageBalance,
  type UsageReport,
  type UsageWindow,
} from "@getpaseo/plugin/server/usage"

const PROVIDER = "ollama-cloud"
const ENV_KEY = "OLLAMA_API_KEY"
const BALANCE_URL = "https://ollama.com/api/balance"
const SESSION_SECONDS = 5 * 60 * 60
const WEEKLY_SECONDS = 7 * 24 * 60 * 60
const REQUEST_TIMEOUT_MS = 15_000

export const input = z.union([
  z.object({ source: z.literal("env"), env: z.string().min(1) }).strict(),
  z.object({ store: z.string().min(1) }).strict(),
])

interface Limit {
  remaining_percent?: number
  resets_at?: string
}

interface BalanceBody {
  included?: {
    session?: Limit
    weekly?: Limit
    balance_usd?: number
    allowance_usd?: number
    period?: { from?: string; until?: string }
  }
}

function opencodeAuthPath(): string {
  const base = process.env.XDG_DATA_HOME ?? join(process.env.HOME ?? "", ".local/share")
  return join(base, "opencode", "auth.json")
}

function readEnvKey(name: string): string | undefined {
  const key = process.env[name]
  return typeof key === "string" && key.trim().length > 0 ? key.trim() : undefined
}

async function readStoreKey(store: string): Promise<string | undefined> {
  try {
    const auth = JSON.parse(await readFile(store, "utf8")) as Record<string, { key?: unknown }>
    const key = auth[PROVIDER]?.key
    return typeof key === "string" && key.trim().length > 0 ? key.trim() : undefined
  } catch {
    return undefined
  }
}

function isLimit(value: Limit | undefined): value is Limit & { remaining_percent: number } {
  return typeof value?.remaining_percent === "number"
}

/** Discovers Ollama Cloud credentials from OLLAMA_API_KEY first, falling back to OpenCode's auth.json. */
export async function discover() {
  const envKey = readEnvKey(ENV_KEY)
  if (envKey) {
    return [
      {
        key: hashAccountKey(`${PROVIDER}:${envKey}`),
        label: "Ollama Cloud",
        harness: "Environment",
        input: { source: "env" as const, env: ENV_KEY },
      },
    ]
  }
  const store = opencodeAuthPath()
  const key = await readStoreKey(store)
  if (!key) return []
  return [
    {
      key: hashAccountKey(`${PROVIDER}:${key}`),
      label: "Ollama Cloud",
      harness: "OpenCode",
      input: { store },
    },
  ]
}

/**
 * ollama.com/api/balance reports the two windows legacy Pro/Max plans meter
 * (session 5h, weekly 7d) and, on credit plans, a monthly USD allowance.
 */
export async function fetchUsage(raw: unknown): Promise<UsageReport> {
  const parsed = input.parse(raw)
  const isEnv = "source" in parsed
  const key = isEnv ? readEnvKey(parsed.env) : await readStoreKey(parsed.store)
  if (!key) {
    throw new Error(isEnv ? `${parsed.env} is not set` : "OpenCode has no Ollama Cloud login")
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(BALANCE_URL, {
      headers: { authorization: `Bearer ${key}`, accept: "application/json" },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }

  if (response.status === 401 || response.status === 403) {
    return unavailable({ kind: "rejected", status: response.status, refreshedBy: isEnv ? "env" : "opencode" })
  }
  if (!response.ok) return { status: "error", error: `ollama.com returned ${response.status}` }

  let body: BalanceBody
  try {
    body = (await response.json()) as BalanceBody
  } catch {
    return { status: "error", error: "ollama.com returned invalid JSON" }
  }

  const included = body?.included ?? {}
  const windows: UsageWindow[] = []
  if (isLimit(included.session)) {
    windows.push(
      windowFromUsedPct({
        id: "session",
        label: "Session",
        shortLabel: "5h",
        summary: true,
        utilizationPct: 100 - included.session.remaining_percent,
        durationSeconds: SESSION_SECONDS,
        resetsAt: included.session.resets_at ?? null,
      })
    )
  }
  if (isLimit(included.weekly)) {
    windows.push(
      windowFromUsedPct({
        id: "weekly",
        label: "Weekly",
        shortLabel: "wk",
        summary: true,
        utilizationPct: 100 - included.weekly.remaining_percent,
        durationSeconds: WEEKLY_SECONDS,
        resetsAt: included.weekly.resets_at ?? null,
      })
    )
  }

  const balances: UsageBalance[] = []
  const allowance = included.allowance_usd
  const remaining = included.balance_usd
  if (
    windows.length === 0 &&
    typeof allowance === "number" &&
    typeof remaining === "number"
  ) {
    balances.push({
      id: "included-credit",
      label: "Included credit",
      used: Math.max(0, allowance - remaining),
      remaining,
      limit: allowance,
      unit: "usd",
      resetsAt: included.period?.until,
    })
  }

  if (windows.length === 0 && balances.length === 0) {
    return { status: "error", error: "Unrecognized Ollama balance response" }
  }
  return { status: "available", windows, balances }
}
