// Reads and checks what the browser sent to the AI mail function.

const VALID_TONES = new Set(["neutral", "formal", "friendly", "concise"]);
const VALID_LENGTHS = new Set(["short", "medium", "long"]);
const LANG_RE = /^[a-z]{2}$/;
export class AiHttpError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function readJsonBody(req, maxBytes) {
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new AiHttpError("ai:invalid", 413);
  }
  if (!req.body) {
    throw new AiHttpError("ai:invalid", 400);
  }
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new AiHttpError("ai:invalid", 413);
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof AiHttpError) throw err;
    throw new AiHttpError("ai:invalid", 400);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let parsed;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new AiHttpError("ai:invalid", 400);
  }
  if (!isPlainObject(parsed)) {
    throw new AiHttpError("ai:invalid", 400);
  }
  return parsed;
}

export function validateGenerate(body) {
  if (typeof body.prompt !== "string") throw new AiHttpError("ai:invalid", 400);
  if (body.prompt.length > 2000) throw new AiHttpError("ai:invalid", 400);
  const prompt = body.prompt.trim();
  if (prompt.length < 1) throw new AiHttpError("ai:invalid", 400);
  if (!VALID_TONES.has(body.tone)) throw new AiHttpError("ai:invalid", 400);
  if (!VALID_LENGTHS.has(body.length)) throw new AiHttpError("ai:invalid", 400);
  if (typeof body.language !== "string" || !LANG_RE.test(body.language)) {
    throw new AiHttpError("ai:invalid", 400);
  }
  let reply;
  if (body.reply !== undefined && body.reply !== null) {
    if (!isPlainObject(body.reply) || typeof body.reply.subject !== "string" || typeof body.reply.text !== "string") {
      throw new AiHttpError("ai:invalid", 400);
    }
    reply = {
      subject: body.reply.subject.slice(0, 500),
      text: body.reply.text.slice(0, 8000),
    };
  }
  let currentDraft;
  if (body.currentDraft !== undefined && body.currentDraft !== null) {
    if (typeof body.currentDraft !== "string") throw new AiHttpError("ai:invalid", 400);
    currentDraft = body.currentDraft.slice(0, 8000);
  }
  return {
    action: "generate",
    prompt,
    tone: body.tone,
    length: body.length,
    language: body.language,
    ...(reply ? { reply } : {}),
    ...(currentDraft !== undefined ? { currentDraft } : {}),
  };
}

export function validateTranslate(body) {
  if (typeof body.text !== "string") throw new AiHttpError("ai:invalid", 400);
  if (body.text.trim().length < 1 || body.text.length > 20000) {
    throw new AiHttpError("ai:invalid", 400);
  }
  if (typeof body.targetLanguage !== "string" || !LANG_RE.test(body.targetLanguage)) {
    throw new AiHttpError("ai:invalid", 400);
  }
  if (body.format !== undefined && body.format !== "text" && body.format !== "html") {
    throw new AiHttpError("ai:invalid", 400);
  }
  return {
    action: "translate",
    text: body.text,
    targetLanguage: body.targetLanguage,
    ...(body.format === "html" ? { format: "html" } : {}),
  };
}
