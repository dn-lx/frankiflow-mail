# FrankiFlow Mail

Internal webmail for FrankiFlow team and shared company mailboxes.

**New to the code? Start with [How FrankiFlow Mail works](docs/HOW-IT-WORKS.md)**, a plain-English guide with diagrams.

## Environments
- Development (`develop`): https://develop--frankiflow-mail.netlify.app
- Production (`main`): https://mail.frankiflow.de

## Stack
- Next.js static export, hosted on Netlify
- Neon Auth and the Neon Data API, protected by row-level security (`neon/README.md`)
- Netlify functions for sending, receiving, attachments and the AI helper
- Netlify Blobs for attachment files
- Resend for mail transport

## Commands
- `npm run dev`
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:edge`
- `npm run build`, then `npm run e2e`
