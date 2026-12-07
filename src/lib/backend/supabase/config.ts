// Public browser configuration. The database and logins are the Neon db-migration branch;
// /neon-auth and /api/* are Netlify functions of this site.
export const CONFIG = {
  dataApiUrl: 'https://ep-shy-recipe-bgg266bs.apirest.c-9.eu-central-1.aws.neon.tech/frankiflow-mail/rest/v1',
  sendFunctionUrl: '/api/send-mail',
  aiFunctionUrl: '/api/ai-mail',
} as const;

export const ATTACHMENT_BUCKET = 'frankiflow-mail-attachments';
