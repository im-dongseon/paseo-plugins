import type { PluginServerContext } from "@getpaseo/plugin/server";
import { listSessions, readTranscript } from "./server/sessions";
import { seedSession } from "./server/seed";
import { listSessionsRpc, seedRpc, transcriptRpc } from "./shared/sessions";

export default function contribute(server: PluginServerContext) {
  server.handle(listSessionsRpc, listSessions);
  server.handle(transcriptRpc, readTranscript);
  server.handle(seedRpc, seedSession);
  return () => {};
}
