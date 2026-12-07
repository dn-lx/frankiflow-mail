# Neon test setup (branch db-migration)

The app uses the Neon project `frankiflow-mail`, database branch `db-migration`.
Production and `develop` still use Supabase.

| Supabase | Here |
| --- | --- |
| Auth | Neon Auth, through `netlify/functions/neon-auth.mjs` |
| Tables and rules | Neon Data API, `neon/access.sql` |
| `send-mail`, `ai-mail` | `netlify/functions/`, same handler files |
| Attachment bucket | Netlify Blobs, `netlify/functions/attachments.mjs` |
| `receive-mail` | `netlify/functions/receive-mail.mjs` at `/api/receive-mail` |
| Realtime | a refresh every 60 seconds |

## To finish testing
1. Neon Console > Auth (branch `db-migration`): create your login with your mailbox address.
2. Run `neon/link-user.sql` with that address to attach your old data.
3. Netlify, branch `db-migration` only: set `RESEND_API_KEY` (sending) and `GEMINI_API_KEY` (AI).

## To switch on incoming mail
1. Netlify, branch `db-migration` only: set `DATABASE_URL`, `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`.
2. Resend: add a second webhook for `email.received`, `email.sent` and `email.delivered`
   (the last two store the Message-ID that threads replies) to
   `https://db-migration--frankiflow-mail.netlify.app/api/receive-mail`. Its signing secret is
   `RESEND_WEBHOOK_SECRET`. The Supabase webhook stays, so production keeps receiving.

## Not moved yet
- Push notifications, maintenance and account-management functions stay on Supabase.
- Old attachment files (Supabase Storage) are not copied.
- Changing the password in the app returns an error.
- Netlify requests are limited to about 6 MB, so larger attachments cannot be sent or saved.
- New users are not set up automatically (the Supabase trigger is not ported).
