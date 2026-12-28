import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { SessionsScreen } from "./client/sessions";

function PiTelegramSessionsItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="MessagesSquare"
      active={currentScreen?.screenId === "pi-telegram-sessions"}
      onPress={() => openScreen({ screenId: "pi-telegram-sessions" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addScreen({ id: "pi-telegram-sessions", title: "pi 텔레그램", Component: SessionsScreen });
  client.addSidebarHeaderItem({
    id: "pi-telegram-sessions",
    title: "pi 텔레그램",
    Component: PiTelegramSessionsItem,
  });
  return () => {};
}
