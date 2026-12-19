// Public browser configuration. The database address comes from the Netlify variable of the deploy;
// /neon-auth and /api/* are Netlify functions of this site.
export const CONFIG = {
  dataApiUrl: process.env.NEXT_PUBLIC_NEON_DATA_API_URL ?? '',
  sendFunctionUrl: '/api/send-mail',
  aiFunctionUrl: '/api/ai-mail',
} as const;

export const ATTACHMENT_BUCKET = 'frankiflow-mail-attachments';
