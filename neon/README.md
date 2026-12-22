# Neon setup

The app uses the Neon project `frankiflow-mail`, database branch `develop`.
Production uses the database branch `main`.

| Before the move | Now |
| --- | --- |
| Auth | Neon Auth, through `netlify/functions/neon-auth.mjs` |
| Tables and rules | Neon Data API, `neon/access.sql` |
| `send-mail`, `ai-mail` | `netlify/functions/`, same handler files |
| Attachment bucket | Netlify Blobs, `netlify/functions/attachments.mjs` |
| `receive-mail` | `netlify/functions/receive-mail.mjs` at `/api/receive-mail` |
| Realtime | a refresh every 60 seconds |

## To finish testing
1. Neon Console > Auth (branch `develop`): create your login with your mailbox address.
2. Run `neon/link-user.sql` with that address to attach your old data.
3. Netlify, branch `develop` only: set `RESEND_API_KEY` (sending) and `GEMINI_API_KEY` (AI).

## To switch on incoming mail
1. Netlify, branch `develop` only: set `DATABASE_URL`, `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`.
2. Resend: add a second webhook for `email.received`, `email.sent` and `email.delivered`
   (the last two store the Message-ID that threads replies) to
   `https://develop--frankiflow-mail.netlify.app/api/receive-mail`. Its signing secret is
   `RESEND_WEBHOOK_SECRET`.

## Not moved yet
- In-app account management is not available.
- New-mail notifications: the app can be installed to the home screen (`public/manifest.webmanifest`, start page
  `/mail/`) and registers `/sw.js` on every page without asking for permission. The worker has no fetch handler
  and caches nothing; it removes the old app's caches. A push message `{"language":"de"|"en"}` shows a generic
  "new mail" notification (no sender, subject or text) and a click focuses an open window or opens `/mail/`.
  Nothing subscribes or sends pushes yet: that needs a permission button in the app, a stored subscription and a
  sender with VAPID keys (secrets, owner approval).
- Old attachment files from before the move are not copied.
- Changing the password in the app returns an error.
- Attachment limits in the composer: 50 MiB per file, 60 MiB together, 14 files (images in the text count).
  Netlify requests are limited to about 6 MB, so when the files together are over 2 MiB, they are staged
  (uploaded in parts) before sending and the send request carries only their ids. Large draft files use the same chunked upload.
  Sent files stay in the private attachment store. A download link grants access to that file for seven days from the send time.
- Of the files, the largest are sent as download links (anyone with the link can download them for seven
  days) once more than 39,000,000 base64 characters of attachments would go into one mail; the composer
  warns before sending, other files are sent normally.
- New users are not set up automatically (there is no sign-up trigger).
