import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { SessionsScreen } from "./client/sessions";

function HermesSessionsItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="MessagesSquare"
      active={currentScreen?.screenId === "hermes-sessions"}
      onPress={() => openScreen({ screenId: "hermes-sessions" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addScreen({ id: "hermes-sessions", title: "Hermes 세션", Component: SessionsScreen });
  client.addSidebarHeaderItem({ id: "hermes-sessions", title: "Hermes 세션", Component: HermesSessionsItem });
  return () => {};
}
