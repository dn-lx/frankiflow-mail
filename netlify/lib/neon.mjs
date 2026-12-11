// Neon endpoints of this deploy's database branch, and a server client shaped like
// the part of supabase-js that the send-mail and ai-mail handlers use.
// Every database call carries the caller's own token, so row level security still applies.
import { PostgrestClient } from '@supabase/postgrest-js';
import { getStore } from '@netlify/blobs';

export const AUTH_URL = process.env.NEON_AUTH_URL; // Netlify variable, per branch
export const DATA_URL = process.env.NEXT_PUBLIC_NEON_DATA_API_URL; // Netlify variable, per branch

const store = () => getStore({ name: 'frankiflow-mail-attachments', consistency: 'strong' });
const failed = (message, status) => ({ data: null, error: { message, status } });

// The shared handlers were written for Supabase. This returns an object with the same
// methods, so they run unchanged. The url and key arguments are ignored.
export function createClient(_url, _key, options = {}) {
  const authorization = options.global?.headers?.Authorization || '';
  const db = new PostgrestClient(DATA_URL, { headers: { Authorization: authorization } });

  // The attachment row decides who may touch a file (it is only visible to users of its mailbox).
  async function rows(paths) {
    const { data, error } = await db.from('frankiflow_mail_attachments')
      .select('storage_path,content_type,message:frankiflow_mail_messages(account_id)').in('storage_path', paths);
    if (error) throw new Error(error.message);
    return data;
  }

  const files = {
    async upload(path, bytes, { contentType, upsert = false } = {}) {
      const [row] = await rows([path]);
      if (!row) return failed('Attachment not allowed', 403);
      const may = await db.rpc('frankiflow_mail_can_send_from_account', { p_account_id: row.message.account_id });
      if (may.data !== true) return failed('Attachment not allowed', 403);
      if (!upsert && await store().getMetadata(path)) return failed('The file already exists', 409);
      await store().set(path, new Blob([bytes]), { metadata: { contentType } });
      return { data: { path }, error: null };
    },
    async download(path) {
      if (!(await rows([path])).length) return failed('Attachment not found', 404);
      const found = await store().getWithMetadata(path, { type: 'arrayBuffer' });
      if (!found) return failed('Attachment not found', 404);
      return { data: new Blob([found.data], { type: found.metadata.contentType || 'application/octet-stream' }), error: null };
    },
    async remove(paths) {
      const allowed = (await rows(paths)).map(row => row.storage_path);
      for (const path of allowed) await store().delete(path);
      return { data: allowed, error: null };
    },
    async copy(from, to) {
      const source = await files.download(from);
      if (source.error) return source;
      return files.upload(to, await source.data.arrayBuffer(), { contentType: source.data.type });
    },
  };

  return {
    from: table => db.from(table),
    rpc: (name, args) => db.rpc(name, args),
    storage: { from: () => files },
    auth: {
      // The Data API verifies the token and returns its user id.
      async getUser() {
        const { data, error } = await db.rpc('frankiflow_mail_current_user');
        return { data: { user: data ? { id: data } : null }, error };
      },
    },
  };
}
