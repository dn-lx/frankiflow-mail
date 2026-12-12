// German and English settings texts: account and keyboard shortcuts.
// Merged into SETTINGS_STRINGS by strings.ts.

export const SETTINGS_ACCOUNT_STRINGS = {
  // Account
  "settings.account.emailLabel": {
    de: "Angemeldete E-Mail",
    en: "Signed-in email",
  },
  "settings.account.modeLabel": {
    de: "Modus",
    en: "Mode",
  },
  "settings.account.modeDemo": {
    de: "Demo-Modus",
    en: "Demo mode",
  },
  "settings.account.modeLive": {
    de: "Live (Supabase)",
    en: "Live (Supabase)",
  },
  "settings.account.roleLabel": {
    de: "Rolle",
    en: "Role",
  },
  "settings.account.roleAdmin": {
    de: "Administrator",
    en: "Administrator",
  },
  "settings.account.roleMember": {
    de: "Mitglied",
    en: "Member",
  },
  "settings.account.demoUsersLink": {
    de: "Demo-Testbenutzer verwalten",
    en: "Manage demo test users",
  },
  "settings.account.passwordHeading": {
    de: "Passwort ändern",
    en: "Change password",
  },
  "settings.account.newPassword": {
    de: "Neues Passwort",
    en: "New password",
  },
  "settings.account.repeatPassword": {
    de: "Neues Passwort wiederholen",
    en: "Repeat new password",
  },
  "settings.account.showPassword": {
    de: "Passwort anzeigen",
    en: "Show password",
  },
  "settings.account.hidePassword": {
    de: "Passwort verbergen",
    en: "Hide password",
  },
  "settings.account.passwordMinHint": {
    de: "Mindestens {min} Zeichen.",
    en: "At least {min} characters.",
  },
  "settings.account.strengthLabel": {
    de: "Passwortstärke: {level}",
    en: "Password strength: {level}",
  },
  "settings.account.strengthWeak": {
    de: "Schwach (mind. {min} Zeichen erforderlich)",
    en: "Weak (at least {min} characters required)",
  },
  "settings.account.strengthFair": {
    de: "Ausreichend",
    en: "Fair",
  },
  "settings.account.strengthGood": {
    de: "Gut",
    en: "Good",
  },
  "settings.account.strengthStrong": {
    de: "Stark",
    en: "Strong",
  },
  "settings.account.passwordTooShort": {
    de: "Das Passwort muss mindestens 8 Zeichen lang sein.",
    en: "Password must be at least 8 characters long.",
  },
  "settings.account.passwordTooShortLive": {
    de: "Das Passwort muss im Live-Modus mindestens 12 Zeichen lang sein.",
    en: "Password must be at least 12 characters long in live mode.",
  },
  "settings.account.passwordErrorGeneric": {
    de: "Das Passwort konnte nicht geändert werden.",
    en: "Password could not be updated.",
  },
  "settings.account.passwordMismatch": {
    de: "Die beiden Passwörter stimmen nicht überein.",
    en: "The passwords do not match.",
  },
  "settings.account.passwordSaveBtn": {
    de: "Passwort aktualisieren",
    en: "Update password",
  },
  "settings.account.passwordSavedToast": {
    de: "Dein Passwort wurde erfolgreich geändert.",
    en: "Your password has been updated.",
  },
  "settings.account.passwordError": {
    de: "Das Passwort konnte nicht geändert werden. Im Live-Modus sind mindestens 12 Zeichen erforderlich.",
    en: "Password could not be updated. Live mode requires at least 12 characters.",
  },
  "settings.account.signedOutToast": {
    de: "Du wurdest abgemeldet.",
    en: "You have been signed out.",
  },

  // Keyboard shortcuts
  "settings.shortcuts.desc": {
    de: "Tastenkürzel sind im gesamten Postfach aktiv, solange kein Textfeld fokussiert ist.",
    en: "Keyboard shortcuts work across the mailbox whenever focus is not inside a text field.",
  },
  "settings.shortcuts.nextPrev": {
    de: "Nächste / vorherige Konversation in der Liste",
    en: "Next / previous thread in list",
  },
  "settings.shortcuts.open": {
    de: "Ausgewählte Konversation öffnen",
    en: "Open selected thread",
  },
  "settings.shortcuts.back": {
    de: "Zurück zur Konversationsliste",
    en: "Back to thread list",
  },
  "settings.shortcuts.compose": {
    de: "Neue E-Mail verfassen",
    en: "Compose new message",
  },
  "settings.shortcuts.search": {
    de: "Suchfeld fokussieren",
    en: "Focus search field",
  },
  "settings.shortcuts.archive": {
    de: "Archivieren",
    en: "Archive thread",
  },
  "settings.shortcuts.delete": {
    de: "In den Papierkorb verschieben",
    en: "Move to trash",
  },
  "settings.shortcuts.star": {
    de: "Stern setzen oder entfernen",
    en: "Star or unstar",
  },
  "settings.shortcuts.reply": {
    de: "Antworten",
    en: "Reply",
  },
  "settings.shortcuts.replyAll": {
    de: "Allen antworten",
    en: "Reply all",
  },
  "settings.shortcuts.forward": {
    de: "Weiterleiten",
    en: "Forward",
  },
  "settings.shortcuts.help": {
    de: "Tastenkürzel-Übersicht anzeigen",
    en: "Show keyboard shortcuts help",
  },
  "settings.shortcuts.send": {
    de: "Nachricht im Composer absenden",
    en: "Send message in composer",
  },
} as const;
