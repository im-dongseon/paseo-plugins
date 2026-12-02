import type { PluginServerContext } from "@getpaseo/plugin/server"
import { discover, fetchUsage, input } from "./server/ollama"

export default function contribute(server: PluginServerContext) {
  server.registerUsageSource({
    id: "ollama-cloud",
    label: "Ollama Cloud",
    input,
    discover,
    fetch: fetchUsage,
  })
  return () => {}
}
