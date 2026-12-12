// German and English settings texts: text editor, signatures and templates.
// Merged into SETTINGS_STRINGS by strings.ts.

export const SETTINGS_CONTENT_STRINGS = {
  // Rich Editor
  "settings.editor.bold": {
    de: "Fett",
    en: "Bold",
  },
  "settings.editor.italic": {
    de: "Kursiv",
    en: "Italic",
  },
  "settings.editor.underline": {
    de: "Unterstrichen",
    en: "Underline",
  },
  "settings.editor.bulleted": {
    de: "Aufzählung",
    en: "Bulleted list",
  },
  "settings.editor.numbered": {
    de: "Nummerierte Liste",
    en: "Numbered list",
  },
  "settings.editor.quote": {
    de: "Zitat",
    en: "Quote",
  },
  "settings.editor.clear": {
    de: "Formatierung entfernen",
    en: "Clear formatting",
  },
  "settings.editor.fontSize": {
    de: "Schriftgröße",
    en: "Font size",
  },
  "settings.editor.sizeSmall": {
    de: "Klein",
    en: "Small",
  },
  "settings.editor.sizeNormal": {
    de: "Normal",
    en: "Normal",
  },
  "settings.editor.sizeLarge": {
    de: "Groß",
    en: "Large",
  },
  "settings.editor.sizeXLarge": {
    de: "Sehr groß",
    en: "Extra large",
  },
  "settings.editor.link": {
    de: "Link einfügen",
    en: "Insert link",
  },
  "settings.editor.linkUrlLabel": {
    de: "Link-Adresse (https:// oder mailto:)",
    en: "Link URL (https:// or mailto:)",
  },
  "settings.editor.linkUrlPlaceholder": {
    de: "https://frankiflow.de",
    en: "https://frankiflow.de",
  },
  "settings.editor.linkInsert": {
    de: "Einfügen",
    en: "Insert",
  },
  "settings.editor.linkInvalid": {
    de: "Bitte gib eine gültige http(s)://- oder mailto:-Adresse ein.",
    en: "Please enter a valid http(s):// or mailto: address.",
  },

  // Signatures
  "settings.signatures.desc": {
    de: "Richte für jedes Postfach eine eigene HTML-Signatur ein.",
    en: "Configure a signature for each mailbox.",
  },
  "settings.signatures.mailboxLabel": {
    de: "Postfach auswählen",
    en: "Select mailbox",
  },
  "settings.signatures.editorLabel": {
    de: "Signaturtext",
    en: "Signature content",
  },
  "settings.signatures.defaultToggle": {
    de: "Als Standard-Signatur für dieses Postfach aktivieren",
    en: "Use as default signature for this mailbox",
  },
  "settings.signatures.defaultToggleDesc": {
    de: "Wird beim Verfassen neuer Nachrichten automatisch eingefügt.",
    en: "Automatically inserted when composing new messages.",
  },
  "settings.signatures.saveBtn": {
    de: "Signatur speichern",
    en: "Save signature",
  },
  "settings.signatures.savedToast": {
    de: "Signatur gespeichert.",
    en: "Signature saved.",
  },
  "settings.signatures.defaultGreeting": {
    de: "Mit freundlichen Grüßen",
    en: "Kind regards",
  },
  "settings.signatures.emptyTitle": {
    de: "Keine Postfächer verfügbar",
    en: "No mailboxes available",
  },
  "settings.signatures.emptyText": {
    de: "Deinem Konto sind aktuell keine Postfächer zugewiesen.",
    en: "No mailboxes are currently assigned to your account.",
  },

  // Templates
  "settings.templates.desc": {
    de: "Wiederkehrende Antworten als Vorlagen speichern und im Composer mit einem Klick einfügen.",
    en: "Save recurring replies as templates and insert them in the composer with one click.",
  },
  "settings.templates.newBtn": {
    de: "Neue Vorlage",
    en: "New template",
  },
  "settings.templates.emptyTitle": {
    de: "Noch keine Vorlagen",
    en: "No templates yet",
  },
  "settings.templates.emptyText": {
    de: "Erstelle eine Vorlage für häufige Antworten wie Angebote oder Terminbestätigungen.",
    en: "Create a template for frequent replies like quotes or appointment confirmations.",
  },
  "settings.templates.formCreateTitle": {
    de: "Neue Vorlage erstellen",
    en: "Create new template",
  },
  "settings.templates.formEditTitle": {
    de: "Vorlage bearbeiten",
    en: "Edit template",
  },
  "settings.templates.nameLabel": {
    de: "Vorlagenname",
    en: "Template name",
  },
  "settings.templates.namePlaceholder": {
    de: "z. B. Erstangebot Büroreinigung",
    en: "e.g. Initial office cleaning quote",
  },
  "settings.templates.subjectLabel": {
    de: "Betreff",
    en: "Subject",
  },
  "settings.templates.subjectPlaceholder": {
    de: "z. B. Ihr unverbindliches Angebot von FrankiFlow",
    en: "e.g. Your quote from FrankiFlow",
  },
  "settings.templates.bodyLabel": {
    de: "Nachrichtentext",
    en: "Template body",
  },
  "settings.templates.saveBtn": {
    de: "Vorlage speichern",
    en: "Save template",
  },
  "settings.templates.editBtn": {
    de: "Bearbeiten",
    en: "Edit",
  },
  "settings.templates.deleteBtn": {
    de: "Löschen",
    en: "Delete",
  },
  "settings.templates.validationError": {
    de: "Bitte gib mindestens einen Namen für die Vorlage ein.",
    en: "Please enter at least a name for the template.",
  },
  "settings.templates.savedToast": {
    de: "Vorlage „{name}“ wurde gespeichert.",
    en: 'Template "{name}" saved.',
  },
  "settings.templates.deletedToast": {
    de: "Vorlage wurde gelöscht.",
    en: "Template deleted.",
  },
  "settings.templates.deleteConfirmTitle": {
    de: "Vorlage löschen?",
    en: "Delete template?",
  },
  "settings.templates.deleteConfirmText": {
    de: "Möchtest du die Vorlage „{name}“ wirklich unwiderruflich löschen?",
    en: 'Are you sure you want to permanently delete the template "{name}"?',
  },
} as const;
