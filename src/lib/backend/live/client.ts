// The Neon client of the live backend: auth, database tables and attachment files.
import { createClient, SupabaseAuthAdapter } from '@neondatabase/neon-js';
import { CONFIG } from './config.ts';
import { CHUNK_SIZE, stageFile } from './upload-parts.ts';

// The attachment file client; `token` returns the current access token ('' when signed out).
export function createFiles(token: () => Promise<string>) {
  async function request(query: Record<string, string>, init: RequestInit = {}): Promise<Response> {
    const access = await token();
    const headers = new Headers(init.headers);
    if (access) headers.set('Authorization', `Bearer ${access}`);
    return fetch(`/api/attachments?${new URLSearchParams(query)}`, { ...init, headers });
  }
  const failure = (response: Response) => ({ data: null, error: { status: response.status, message: 'attachment request failed' } });
  async function done(response: Response) {
    return response.ok ? { data: true, error: null } : failure(response);
  }
  // Reads in parts of 3 MiB (Netlify buffers about 6 MB); the first answer says how big the file is.
  async function download(path: string) {
    let response = await request({ path, offset: '0', length: String(CHUNK_SIZE) });
    if (!response.ok) return failure(response);
    const type = response.headers.get('content-type') ?? '';
    const total = Number(response.headers.get('x-file-size') ?? NaN);
    const parts = [await response.blob()];
    let offset = parts[0].size;
    // Without the size header the server sent the whole file.
    while (Number.isFinite(total) && offset < total) {
      response = await request({ path, offset: String(offset), length: String(CHUNK_SIZE) });
      if (!response.ok) return failure(response);
      const part = await response.blob();
      if (!part.size) return { data: null, error: { status: 502, message: 'attachment request failed' } };
      parts.push(part);
      offset += part.size;
    }
    return { data: parts.length === 1 ? parts[0] : new Blob(parts, { type }), error: null };
  }

  const files = {
    download,
    upload: async (path: string, file: Blob, options: { contentType?: string; upsert?: boolean }) => {
      const contentType = options.contentType || 'application/octet-stream';
      if (file.size <= CHUNK_SIZE) {
        return done(await request({ path }, { method: 'POST', body: file, headers: { 'Content-Type': contentType } }));
      }
      // Stage the parts first, then ask the server to join them into the file.
      let staged;
      try {
        staged = await stageFile(file, await token());
      } catch (error) {
        // Keep the server's refusal (too large, too many staged files, sign-in); else a bad gateway.
        const status = (error as { status?: unknown } | null)?.status;
        return { data: null, error: { status: typeof status === 'number' ? status : 502, message: 'attachment request failed' } };
      }
      return done(await request({ path, upload: staged.uploadId, size: String(staged.size) },
        { method: 'POST', headers: { 'Content-Type': contentType } }));
    },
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
  return files;
}

function create() {
  const neon = createClient({
    auth: { adapter: SupabaseAuthAdapter(), url: `${window.location.origin}/neon-auth` },
    dataApi: { url: CONFIG.dataApiUrl },
  });
  const files = createFiles(async () => {
    const { data } = await neon.auth.getSession();
    return data.session?.access_token ?? '';
  });

  return {
    auth: neon.auth,
    from: (table: string) => neon.from(table),
    storage: { from: (_bucket: string) => files },
  };
}

type Client = ReturnType<typeof create>;
let client: Client | undefined;

// Created on first use: it needs the page's own address.
export const db = {
  get auth() { return (client ??= create()).auth; },
  from: (table: string) => (client ??= create()).from(table),
  storage: { from: (bucket: string) => (client ??= create()).storage.from(bucket) },
};
