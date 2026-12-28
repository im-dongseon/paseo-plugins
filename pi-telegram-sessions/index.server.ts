import type { PluginServerContext } from "@getpaseo/plugin/server";
import { seedSession } from "./server/seed";
import { listSessions, readTranscript } from "./server/sessions";
import { listRpc, seedRpc, transcriptRpc } from "./shared/sessions";

export default function contribute(server: PluginServerContext) {
  server.handle(listRpc, listSessions);
  server.handle(transcriptRpc, readTranscript);
  server.handle(seedRpc, seedSession);
  return () => {};
}
