// Shared setup for these tests.
import { createHandler } from "../supabase/functions/ai-mail/handler.mjs";

export function makeFixture(options = {}) {
  let currentNow = options.startNow ?? 1_700_000_000_000;
  const fetchCalls = [];
  const logs = [];

  const envMap = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon-key",
    GEMINI_API_KEY: "secret-gemini-key",
    GEMINI_MODEL: "gemini-3.5-flash-lite",
    ...options.env,
  };

  const createClient = () => ({
    auth: {
      getUser: async () => {
        if (options.getUserThrows) throw new Error("auth service down");
        if (options.unauthorized) {
          return { data: { user: null }, error: { message: "Invalid JWT" } };
        }
        return { data: { user: { id: options.userId || "user-123" } }, error: null };
      },
    },
  });

  const fetchImpl = async (url, init) => {
    fetchCalls.push({ url, init });
    if (options.fetchError) {
      throw options.fetchError;
    }
    if (options.geminiResponse) {
      return options.geminiResponse(url, init);
    }
    const body = JSON.parse(init.body);
    const isTranslate = body.contents[0].parts[0].text.includes("Translate the following email");
    const responsePayload = isTranslate
      ? { text: "Translated text", detectedLanguage: "de" }
      : { subject: "Cleaning quote", text: "Hello, here is your quote." };
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(responsePayload) }] },
        },
      ],
    });
  };

  const handler = createHandler({
    createClient,
    env: (name) => envMap[name],
    fetchImpl,
    now: () => currentNow,
    ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    logger: {
      info: (msg, meta) => logs.push({ msg, meta }),
    },
  });

  async function request(body, { method = "POST", token = "valid-token", origin = "https://main--frankiflow-mail.netlify.app", rawBody, headers: extraHeaders } = {}) {
    const headers = new Headers({ Origin: origin, ...extraHeaders });
    if (token !== null) headers.set("Authorization", `Bearer ${token}`);
    if (method !== "GET" && method !== "OPTIONS") headers.set("Content-Type", "application/json");
    const init = { method, headers };
    if (method !== "GET" && method !== "OPTIONS") {
      init.body = rawBody !== undefined ? rawBody : JSON.stringify(body);
    }
    const response = await handler(new Request("https://example.supabase.co/functions/v1/ai-mail", init));
    const text = await response.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: response.status, body: parsed, response };
  }

  return {
    handler,
    request,
    fetchCalls,
    logs,
    envMap,
    advanceTime: (ms) => { currentNow += ms; },
  };
}
