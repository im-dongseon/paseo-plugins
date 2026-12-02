import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import { FlatList, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { failureCodeOf, listSessionsRpc, seedRpc, transcriptRpc } from "../shared/sessions";

type SourceFilter = "all" | "discord" | "telegram";

const FILTERS: { value: SourceFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "discord", label: "디스코드" },
  { value: "telegram", label: "텔레그램" },
];

const SOURCE_LABEL: Record<"discord" | "telegram", string> = {
  discord: "디스코드",
  telegram: "텔레그램",
};

function humanize(message: string): string {
  switch (failureCodeOf(message)) {
    case "sqlite3_not_found":
      return "sqlite3 CLI를 찾을 수 없습니다. 호스트에 설치해 주세요.";
    case "db_missing":
      return "Hermes state.db를 찾을 수 없습니다.";
    case "db_locked":
      return "state.db가 잠겨 있습니다. 잠시 후 다시 시도해 주세요.";
    case "db_corrupt":
      return "state.db 파일이 손상되었습니다.";
    case "timeout":
      return "조회 시간이 초과되었습니다.";
    case "session_not_found":
      return "세션이 없거나 게이트웨이 대화가 아닙니다.";
    case "query_failed":
      return "조회에 실패했습니다.";
    default:
      return message;
  }
}

function relativeTime(epochSeconds: number | null): string {
  if (!epochSeconds) return "";
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - epochSeconds));
  if (diff < 60) return "방금";
  if (diff < 3600) return Math.floor(diff / 60) + "분 전";
  if (diff < 86400) return Math.floor(diff / 3600) + "시간 전";
  if (diff < 86400 * 30) return Math.floor(diff / 86400) + "일 전";
  return Math.floor(diff / (86400 * 30)) + "개월 전";
}

