// The provider's own texts (load errors and settings errors). Imported for its side
// effect by app-provider.

import { registerStrings } from "@/lib/i18n";

registerStrings({
  "app.resetDemo": { de: "Demo-Daten zurücksetzen", en: "Reset demo data" },
  "app.resetDemoHint": {
    de: "Die Demo-Daten in diesem Browser sind eventuell beschädigt. Zurücksetzen stellt die Beispieldaten wieder her.",
    en: "The demo data in this browser may be damaged. Resetting restores the sample data.",
  },
  "app.saveSettingsFailed": {
    de: "Die Einstellung konnte nicht gespeichert werden.",
    en: "The setting could not be saved.",
  },
  "app.settingsLoadError": {
    de: "Deine Einstellungen konnten nicht geladen werden. Änderungen gelten vorerst nur auf diesem Gerät.",
    en: "Your settings could not be loaded. Changes apply to this device only for now.",
  },
  "app.settingsNotLoaded": {
    de: "Die Einstellungen sind nicht geladen. Die Änderung wird gespeichert, sobald sie geladen sind.",
    en: "Settings are not loaded. The change is saved once they load.",
  },
});
