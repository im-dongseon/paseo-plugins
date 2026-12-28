import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import {
  FlatList,
  Icon,
  Loading,
  Markdown,
  ScrollView,
  TextInput,
  copyText,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { failureCodeOf, listRpc, seedRpc, transcriptRpc } from "../shared/sessions";

const DEFAULT_PROVIDER = "pi";
const DEFAULT_MODEL = "ollama-cloud/deepseek-v4.1-flash:1214";
const DEFAULT_CWD = "/home/ubuntu/scratch/pi";

type SessionItem = {
  id: string;
  title: string;
  messageCount: number;
  lastActive: number | null;
  cwd: string | null;
};

type ListRow =
  | { kind: "header"; key: string; label: string }
  | { kind: "session"; key: string; item: SessionItem };

function humanize(message: string): string {
  switch (failureCodeOf(message)) {
    case "dir_missing":
      return "pi 텔레그램 세션 폴더를 찾을 수 없습니다.";
    case "invalid_id":
      return "세션 id 형식이 올바르지 않습니다.";
    case "session_not_found":
      return "세션이 없거나 텔레그램 대화가 아닙니다.";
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

function dateKey(epochSeconds: number): string {
  const date = new Date(epochSeconds * 1000);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

function dateLabel(epochSeconds: number | null): string {
  if (!epochSeconds) return "날짜 없음";
  const today = dateKey(Math.floor(Date.now() / 1000));
  const target = dateKey(epochSeconds);
  if (target === today) return "오늘";
  const yesterday = dateKey(Math.floor(Date.now() / 1000) - 86400);
  if (target === yesterday) return "어제";
  return target;
}

function formatClock(epochSeconds: number): string {
  if (!epochSeconds) return "";
  const date = new Date(epochSeconds * 1000);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return hours + ":" + minutes;
}

function flattenRows(items: SessionItem[]): ListRow[] {
  const rows: ListRow[] = [];
  let lastLabel = "";
  for (const item of items) {
    const label = dateLabel(item.lastActive);
    if (label !== lastLabel) {
      rows.push({ kind: "header", key: "h:" + label, label });
      lastLabel = label;
    }
    rows.push({ kind: "session", key: item.id, item });
  }
  return rows;
}

export function SessionsScreen({ theme, layout, navigation }: PluginScreenProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [seedOpen, setSeedOpen] = useState(false);
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [cwd, setCwd] = useState("");
  const [createdAgentId, setCreatedAgentId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const paseo = usePaseo();
  const toast = useToast();
  const callList = useRpc(listRpc);
  const callTranscript = useRpc(transcriptRpc);
  const callSeed = useRpc(seedRpc);

  const list = useQuery({
    queryKey: ["pi-telegram-sessions", "list"],
    queryFn: () => callList({ limit: 50 }),
    staleTime: 30_000,
  });

  const transcript = useQuery({
    queryKey: ["pi-telegram-sessions", "transcript", selected],
    queryFn: () => callTranscript({ id: selected ?? "" }),
    enabled: selected !== null,
    staleTime: 60_000,
  });

  const seed = useQuery({
    queryKey: ["pi-telegram-sessions", "seed", selected],
    queryFn: () => callSeed({ id: selected ?? "", mode: "auto", maxMessages: 40 }),
    enabled: seedOpen && selected !== null,
    staleTime: 300_000,
  });

  const styles = useMemo(
    () => ({
      root: { flex: 1, backgroundColor: theme.colors.surface0 },
      toolbar: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        paddingHorizontal: layout.compact ? 12 : 16,
        paddingVertical: 10,
      },
      countLabel: { color: theme.colors.foregroundMuted, fontSize: 12 },
      iconButton: {
        width: 32,
        height: 32,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
      },
      pressed: { opacity: 0.6 },
      listBody: { paddingHorizontal: layout.compact ? 8 : 12, paddingBottom: 24 },
      sectionHeader: {
        color: theme.colors.foregroundMuted,
        fontSize: 12,
        fontWeight: "600" as const,
        paddingHorizontal: layout.compact ? 4 : 8,
        paddingTop: 14,
        paddingBottom: 6,
      },
      row: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 10,
        paddingVertical: 12,
        paddingHorizontal: layout.compact ? 6 : 10,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
      },
      rowText: { flex: 1, gap: 3 },
      rowTitle: { color: theme.colors.foreground, fontSize: 15, fontWeight: "500" as const },
      rowMeta: { color: theme.colors.foregroundMuted, fontSize: 12 },
      rowTime: { color: theme.colors.foregroundMuted, fontSize: 12 },
      stateBox: {
        alignItems: "center" as const,
        gap: 10,
        paddingVertical: 32,
        paddingHorizontal: 16,
      },
      hint: { color: theme.colors.foregroundMuted, fontSize: 13 },
      errorText: { color: theme.colors.statusDanger, fontSize: 13, lineHeight: 19 },
      topBar: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 4,
        paddingHorizontal: layout.compact ? 8 : 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
      },
      backButton: {
        width: 32,
        height: 32,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
      },
      topTitle: {
        flex: 1,
        color: theme.colors.foreground,
        fontSize: 15,
        fontWeight: "600" as const,
      },
      body: {
        paddingHorizontal: layout.compact ? 12 : 20,
        paddingTop: 14,
        paddingBottom: 32,
        gap: 12,
      },
      meta: { color: theme.colors.foregroundMuted, fontSize: 12 },
      actionRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
      primaryButton: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        backgroundColor: theme.colors.accent,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 14,
        alignSelf: "flex-start" as const,
      },
      primaryButtonText: { color: theme.colors.accentForeground, fontSize: 13, fontWeight: "600" as const },
      secondaryButton: {
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 14,
      },
      secondaryButtonText: { color: theme.colors.foreground, fontSize: 13 },
      disabled: { opacity: 0.5 },
      panel: {
        padding: 14,
        borderRadius: 12,
        backgroundColor: theme.colors.surface1,
        gap: 10,
      },
      panelNote: { color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 18 },
      panelMeta: { color: theme.colors.foregroundMuted, fontSize: 12 },
      previewBox: {
        padding: 10,
        borderRadius: 8,
        backgroundColor: theme.colors.surface0,
      },
      previewText: {
        color: theme.colors.foreground,
        fontSize: 12,
        lineHeight: 18,
      },
      panelActions: { flexDirection: "row" as const, alignItems: "center" as const, gap: 16 },
      textButton: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 4,
        paddingVertical: 4,
        alignSelf: "flex-start" as const,
      },
      textButtonLabel: { color: theme.colors.foreground, fontSize: 12 },
      textButtonLabelMuted: { color: theme.colors.foregroundMuted, fontSize: 12 },
      targetRows: { gap: 5 },
      targetRow: { flexDirection: "row" as const, gap: 8 },
      targetLabel: { color: theme.colors.foregroundMuted, fontSize: 12, width: 34 },
      targetValue: { flex: 1, color: theme.colors.foreground, fontSize: 12 },
      fieldLabel: { color: theme.colors.foregroundMuted, fontSize: 12 },
      input: {
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        color: theme.colors.foreground,
        fontSize: 13,
        backgroundColor: theme.colors.surface0,
      },
      successText: { color: theme.colors.statusSuccess, fontSize: 13 },
      userBubble: {
        backgroundColor: theme.colors.surface2,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        gap: 4,
      },
      assistantBlock: { gap: 4, paddingHorizontal: 2, marginBottom: 6 },
      messageHeader: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
      },
      userLabel: { color: theme.colors.accent, fontSize: 12, fontWeight: "600" as const },
      assistantLabel: { color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" as const },
      messageTime: { color: theme.colors.foregroundMuted, fontSize: 11 },
      userText: { color: theme.colors.foreground, fontSize: 14, lineHeight: 21 },
    }),
    [theme, layout.compact],
  );

  function resolvedTargets(): { provider: string; model: string; cwd: string } {
    return {
      provider: provider.trim() || DEFAULT_PROVIDER,
      model: model.trim() || DEFAULT_MODEL,
      cwd: cwd.trim() || DEFAULT_CWD,
    };
  }

  function startSeed() {
    if (!selected) return;
    setCreateError(null);
    setCreatedAgentId(null);
    setPreviewOpen(false);
    setSeedOpen(true);
  }

  async function copyTextToClipboard(text: string, label: string) {
    try {
      await copyText(text);
      toast.show(label);
    } catch {
      toast.error("복사하지 못했습니다.");
    }
  }

  async function copyTranscript() {
    const detail = transcript.data;
    if (!detail) return;
    const text = detail.messages
      .map((message) => {
        const role = message.role === "user" ? "사용자" : "에이전트";
        const clock = formatClock(message.ts);
        return "[" + role + (clock ? " " + clock : "") + "]\n" + message.text;
      })
      .join("\n\n");
    await copyTextToClipboard(text, "대화를 복사했습니다.");
  }

  async function createSeededAgent() {
    if (!selected || !seed.data) return;
    setCreating(true);
    setCreateError(null);
    try {
      const target = resolvedTargets();
      const agent = await paseo.agents.create({
        config: { provider: target.provider + "/" + target.model },
        cwd: target.cwd,
        prompt: seed.data.seed,
        title: "이어서 · " + ((transcript.data?.title ?? "").slice(0, 60) || selected),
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
    const target = resolvedTargets();
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="목록으로"
            onPress={() => setSelected(null)}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          >
            <Icon name="ArrowLeft" size={18} color={theme.colors.foreground} />
          </Pressable>
          <Text style={styles.topTitle} numberOfLines={1}>
            {detail?.title || "세션"}
          </Text>
          {detail ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="대화 복사"
              onPress={() => void copyTranscript()}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            >
              <Icon name="Copy" size={16} color={theme.colors.foregroundMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
          {transcript.isPending ? <Loading /> : null}
          {transcript.error ? (
            <Text style={styles.errorText}>{humanize(String(transcript.error.message ?? transcript.error))}</Text>
          ) : null}

          {detail ? (
            <Text style={styles.meta}>
              메시지 {detail.messages.length}개
              {detail.toolCallCount > 0 ? ", 도구 호출 메시지 " + detail.toolCallCount + "건" : ""}
              {detail.truncated ? ", 일부만 표시" : ""}
            </Text>
          ) : null}

          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이 대화 이어가기"
              onPress={startSeed}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Icon name="MessageSquarePlus" size={15} color={theme.colors.accentForeground} />
              <Text style={styles.primaryButtonText}>이 대화 이어가기</Text>
            </Pressable>
          </View>

          {seedOpen ? (
            <View style={styles.panel}>
              <Text style={styles.panelNote}>기록을 새 세션의 첫 프롬프트로 넘깁니다. 원본은 수정되지 않습니다.</Text>
              {seed.isPending ? <Loading /> : null}
              {seed.error ? (
                <Text style={styles.errorText}>{humanize(String(seed.error.message ?? seed.error))}</Text>
              ) : null}
              {seed.data ? (
                <>
                  <Text style={styles.panelMeta}>
                    {seed.data.total}개 중 {seed.data.included}개 포함
                    {seed.data.omitted > 0 ? ", " + seed.data.omitted + "개 생략" : ""}, {seed.data.seed.length}자
                  </Text>
                  <View style={styles.previewBox}>
                    <Text style={styles.previewText} numberOfLines={previewOpen ? undefined : 6}>
                      {seed.data.seed}
                    </Text>
                  </View>
                  <View style={styles.panelActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="시드 미리보기 접기 또는 펼치기"
                      onPress={() => setPreviewOpen((value) => !value)}
                      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
                    >
                      <Icon
                        name={previewOpen ? "ChevronUp" : "ChevronDown"}
                        size={14}
                        color={theme.colors.foreground}
                      />
                      <Text style={styles.textButtonLabel}>{previewOpen ? "접기" : "펼치기"}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="시드 복사"
                      onPress={() => void copyTextToClipboard(seed.data.seed, "시드를 복사했습니다.")}
                      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
                    >
                      <Icon name="Copy" size={14} color={theme.colors.foreground} />
                      <Text style={styles.textButtonLabel}>복사</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              <View style={styles.targetRows}>
                <View style={styles.targetRow}>
                  <Text style={styles.targetLabel}>모델</Text>
                  <Text style={styles.targetValue} numberOfLines={1}>
                    {target.provider} / {target.model}
                  </Text>
                </View>
                <View style={styles.targetRow}>
                  <Text style={styles.targetLabel}>경로</Text>
                  <Text style={styles.targetValue} numberOfLines={1}>
                    {target.cwd}
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="고급 설정"
                onPress={() => setAdvancedOpen((value) => !value)}
                style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
              >
                <Icon
                  name={advancedOpen ? "ChevronUp" : "ChevronDown"}
                  size={14}
                  color={theme.colors.foregroundMuted}
                />
                <Text style={styles.textButtonLabelMuted}>{advancedOpen ? "고급 설정 닫기" : "고급 설정"}</Text>
              </Pressable>

              {advancedOpen ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>provider</Text>
                  <TextInput
                    value={provider}
                    onChangeText={setProvider}
                    placeholder={DEFAULT_PROVIDER}
                    placeholderTextColor={theme.colors.foregroundMuted}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>모델</Text>
                  <TextInput
                    value={model}
                    onChangeText={setModel}
                    placeholder={DEFAULT_MODEL}
                    placeholderTextColor={theme.colors.foregroundMuted}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <Text style={styles.fieldLabel}>작업 디렉터리</Text>
                  <TextInput
                    value={cwd}
                    onChangeText={setCwd}
                    placeholder={DEFAULT_CWD}
                    placeholderTextColor={theme.colors.foregroundMuted}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                </View>
              ) : null}

              {createError ? <Text style={styles.errorText}>{createError}</Text> : null}

              {createdAgentId ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.successText}>새 세션을 만들었습니다.</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="새 세션 열기"
                    onPress={() => navigation?.openAgent({ agentId: createdAgentId })}
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryButtonText}>새 세션 열기</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.actionRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="새 세션 만들기"
                    disabled={creating || !seed.data}
                    onPress={() => void createSeededAgent()}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      creating || !seed.data ? styles.disabled : null,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.primaryButtonText}>{creating ? "만드는 중…" : "새 세션 만들기"}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="이어가기 닫기"
                    onPress={() => setSeedOpen(false)}
                    style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryButtonText}>닫기</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {detail
            ? detail.messages.map((message, index) =>
                message.role === "user" ? (
                  <View key={index} style={styles.userBubble}>
                    <View style={styles.messageHeader}>
                      <Text style={styles.userLabel}>사용자</Text>
                      <Text style={styles.messageTime}>{formatClock(message.ts)}</Text>
                    </View>
                    <Text style={styles.userText}>{message.text}</Text>
                  </View>
                ) : (
                  <View key={index} style={styles.assistantBlock}>
                    <View style={styles.messageHeader}>
                      <Text style={styles.assistantLabel}>에이전트</Text>
                      <Text style={styles.messageTime}>{formatClock(message.ts)}</Text>
                    </View>
                    <Markdown>{message.text}</Markdown>
                  </View>
                ),
              )
            : null}
        </ScrollView>
      </View>
    );
  }

  const items: SessionItem[] = list.data?.items ?? [];
  const rows = flattenRows(items);
  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <Text style={styles.countLabel}>{items.length}개 세션</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="새로고침"
          onPress={() => void list.refetch()}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <Icon name="RefreshCw" size={16} color={theme.colors.foregroundMuted} />
        </Pressable>
      </View>

      {list.isPending ? <Loading /> : null}
      {list.error ? (
        <View style={styles.stateBox}>
          <Text style={styles.errorText}>{humanize(String(list.error.message ?? list.error))}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="다시 시도"
            onPress={() => void list.refetch()}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryButtonText}>다시 시도</Text>
          </Pressable>
        </View>
      ) : null}
      {list.data && items.length === 0 ? (
        <View style={styles.stateBox}>
          <Text style={styles.hint}>텔레그램 세션이 없습니다.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="새로고침"
            onPress={() => void list.refetch()}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryButtonText}>새로고침</Text>
          </Pressable>
        </View>
      ) : null}

      {items.length > 0 ? (
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={styles.listBody}
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item: row }) =>
            row.kind === "header" ? (
              <Text style={styles.sectionHeader}>{row.label}</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={row.item.title || row.item.id}
                onPress={() => {
                  setSeedOpen(false);
                  setPreviewOpen(false);
                  setAdvancedOpen(false);
                  setCreatedAgentId(null);
                  setCreateError(null);
                  setSelected(row.item.id);
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {row.item.title || "(제목 없음)"}
                  </Text>
                  <Text style={styles.rowMeta}>메시지 {row.item.messageCount}개</Text>
                </View>
                <Text style={styles.rowTime}>{relativeTime(row.item.lastActive)}</Text>
              </Pressable>
            )
          }
        />
      ) : null}

      {list.data?.truncated ? <Text style={styles.hint}>최근 50건만 표시합니다.</Text> : null}
    </View>
  );
}
