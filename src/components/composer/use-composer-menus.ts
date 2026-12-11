// The template menu and the combined menu used on narrow screens.
import { type MenuItem } from "../ui/menu";
import type { Resources } from "./composer-window";
import type { Template } from "../../lib/backend/types";
import type { TranslateVars } from "../../lib/i18n";

export function useComposerMenus({
  resources,
  insertTemplate,
  t,
  scheduleItems,
  sending,
  offlineLive,
}: {
  resources: Resources;
  insertTemplate: (tpl: Template) => void;
  t: (key: string, vars?: TranslateVars | undefined) => string;
  scheduleItems: MenuItem[];
  sending: boolean;
  offlineLive: boolean;
}) {
  const templateItems: MenuItem[] = resources.templates.length
    ? resources.templates.map((tpl) => ({
        id: tpl.id,
        label: tpl.name,
        onSelect: () => insertTemplate(tpl),
      }))
    : [
        {
          id: "none",
          label: t("composer.templates.none"),
          onSelect: () => undefined,
          disabled: true,
        },
      ];

  const moreItems: MenuItem[] = [
    ...scheduleItems.map((item): MenuItem =>
      "separator" in item
        ? { id: `schedule-${item.id}`, separator: true }
        : {
            ...item,
            id: `schedule-${item.id}`,
            label: t("composer.more.scheduleItem", { when: item.label }),
            disabled: item.disabled || sending || offlineLive,
          },
    ),
    { id: "more-sep", separator: true },
    ...templateItems.map((item): MenuItem =>
      "separator" in item
        ? item
        : {
            ...item,
            id: `template-${item.id}`,
            icon: "file",
            label: item.disabled
              ? item.label
              : t("composer.more.templateItem", { name: item.label }),
          },
    ),
  ];

  return {
    templateItems,
    moreItems,
  };
}
