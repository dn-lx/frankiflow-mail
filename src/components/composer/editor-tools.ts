// The buttons of the writing window toolbar. Used by EditorToolbar and RichEditor.

import type { IconName } from "../ui/icon";

export type Command =
  "bold" | "italic" | "underline" | "insertUnorderedList" | "insertOrderedList";

export interface ToolButton {
  id: string;
  icon?: IconName;
  labelKey: string;
  shortcut?: string;
  command?: Command;
}

/** Ctrl / Cmd letters that format the selection (Ctrl+K for links is handled separately). */
export const SHORTCUT_COMMANDS: Record<string, Command | undefined> = {
  b: "bold",
  i: "italic",
  u: "underline",
};

export const TOOLS: ToolButton[] = [
  {
    id: "bold",
    icon: "bold",
    labelKey: "composer.tool.bold",
    shortcut: "B",
    command: "bold",
  },
  {
    id: "italic",
    icon: "italic",
    labelKey: "composer.tool.italic",
    shortcut: "I",
    command: "italic",
  },
  {
    id: "underline",
    icon: "underline",
    labelKey: "composer.tool.underline",
    shortcut: "U",
    command: "underline",
  },
  {
    id: "ul",
    icon: "list",
    labelKey: "composer.tool.bulleted",
    command: "insertUnorderedList",
  },
  {
    id: "ol",
    icon: "list-ordered",
    labelKey: "composer.tool.numbered",
    command: "insertOrderedList",
  },
  { id: "link", icon: "link", labelKey: "composer.tool.link", shortcut: "K" },
  { id: "quote", icon: "quote", labelKey: "composer.tool.quote" },
  { id: "clear", labelKey: "composer.tool.clear" },
];