export function SessionsScreen({ theme, layout, navigation }: PluginScreenProps) {
  const [source, setSource] = useState<SourceFilter>("all");
  const [selected, setSelected] = useState<{ id: string; profile: string } | null>(null);
  const [seedOpen, setSeedOpen] = useState(false);
  const [provider, setProvider] = useState("");
  const [cwd, setCwd] = useState("");
  const [createdAgentId, setCreatedAgentId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const paseo = usePaseo();
  const callList = useRpc(listSessionsRpc);
  const callTranscript = useRpc(transcriptRpc);
  const callSeed = useRpc(seedRpc);

  const list = useQuery({
    queryKey: ["hermes-sessions", "list", source],
    queryFn: () => callList({ source, limit: 50 }),
    staleTime: 30_000,
  });

  const seed = useQuery({
    queryKey: ["hermes-sessions", "seed", selected?.profile, selected?.id],
    queryFn: () => callSeed({ id: selected?.id ?? "", profile: selected?.profile ?? "default", mode: "auto", maxMessages: 40 }),
    enabled: seedOpen && selected !== null,
    staleTime: 300_000,
  });

  const transcript = useQuery({
    queryKey: ["hermes-sessions", "transcript", selected?.profile, selected?.id],
    queryFn: () => callTranscript({ id: selected?.id ?? "", profile: selected?.profile ?? "default" }),
    enabled: selected !== null,
    staleTime: 60_000,
  });

  const styles = useMemo(
    () => ({
      root: {
        flex: 1,
        backgroundColor: theme.colors.surface0,
        padding: layout.compact ? 12 : 20,
        gap: 12,
      },
      row: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8, flexWrap: "wrap" as const },
      chip: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      chipActive: { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent },
      chipText: { color: theme.colors.foreground, fontSize: 13 },
      chipTextActive: { color: theme.colors.accentForeground, fontSize: 13 },
      item: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.surface1,
        gap: 4,
        marginBottom: 8,
      },
      title: { color: theme.colors.foreground, fontSize: 14 },
      meta: { color: theme.colors.foregroundMuted, fontSize: 12 },
      body: { color: theme.colors.foreground, fontSize: 14, lineHeight: 20 },
      userBar: { borderLeftWidth: 3, borderLeftColor: theme.colors.accent, paddingLeft: 10, marginBottom: 12 },
      assistantBar: { borderLeftWidth: 3, borderLeftColor: theme.colors.border, paddingLeft: 10, marginBottom: 12 },
      hint: { color: theme.colors.foregroundMuted, fontSize: 13 },
      back: { paddingVertical: 6 },
      primary: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.colors.accent, alignSelf: "flex-start" as const },
      primarySmall: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.colors.accent },
      primaryText: { color: theme.colors.accentForeground, fontSize: 13 },
      disabled: { opacity: 0.5 },
      panel: { padding: 12, borderRadius: 10, backgroundColor: theme.colors.surface1, gap: 8 },
      fieldLabel: { color: theme.colors.foregroundMuted, fontSize: 12 },
      preview: {
        color: theme.colors.foregroundMuted,
        fontSize: 11,
        lineHeight: 15,
        padding: 8,
        borderRadius: 8,
        backgroundColor: theme.colors.surface0,
      },
      input: {
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        color: theme.colors.foreground,
        fontSize: 13,
      },
    }),
    [theme, layout.compact],
  );

  // provider·cwd 를 사용자가 입력하지 않아도 되게 순서대로 해석한다.
  // provider: 지정값 → 최근 에이전트 → "hermes" / cwd: 지정값 → 세션 cwd → 최근 에이전트 cwd → 첫 워크스페이스
  async function resolveTargets(): Promise<{ provider: string; cwd: string }> {
    let nextProvider = provider.trim();
    let nextCwd = cwd.trim();

    if (!nextProvider || !nextCwd) {
      try {
        const result = (await paseo.agents.list({})) as unknown as {
          entries?: { provider?: string | null; cwd?: string | null }[];
        };
        const entries = result.entries ?? [];
        if (!nextProvider) {
          nextProvider =
            entries.map((entry) => entry.provider).find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
        }
        if (!nextCwd) {
          nextCwd =
            entries.map((entry) => entry.cwd).find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
        }
      } catch {
        // 아래 워크스페이스 폴백으로 넘어간다.
      }
    }

    if (!nextCwd) {
      try {
        const workspaces = (await paseo.workspaces.list({})) as unknown as {
          entries?: { cwd?: string | null }[];
        };
        nextCwd =
          (workspaces.entries ?? []).map((entry) => entry.cwd).find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
      } catch {
        // 폴백도 실패하면 빈 값으로 두고 화면에서 고급 설정을 안내한다.
      }
    }

    if (!nextProvider) nextProvider = "hermes";
    if (nextProvider !== provider) setProvider(nextProvider);
    if (nextCwd !== cwd) setCwd(nextCwd);
    return { provider: nextProvider, cwd: nextCwd };
  }

  async function startSeed() {
    if (!selected) return;
    setCreateError(null);
    setCreatedAgentId(null);
    setPreviewOpen(false);
    const item = list.data?.items.find((entry) => entry.id === selected.id && entry.profile === selected.profile);
    if (item?.cwd && !cwd.trim()) setCwd(item.cwd);
    setSeedOpen(true);
    await resolveTargets();
  }

  async function createSeededAgent() {
    if (!selected || !seed.data) return;
    setCreating(true);
    setCreateError(null);
    try {
      const target = await resolveTargets();
      if (!target.cwd) {
        setCreateError("작업 디렉터리를 찾지 못했습니다. 고급 설정에서 한 번만 지정해 주세요.");
        return;
      }
      const agent = await paseo.agents.create({
        config: { provider: target.provider },
        cwd: target.cwd,
        prompt: seed.data.seed,
        title: "이어서 · " + ((transcript.data?.title ?? "").slice(0, 60) || selected.id),
      });
      setCreatedAgentId(agent.id);
      navigation?.openAgent({ agentId: agent.id });
    } catch (error) {
      setCreateError(humanize(String((error as Error)?.message ?? error)));
    } finally {
      setCreating(false);
    }
  }

  if (selected) {
    const detail = transcript.data;
    return (
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="목록으로" onPress={() => setSelected(null)} style={styles.back}>
          <Text style={styles.chipText}>← 목록</Text>
        </Pressable>
        <Text style={styles.title}>{detail?.title || "세션"}</Text>
        {transcript.isPending ? <Text style={styles.hint}>불러오는 중…</Text> : null}
        {transcript.error ? <Text style={styles.hint}>{humanize(String(transcript.error.message ?? transcript.error))}</Text> : null}

        <Pressable accessibilityRole="button" accessibilityLabel="이 대화 이어가기" onPress={() => void startSeed()} style={styles.primary}>
          <Text style={styles.primaryText}>이 대화 이어가기</Text>
        </Pressable>

        {seedOpen ? (
          <View style={styles.panel}>
            <Text style={styles.meta}>기록을 새 세션의 첫 프롬프트로 넘깁니다. 원본은 수정되지 않습니다.</Text>
            {seed.isPending ? <Text style={styles.hint}>시드 만드는 중…</Text> : null}
            {seed.error ? <Text style={styles.hint}>{humanize(String(seed.error.message ?? seed.error))}</Text> : null}
            {seed.data ? (
              <View style={{ gap: 4 }}>
                <Text style={styles.meta}>
                  {seed.data.total}개 중 {seed.data.included}개 포함
                  {seed.data.omitted > 0 ? " · " + seed.data.omitted + "개 생략" : ""} · {seed.data.seed.length}자
                </Text>
                <Text style={styles.preview} numberOfLines={previewOpen ? undefined : 6}>
                  {seed.data.seed}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="시드 전문 보기" onPress={() => setPreviewOpen((value) => !value)} style={styles.chip}>
                  <Text style={styles.chipText}>{previewOpen ? "미리보기 접기" : seed.data.seed.length > 600 ? "미리보기 펼치기" : "미리보기"}</Text>
                </Pressable>
              </View>
            ) : null}
            <Text style={styles.meta}>
              {provider.trim() || "hermes"} · {cwd.trim() || "작업 디렉터리 자동 선택"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="고급 설정"
              onPress={() => setAdvancedOpen((value) => !value)}
              style={styles.chip}
            >
              <Text style={styles.chipText}>{advancedOpen ? "고급 설정 접기" : "고급 설정 (provider · 작업 디렉터리)"}</Text>
            </Pressable>
            {advancedOpen ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.fieldLabel}>provider</Text>
                <TextInput
                  value={provider}
                  onChangeText={setProvider}
                  placeholder="비우면 hermes"
                  placeholderTextColor={theme.colors.foregroundMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
                <Text style={styles.fieldLabel}>작업 디렉터리</Text>
                <TextInput
                  value={cwd}
                  onChangeText={setCwd}
                  placeholder="비우면 최근 작업 디렉터리"
                  placeholderTextColor={theme.colors.foregroundMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
            ) : null}
            {createError ? <Text style={styles.hint}>{createError}</Text> : null}
            {createdAgentId ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.meta}>
                  {navigation?.openAgent ? "새 세션을 만들었습니다." : "새 세션을 만들었습니다. 에이전트 id: " + createdAgentId}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="새 세션 열기"
                  onPress={() => navigation?.openAgent({ agentId: createdAgentId })}
                  style={styles.primary}
                >
                  <Text style={styles.primaryText}>새 세션 열기</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="새 세션 만들기"
                  disabled={creating || !seed.data}
                  onPress={() => void createSeededAgent()}
                  style={[styles.primarySmall, creating || !seed.data ? styles.disabled : null]}
                >
                  <Text style={styles.primaryText}>{creating ? "만드는 중…" : "새 세션 만들기"}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="이어가기 취소" onPress={() => setSeedOpen(false)} style={styles.chip}>
                  <Text style={styles.chipText}>닫기</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {detail ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
            <Text style={styles.meta}>
              {SOURCE_LABEL[detail.source]} · {detail.messages.length}개 메시지 · 도구 호출 메시지 {detail.toolCallCount}건
              {detail.truncated ? " · 일부만 표시" : ""}
            </Text>
            <View style={{ height: 8 }} />
            {detail.messages.map((message, index) => (
              <View key={index} style={message.role === "user" ? styles.userBar : styles.assistantBar}>
                <Text style={styles.meta}>{message.role === "user" ? "사용자" : "에이전트"}</Text>
                <Text style={styles.body}>{message.text}</Text>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {FILTERS.map((filter) => (
          <Pressable
            key={filter.value}
            accessibilityRole="button"
            accessibilityLabel={filter.label + " 세션 보기"}
            onPress={() => setSource(filter.value)}
            style={[styles.chip, source === filter.value ? styles.chipActive : null]}
          >
            <Text style={source === filter.value ? styles.chipTextActive : styles.chipText}>{filter.label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="새로고침" onPress={() => void list.refetch()} style={styles.chip}>
          <Text style={styles.chipText}>새로고침</Text>
        </Pressable>
      </View>

      {list.isPending ? <Text style={styles.hint}>불러오는 중…</Text> : null}
      {list.error ? <Text style={styles.hint}>{humanize(String(list.error.message ?? list.error))}</Text> : null}
      {list.data && list.data.items.length === 0 ? <Text style={styles.hint}>세션이 없습니다.</Text> : null}

      <FlatList
        style={{ flex: 1 }}
        data={list.data?.items ?? []}
        keyExtractor={(item) => item.profile + ":" + item.id}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.title || item.id}
            onPress={() => {
              setSeedOpen(false);
              setPreviewOpen(false);
              setAdvancedOpen(false);
              setCreatedAgentId(null);
              setCreateError(null);
              setSelected({ id: item.id, profile: item.profile });
            }}
            style={styles.item}
          >
            <Text style={styles.title} numberOfLines={2}>
              {item.title || "(제목 없음)"}
            </Text>
            <Text style={styles.meta}>
              {SOURCE_LABEL[item.source]} · {item.messageCount}개 메시지 · {relativeTime(item.lastActive)}
              {item.profile === "default" ? "" : " · " + item.profile}
            </Text>
          </Pressable>
        )}
      />

      {list.data?.truncated ? <Text style={styles.hint}>최근 50건만 표시합니다.</Text> : null}
      {list.data?.profiles.some((entry) => !entry.ok) ? (
        <Text style={styles.hint}>
          {list.data.profiles
            .filter((entry) => !entry.ok)
            .map((entry) => entry.profile + " 읽기 실패")
            .join(" · ")}
        </Text>
      ) : null}
    </View>
  );
}
