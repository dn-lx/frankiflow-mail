// All settings texts in German and English. Importing this file registers them;
// the settings components do that.

import { registerStrings } from "@/lib/i18n";
import { SETTINGS_GENERAL_STRINGS } from "./strings-general";
import { SETTINGS_CONTENT_STRINGS } from "./strings-content";
import { SETTINGS_ACCOUNT_STRINGS } from "./strings-account";

export const SETTINGS_STRINGS = {
  ...SETTINGS_GENERAL_STRINGS,
  ...SETTINGS_CONTENT_STRINGS,
  ...SETTINGS_ACCOUNT_STRINGS,
} as const;

registerStrings(SETTINGS_STRINGS);
