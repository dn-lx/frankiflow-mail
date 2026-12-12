# How FrankiFlow Mail works

This guide is for someone who is new to code and wants to direct AI agents to change this app.
It uses short sentences and many pictures. It describes the `develop` branch.

**Contents**

1. [The app in one minute](#1-the-app-in-one-minute)
2. [Words you need](#2-words-you-need)
3. [The whole system](#3-the-whole-system)
4. [Folder map](#4-folder-map)
5. [The most important idea: one contract, two backends](#5-the-most-important-idea-one-contract-two-backends)
6. [The screens and how they fit together](#6-the-screens-and-how-they-fit-together)
7. [The database](#7-the-database)
8. [What happens when...](#8-what-happens-when)
9. [Safety rules built into the code](#9-safety-rules-built-into-the-code)
10. ["I want to change X, open file Y"](#10-i-want-to-change-x-open-file-y)
11. [How to run and test it](#11-how-to-run-and-test-it)
12. [Working with a coding agent](#12-working-with-a-coding-agent)
13. [Leftovers and known gaps](#13-leftovers-and-known-gaps)

---

## 1. The app in one minute

FrankiFlow Mail is a **webmail**: you read and write email in the browser.
It is for the FrankiFlow team. Some mailboxes are personal. Some are shared.

You can read, reply, send now or later, save drafts, search, label, snooze and archive.
An AI can help you write a mail or translate one.
There is also a **demo mode** with fake mail. It needs no server and sends nothing.

## 2. Words you need

Each word is explained once here. The rest of the guide just uses it.

| Word | Meaning |
|---|---|
| **Browser** | The program you view websites with (Chrome, Safari). Most of this app runs inside it. |
| **Frontend** | The part you see and click. Here it is in `src/`. |
| **Backend** | The part that stores data and does work you do not see. |
| **Server** | A computer on the internet that answers requests. |
| **Function** (Netlify Function) | A small program on a server. It runs only when somebody calls it. |
| **Netlify** | The company that hosts the website and runs the functions. |
| **Database** | Where the data lives, in tables (like spreadsheets). |
| **Neon** | The company that hosts our database. |
| **Neon Auth** | Neon's sign-in service. It checks passwords. |
| **Neon Data API** | A web door to the database. The browser can ask it for rows directly. |
| **Token** | A temporary digital pass. You get it when you sign in. Every request shows it. |
| **Row Level Security (RLS)** | Rules inside the database that decide which rows a user may see or change. |
| **Netlify Blobs** | File storage. We keep attachments there. |
| **Resend** | The outside service that actually sends and receives the email. |
| **Webhook** | A message another service sends to us when something happens, such as "new mail arrived". |
| **Gemini** | Google's AI model. We use it to write and translate text. |
| **API** | A set of commands one program offers to another. |
| **React** | The toolkit used to build the screens. |
| **Component** | One building block of a screen, such as a button or the mail list. |
| **Next.js** | The framework around React. Here it builds the site into plain files. |
| **TypeScript** | JavaScript with types. Types let the computer catch mistakes early. |
| **Hook** | A React function whose name starts with `use`. It holds data or behaviour a component needs. |
| **Polling** | Asking "anything new?" again and again on a timer. |
| **Sanitize** | Remove dangerous parts from text, especially from the HTML of a received mail. |
| **Branch** | A separate line of work in git (the tool that keeps the code history). |
| **Deploy** | Put a new version online. |

## 3. The whole system

```mermaid
flowchart LR
  You(["You"])

  subgraph Browser["Your browser"]
    App["The app<br>code from src/"]
  end

  subgraph Netlify
    Site["Website files"]
    AuthProxy["neon-auth function<br>sign-in relay"]
    SendFn["send-mail function"]
    AiFn["ai-mail function"]
    FilesFn["attachments function"]
    RecvFn["receive-mail function"]
    Blobs[("Netlify Blobs<br>attachment files")]
  end

  subgraph Neon
    Auth["Neon Auth<br>checks passwords"]
    DataApi["Neon Data API"]
    DB[("Database<br>protected by RLS")]
  end

  Resend["Resend<br>email service"]
  Gemini["Google Gemini<br>AI"]
  World(["Other people's mail"])

  You --> App
  Site -- "loads the app" --> App
  App -- "sign in" --> AuthProxy --> Auth
  App -- "read and change mail data" --> DataApi --> DB
  App -- "send this mail" --> SendFn
  App -- "write or translate" --> AiFn
  App -- "up and download files" --> FilesFn
  SendFn --> DataApi
  SendFn --> Resend
  SendFn --> Blobs
  AiFn --> Gemini
  FilesFn --> Blobs
  FilesFn --> DataApi
  Resend <--> World
  Resend -- "webhook: new mail" --> RecvFn
  RecvFn --> DB
  RecvFn --> Blobs
```

Three things to remember:

1. **Reading mail does not need our own server code.** The browser asks the Neon Data API directly. RLS makes sure you only get your own rows.
2. **Anything that needs a secret key goes through a function.** Sending, AI and receiving all work this way. A secret key must never be in the browser.
3. **New mail comes in from the side.** Resend calls our `receive-mail` function. Your browser finds the new mail the next time it polls (every 10 seconds while the tab is visible).

## 4. Folder map

```mermaid
flowchart TD
  Root["frankiflow-mail"]
  Root --> Src["src/<br>THE APP (frontend)"]
  Root --> Net["netlify/<br>THE SERVER side"]
  Root --> NeonDir["neon/<br>database rules"]
  Root --> Tests["tests/ and e2e/<br>automatic checks"]
  Root --> Docs["docs/<br>explanations"]
  Root --> Supa["supabase/<br>MIXED: see note"]
  Root --> Legacy["legacy/<br>LEFTOVER old app"]

  Src --> AppDir["app/<br>one folder per page"]
  Src --> Comp["components/<br>parts of the screens"]
  Src --> Lib["lib/<br>logic without screens"]
  Src --> Styles["styles/<br>colours and spacing"]

  Comp --> C1["shell: frame, sidebar, top bar"]
  Comp --> C2["list: list of conversations"]
  Comp --> C3["reader: shows one conversation"]
  Comp --> C4["composer: writing window"]
  Comp --> C5["settings, auth, ui, providers"]

  Lib --> L1["backend/types.ts: the contract"]
  Lib --> L2["backend/supabase: real data (Neon!)"]
  Lib --> L3["backend/demo: fake data"]
  Lib --> L4["mail: search, addresses, cleaning HTML"]

  Net --> N1["functions/: the web addresses"]
  Net --> N2["lib/: shared server code"]
```

Two names are confusing. Read this twice.

- **`src/lib/backend/supabase/` talks to Neon, not Supabase.** The app moved to Neon but the folder kept its old name.
- **`supabase/functions/send-mail/handler.mjs` and `supabase/functions/ai-mail/handler.mjs` are still in use.** The Netlify functions load them. They hold the real logic for sending and for AI, together with the files next to them (`attachments.mjs`, `request.mjs`, `prompts.mjs`). The other files in `supabase/` serve the old Supabase production setup.

## 5. The most important idea: one contract, two backends

The screens never talk to the database themselves.
They talk to one list of commands called `MailBackend`, in `src/lib/backend/types.ts`.
For example: `listThreads`, `getThread`, `saveDraft`, `send`.

Two pieces of code follow that contract.

```mermaid
flowchart TD
  Screens["Screens<br>src/components"] -- "calls commands such as send()" --> Contract{{"MailBackend contract<br>lib/backend/types.ts"}}
  Pick["lib/backend/index.ts<br>picks the mode"] -.-> Contract
  Contract --> Live["Live backend<br>lib/backend/supabase/index.ts"]
  Contract --> Demo["Demo backend<br>lib/backend/demo/index.ts"]
  Live --> Real[("Neon, Netlify functions, Resend")]
  Demo --> Local[("Your browser's local storage<br>fake mail")]
```

Why this matters to you:

- Demo mode is a safe playground. Add `?demo=1` to the address.
- A new feature that needs data usually means three changes: the contract, the live backend, and the demo backend. Tell your agent to do all three.

## 6. The screens and how they fit together

There are only a few pages.

| Address | What you see | File |
|---|---|---|
| `/` | Nothing. It forwards you. | `src/app/page.tsx` |
| `/login/` | Sign in | `src/components/auth/login-view.tsx` |
| `/mail/` | The mail program | `src/app/mail/page.tsx` |
| `/settings/` | Your settings | `src/components/settings/settings-view.tsx` |
| `/demo-admin/` | Manage fake users (demo only) | `src/components/auth/demo-admin-view.tsx` |

This is how the components sit inside each other.

```mermaid
flowchart TD
  Layout["app/layout.tsx<br>wraps every page"] --> AppProv["AppProvider<br>who you are, settings, language, theme"]
  AppProv --> Toast["ToastProvider<br>small pop-up messages"]
  Toast --> Login["LoginView"]
  Toast --> Settings["SettingsView"]
  Toast --> MailPage["mail/page.tsx"]

  MailPage --> CompProv["ComposerProvider<br>manages writing windows"]
  CompProv --> Shell["AppShell<br>the three columns and keyboard shortcuts"]
  CompProv --> Window["ComposerWindow<br>up to 3 at once"]

  Shell --> Sidebar["Sidebar<br>folders and labels"]
  Shell --> TopBar["TopBar<br>search"]
  Shell --> List["ThreadList<br>conversations"]
  Shell --> Reader["ThreadReader<br>open conversation"]

  List --> Row["ThreadRow<br>one line"]
  Reader --> Msg["MessageView<br>one mail"]
  Msg --> Frame["SafeHtmlFrame<br>locked box for mail HTML"]

  Window --> Rec["RecipientInput<br>To, Cc, Bcc"]
  Window --> Editor["RichEditor<br>the text box"]
  Window --> Ai["AiPanel<br>AI help"]
```

A **thread** is one conversation: a mail and all its replies.

**Where does the screen remember what is open?** In the address bar.
`/mail/?f=sent&t=abc` means "folder Sent, conversation abc".
The code for this is `src/components/shell/view.ts`.

| Letter | Meaning |
|---|---|
| `m` | mailbox |
| `f` | folder |
| `l` | label |
| `q` | search text |
| `r` | quick filter (unread, starred...) |
| `t` | open conversation |

## 7. The database

All table names start with `frankiflow_mail_`. The picture leaves that start out.
It is built from `docs/v2/schema-mail.md` (a saved description of the tables) and `neon/access.sql` (the rules).
The repository has no file that creates the tables, so check the real database before you rely on a detail.

```mermaid
erDiagram
  users {
    uuid user_id PK
    text email
    text role
    boolean active
  }
  accounts {
    uuid id PK
    text address
    text display_name
    boolean is_primary
  }
  user_accounts {
    uuid user_id PK
    uuid account_id PK
    boolean can_send
    boolean is_default
  }
  threads {
    uuid id PK
    text subject
    timestamp last_message_at
    int message_count
  }
  messages {
    uuid id PK
    uuid thread_id FK
    uuid account_id FK
    text direction
    text folder
    text from_address
    text subject
    boolean is_read
    boolean is_starred
  }
  attachments {
    uuid id PK
    uuid message_id FK
    text filename
    int size_bytes
    text storage_path
  }
  labels {
    uuid id PK
    text name
    text color
  }
  message_labels {
    uuid message_id PK
    uuid label_id PK
  }
  settings {
    uuid user_id PK
    text theme
    text density
  }
  signatures {
    uuid id PK
    uuid user_id
    uuid account_id FK
    text html_body
  }
  templates {
    uuid id PK
    text name
    uuid created_by
    boolean is_shared
  }
  contacts {
    uuid id PK
    text email
    int use_count
  }

  users ||--o{ user_accounts : "may use"
  accounts ||--o{ user_accounts : "is shared with"
  accounts ||--o{ messages : "holds"
  threads ||--o{ messages : "groups"
  messages ||--o{ attachments : "has"
  messages ||--o{ message_labels : "tagged by"
  labels ||--o{ message_labels : "used in"
  users ||--o| settings : "has"
  users ||--o{ signatures : "writes"
  accounts ||--o{ signatures : "used for"
  users ||--o{ templates : "creates"
```

How to read it: `||--o{` means "one to many". One thread groups many messages.

In plain words:

| Table | What it holds |
|---|---|
| `users` | People who may use the app. `active` must be true. |
| `accounts` | Mailboxes, such as a personal or a shared address. |
| `user_accounts` | Who may use which mailbox, and who may send from it. |
| `messages` | Every mail: received, sent, and drafts. The most important table. |
| `threads` | Conversations. |
| `attachments` | One row per file. The file itself is in Netlify Blobs. |
| `labels`, `message_labels` | Coloured tags, and which mail has which tag. |
| `settings`, `signatures`, `templates`, `contacts` | Your preferences and helpers. |

The database also has `filters`, `events`, `meetings` and `push_subscriptions`. The new app does not use them.

A mail moves between **folders** like this:

```mermaid
stateDiagram-v2
  [*] --> inbox : mail arrives
  [*] --> drafts : you start writing
  drafts --> sent : you send
  drafts --> scheduled : you send later
  scheduled --> drafts : you cancel
  inbox --> archive : archive
  inbox --> snoozed : snooze
  snoozed --> inbox : time is up
  inbox --> spam : mark as spam
  inbox --> trash : delete
  archive --> inbox : move back
  trash --> inbox : move back
  trash --> [*] : delete forever
```

"Starred" is not a folder. It is a yes/no mark on a mail.

## 8. What happens when...

### 8.1 You sign in

```mermaid
sequenceDiagram
  actor You
  participant Login as LoginView
  participant Live as Live backend
  participant Proxy as neon-auth function
  participant Auth as Neon Auth
  participant Data as Neon Data API

  You->>Login: type email and password
  Login->>Live: signIn(email, password)
  Live->>Proxy: check this password
  Proxy->>Auth: pass it on
  Auth-->>Live: yes, here is your token
  Live->>Data: is this user active in the users table?
  alt active
    Data-->>Live: yes, role is member or admin
    Live-->>Login: ok
    Login-->>You: open /mail/
  else not active or unknown
    Live->>Auth: sign out again
    Live-->>Login: not authorized
    Login-->>You: show an error
  end
```

The relay function exists because Neon Auth refuses requests that come through a normal Netlify forwarding rule.

### 8.2 A mail arrives

```mermaid
sequenceDiagram
  participant Sender as Someone
  participant Resend
  participant Fn as receive-mail function
  participant DB as Database
  participant Blobs as Netlify Blobs
  participant App as Your browser

  Sender->>Resend: sends an email to us
  Resend->>Fn: webhook "email.received"
  Fn->>Fn: check the signature (is it really Resend?)
  Fn->>DB: do we have this mail already?
  Fn->>Resend: give me the full mail
  Fn->>DB: is it a reply to a known mail?
  Fn->>DB: which mailbox is it for?
  Fn->>DB: save thread and message in the inbox
  loop each attachment
    Fn->>Resend: download the file
    Fn->>Blobs: store the file
    Fn->>DB: save an attachment row
  end
  Fn-->>Resend: OK
  App->>DB: every 10 seconds: anything new?
  DB-->>App: the new mail
```

The code is in `netlify/lib/receive-mail.mjs`.
If the mail is for no known mailbox, it is ignored.

### 8.3 You send a mail

```mermaid
sequenceDiagram
  actor You
  participant Win as ComposerWindow
  participant Prov as ComposerProvider
  participant Live as Live backend
  participant Fn as send-mail function
  participant DB as Database
  participant Resend

  You->>Win: press Send
  Win->>Live: save the draft first
  Win->>Prov: please send this
  Prov-->>You: "Sending..." with an Undo button
  Note over Prov: waits a few seconds (your setting)
  Prov->>Live: send(draft)
  Live->>Fn: one request, with your token
  Fn->>DB: are you allowed to send from this mailbox?
  Fn->>DB: keep a safety copy as a draft
  Fn->>Resend: send it
  alt Resend accepted it
    Fn->>DB: move the copy to Sent
    Fn-->>Live: ok
    Live->>DB: delete your old draft, remember the contact
    Prov-->>You: "Sent"
  else clearly refused
    Fn->>DB: remove the safety copy
    Fn-->>Live: failed
    Prov-->>You: error, the window opens again
  else nobody knows
    Fn-->>Live: unconfirmed
    Prov-->>You: "Please check Sent before trying again"
  end
```

**Important rule:** the app never sends a second time by itself.
Sending twice is worse than asking you to check.

### 8.4 You ask the AI for help

```mermaid
sequenceDiagram
  actor You
  participant Panel as AiPanel or MessageView
  participant Live as Live backend
  participant Fn as ai-mail function
  participant Gemini

  You->>Panel: "write a polite reply" or "translate"
  Panel->>Live: aiGenerate or aiTranslate
  Live->>Fn: request with your token
  Fn->>Fn: signed in? text not too long? not too many requests?
  Fn->>Gemini: the instruction and the text
  Gemini-->>Fn: the answer
  Fn-->>Live: the answer, checked
  Live-->>Panel: show it
  You->>Panel: you decide whether to use it
```

The AI never sends mail. It only suggests text.

## 9. Safety rules built into the code

Ask your agent to keep these. They look like extra work, but each one prevents a real problem.

| Rule | Why | Where |
|---|---|---|
| The database decides who sees what (RLS). | Browser code can be changed by anyone. The database cannot. | `neon/access.sql` |
| Secret keys stay in Netlify settings. Never in a file. | A key in the code can be stolen. The build also fails. | Netlify variables |
| Mail HTML is cleaned and shown in a locked box. | A received mail could contain harmful code. | `lib/mail/sanitize*.ts`, `reader/safe-html-frame.tsx` |
| Remote images are blocked until you allow them. | They tell the sender you opened the mail. | same files |
| Never resend automatically. | Avoids sending a mail twice. | `composer/use-send-queue.ts`, both send files |
| Incoming webhooks need a valid signature. | Otherwise anyone could fake a mail. | `netlify/lib/receive-mail.mjs` |
| Text given to the AI is marked as data. | A mail could try to give the AI orders. | `ai-mail/prompts.mjs` |

The secret and setting names the server uses (names only): `NEON_AUTH_URL`, `NEXT_PUBLIC_NEON_DATA_API_URL`, `DATABASE_URL`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL` (optional).

## 10. "I want to change X, open file Y"

Paths start at `src/` unless they begin with `netlify/`, `supabase/` or `neon/`.

| I want to change... | Open this |
|---|---|
| Colours, fonts, spacing | `styles/tokens.css` (read `DESIGN.md` first) |
| Any text on screen (German or English) | the `strings.ts` file in that component folder (settings: `components/settings/strings-*.ts`); shared text in `lib/i18n.ts` |
| The sign-in page | `components/auth/login-view.tsx` |
| The left sidebar | `components/shell/sidebar.tsx` |
| The search box | `components/shell/top-bar.tsx` |
| What search words like `is:unread` do | `lib/mail/search.ts`, `lib/backend/supabase/message-query.ts`, `lib/backend/demo/search.ts` |
| Keyboard shortcuts | `components/shell/use-shell-shortcuts.ts`, `shell/shortcut-actions.ts`, `components/reader/use-reader-shortcuts.ts`, list of them in `shell/shortcut-help.tsx` |
| How the mail list looks | `components/list/thread-list.tsx`, `thread-list-header.tsx`, `thread-list-body.tsx`, `thread-row.tsx` |
| Archive, delete, snooze from the list | `components/list/use-thread-actions.ts`, which puts together `use-move-actions.ts`, `use-flag-actions.ts`, `use-label-action.ts`, `use-removal-actions.ts` |
| The buttons above an open mail | `components/reader/reader-toolbar.tsx`; what they do is in `use-reader-actions.ts`, their menus in `use-reader-menus.ts` |
| How one mail is shown | `components/reader/message-view.tsx` |
| The writing window | `components/composer/composer-form.tsx` (what you see), `use-composer-form.ts` (its logic), `composer-fields.tsx` (To and Subject), `composer-footer.tsx` (Send bar) |
| Sending, saving drafts, attaching files | `components/composer/use-send-actions.ts`, `use-draft-autosave.ts`, `use-composer-files.ts` |
| Undo send, "Sent" messages | `components/composer/use-send-queue.ts` |
| The text editor buttons | `components/composer/editor-tools.ts`, `editor-toolbar.tsx` |
| The settings page | `components/settings/settings-view.tsx`; one `*-section.tsx` file per section; the list of sections is in `sections.ts` |
| How data is read or saved | `lib/backend/supabase/` (live) and `lib/backend/demo/` (demo). `index.ts` puts the parts together; `message-methods.ts`, `preference-methods.ts` and the other files do the work |
| How database columns are named in code | `lib/backend/supabase/map.ts` |
| Fake demo mails | `lib/backend/demo/seed-messages-*.ts`; mailboxes, labels, signatures, templates and contacts in `seed-directory.ts` |
| What happens on sending | `supabase/functions/send-mail/handler.mjs` |
| What happens on receiving | `netlify/lib/receive-mail.mjs` |
| What the AI is told to do | `supabase/functions/ai-mail/prompts.mjs` |
| Who may see or change data | `neon/access.sql` (be very careful) |
| Buttons, dialogs, menus used everywhere | `components/ui/` |

## 11. How to run and test it

You need Node.js (version 22.6 or newer), the program that runs JavaScript outside the browser.
Type these commands in a terminal, inside the project folder.

```bash
npm install          # once: download the building blocks
npm run dev          # start the app on your computer
```

The terminal prints a local address. Open it and add `/login/?demo=1`.
Demo mode has a button that fills in the demo login for you.
Real sign-in needs the Netlify functions and settings, so use the `develop` test website for that.

| Command | What it checks |
|---|---|
| `npm run typecheck` | Do the types fit together? |
| `npm test` | Small tests of the logic (`tests/`). |
| `npm run build` | Can the website be built? |
| `npm run e2e` | A robot clicks through the demo app (`e2e/`). Run `npm run build` first. |
| `npm run test:edge` | Tests of the AI and send logic. |

The first time, `npm run e2e` may ask you to install test browsers.

How a change reaches users:

```mermaid
flowchart LR
  Ask["You describe<br>the change"] --> Agent["Agent edits<br>the code"]
  Agent --> Check{"typecheck, test,<br>build pass?"}
  Check -- "no" --> Agent
  Check -- "yes" --> Dev["push to develop"]
  Dev --> TestSite["Netlify updates<br>the test website"]
  TestSite --> Try{"You try it.<br>Good?"}
  Try -- "no" --> Ask
  Try -- "yes" --> Approve["You approve with the label<br>production-approved"]
  Approve --> Main["main = real users"]
```

`develop` uses its own Neon database branch. Production (`main`) still runs on Supabase.

## 12. Working with a coding agent

Four habits help a lot:

1. Say **what you want to see**, not how to code it.
2. Name the **screen or file** if you know it (use the table above).
3. Say **what must not change**.
4. Ask it to **run the checks and show you** the result.

Five example prompts you can copy:

> 1. "In the mail list, show the sender's name in bold when the mail is unread. Change only the look. Run typecheck, tests and build, then show me a screenshot in demo mode."

> 2. "Add a keyboard shortcut `m` that marks the open conversation as unread. Also add it to the shortcut help window, in German and English."

> 3. "Explain, without changing anything, what happens when I press 'snooze'. List the files in order and use simple words."

> 4. "When sending fails, the error message is unclear. Make it say what I should do next. Do not change how sending works. Never send a real email while testing."

> 5. "Add a 'Copy address' button next to the sender in an open mail. Follow DESIGN.md. Make it work in demo mode and live mode, add a test if there is logic, and push to develop."

Be extra careful, and ask for a plan first, when a change touches: sending, receiving, sign-in, or `neon/access.sql`.

## 13. Leftovers and known gaps

**Leftovers** (old things that are still in the folder):

| Item | Status |
|---|---|
| `legacy/` | The old app. Not part of the new one. One test inside it still checks the current send logic (`npm run test:edge`). |
| `supabase/functions/*/index.ts`, `supabase/migrations/` | For the Supabase production setup. Not used on `develop`. |
| The folder name `src/lib/backend/supabase/` | Old name. The code uses Neon. |
| The "Stack" part of `README.md` | Describes the old app. |
| `docs/v2/SPEC.md` | The first plan for version 2. Written before Neon. |

**Not working yet on Neon** (from `neon/README.md` and the code):

- Changing your password inside the app always shows an error.
- Push notifications are not sent.
- Old attachment files were not copied from Supabase.
- A new user is not set up automatically.
- Large uploads are limited to about 6 MB per request.
- Nothing in this repository moves a scheduled mail from "Scheduled" to "Sent" after its time has passed.

For more about the database move, read `neon/README.md`.
