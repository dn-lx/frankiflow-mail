// Neon client, shaped like the part of the Supabase client the backend uses.
// (The folder keeps its old name so the move stays small.)
import { createClient, SupabaseAuthAdapter } from '@neondatabase/neon-js';
import { CONFIG } from './config.ts';

function create() {
  const neon = createClient({
    auth: { adapter: SupabaseAuthAdapter(), url: `${window.location.origin}/neon-auth` },
    dataApi: { url: CONFIG.dataApiUrl },
  });

  async function request(query: Record<string, string>, init: RequestInit = {}): Promise<Response> {
    const { data } = await neon.auth.getSession();
    const headers = new Headers(init.headers);
    if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`);
    return fetch(`/api/attachments?${new URLSearchParams(query)}`, { ...init, headers });
  }
  const failure = (response: Response) => ({ data: null, error: { status: response.status, message: 'attachment request failed' } });
  async function done(response: Response) {
    return response.ok ? { data: true, error: null } : failure(response);
  }
  async function download(path: string) {
    const response = await request({ path });
    return response.ok ? { data: await response.blob(), error: null } : failure(response);
  }

  const files = {
    download,
    upload: async (path: string, file: Blob, options: { contentType?: string; upsert?: boolean }) =>
      done(await request({ path }, { method: 'POST', body: file,
        headers: { 'Content-Type': options.contentType || 'application/octet-stream' } })),
    copy: async (from: string, path: string) => done(await request({ path, from }, { method: 'POST' })),
    async remove(paths: string[]) {
      for (const path of paths) {
        const result = await done(await request({ path }, { method: 'DELETE' }));
        if (result.error) return result;
      }
      return { data: true, error: null };
    },
    // Files are private: hand out a temporary in-browser link instead of a signed URL.
    async createSignedUrl(path: string, seconds: number) {
      const result = await download(path);
      if (!result.data) return { data: null, error: result.error };
      const signedUrl = URL.createObjectURL(result.data);
      setTimeout(() => URL.revokeObjectURL(signedUrl), seconds * 1000);
      return { data: { signedUrl }, error: null };
    },
  };

  return {
    auth: neon.auth,
    from: (table: string) => neon.from(table),
    storage: { from: (_bucket: string) => files },
  };
}

type Client = ReturnType<typeof create>;
let client: Client | undefined;

// Created on first use: it needs the page's own address.
export const supabase = {
  get auth() { return (client ??= create()).auth; },
  from: (table: string) => (client ??= create()).from(table),
  storage: { from: (bucket: string) => (client ??= create()).storage.from(bucket) },
};
