// Public browser configuration, copied from legacy/assets/config.js.
export const CONFIG = {
  supabaseUrl: 'https://bdeajozhylypiidrldka.supabase.co',
  supabasePublishableKey: 'sb_publishable_FX7QKUBZQmwykGcgv8SdfQ_lGRZF8n2',
  sendFunctionUrl: 'https://bdeajozhylypiidrldka.supabase.co/functions/v1/send-mail',
  aiFunctionUrl: 'https://bdeajozhylypiidrldka.supabase.co/functions/v1/ai-mail',
} as const;

export const ATTACHMENT_BUCKET = 'frankiflow-mail-attachments';
