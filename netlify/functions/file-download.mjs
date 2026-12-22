// Serves a shared file in parts. POST /api/file-download with the token in the JSON body
// (never in the URL). Same origin only: no CORS headers are sent.
import { handleDownload } from '../lib/file-shares.mjs';

export default request => handleDownload(request);

export const config = { path: '/api/file-download' };
