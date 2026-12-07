# Neon test setup (branch db-migration)

The app uses the Neon project `frankiflow-mail`, database branch `db-migration`.
Production and `develop` still use Supabase.

| Supabase | Here |
| --- | --- |
| Auth | Neon Auth, through `netlify/functions/neon-auth.mjs` |
| Tables and rules | Neon Data API, `neon/access.sql` |
| `send-mail`, `ai-mail` | `netlify/functions/`, same handler files |
| Attachment bucket | Netlify Blobs, `netlify/functions/attachments.mjs` |
| Realtime | a refresh every 60 seconds |

## To finish testing
1. Neon Console > Auth (branch `db-migration`): create your login with your mailbox address.
2. Run `neon/link-user.sql` with that address to attach your old data.
3. Netlify, branch `db-migration` only: set `RESEND_API_KEY` (sending) and `GEMINI_API_KEY` (AI).

## Not moved yet
- Incoming mail, push, maintenance and account-management functions stay on Supabase,
  so new incoming mail does not reach Neon.
- Old attachment files (Supabase Storage) are not copied.
- Changing the password in the app returns an error.
- Netlify requests are limited to about 6 MB, so larger attachments cannot be sent or saved.
- New users are not set up automatically (the Supabase trigger is not ported).
