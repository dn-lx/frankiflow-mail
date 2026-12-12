// The server logic for AI writing and translation (Google Gemini). IN USE although
// it sits under supabase/: netlify/functions/ai-mail.mjs runs it, as does the old
// Supabase function. Needs a signed-in user, limits size and rate, logs no mail text.

import { buildGeneratePayload, buildTranslatePayload, parseGeminiResponse } from "./prompts.mjs";
import { AiHttpError, readJsonBody, validateGenerate, validateTranslate } from "./request.mjs";

export { buildGeneratePayload, buildTranslatePayload, parseGeminiResponse, stripDelimiters } from "./prompts.mjs";

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const GEMINI_TIMEOUT_MS = 25_000;
const LOGGED_ACTIONS = new Set(["generate", "translate"]);

const allowedOrigins = new Set([
  "https://develop--frankiflow-mail.netlify.app",
  "https://main--frankiflow-mail.netlify.app",
  "https://mail.frankiflow.de",
  "https://v2--frankiflow-mail.netlify.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

// Builds the request handler. The outside services are passed in, so tests can fake them.
export function createHandler({
  createClient,
  env,
  fetchImpl = fetch,
  now = Date.now,
  logger = console,
  timeoutMs = GEMINI_TIMEOUT_MS,
}) {
  const rateBuckets = new Map();

  return async (req) => {
    const origin = req.headers.get("Origin");
    const cors = {
      "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://develop--frankiflow-mail.netlify.app",
      Vary: "Origin",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    const json = (data, status = 200) => Response.json(data, { status, headers: cors });

    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);

    const startedAt = now();
    let userId = null;
    let action = null;
    let status = 500;
    let upstreamStatus = null;

    try {
      const authorization = req.headers.get("Authorization");
      if (!authorization || !authorization.trim()) {
        status = 401;
        return json({ ok: false, error: "auth:required" }, 401);
      }

      const contentLength = Number(req.headers.get("content-length"));
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        throw new AiHttpError("ai:invalid", 413);
      }

      let authResult;
      try {
        const client = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
          global: { headers: { Authorization: authorization } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        authResult = await client.auth.getUser();
      } catch {
        status = 401;
        return json({ ok: false, error: "auth:required" }, 401);
      }
      const user = authResult?.data?.user;
      if (authResult?.error || !user) {
        status = 401;
        return json({ ok: false, error: "auth:required" }, 401);
      }
      userId = user.id;

      const body = await readJsonBody(req, MAX_BODY_BYTES);
      const requested = typeof body.action === "string" ? body.action : null;
      const validated = requested === "generate"
        ? validateGenerate(body)
        : requested === "translate"
        ? validateTranslate(body)
        : (() => { throw new AiHttpError("ai:invalid", 400); })();
      // Logged only once the payload is valid.
      action = requested;

      const apiKey = env("GEMINI_API_KEY");
      if (!apiKey) {
        status = 503;
        return json({ ok: false, error: "ai:unavailable" }, 503);
      }

      const currentNow = now();
      const cutoff = currentNow - RATE_WINDOW_MS;
      for (const [key, list] of rateBuckets) {
        const kept = list.filter((ts) => ts > cutoff);
        if (kept.length) rateBuckets.set(key, kept);
        else rateBuckets.delete(key);
      }
      const timestamps = rateBuckets.get(userId) || [];
      if (timestamps.length >= RATE_LIMIT) {
        status = 429;
        return json({ ok: false, error: "ai:limit" }, 429);
      }
      timestamps.push(currentNow);
      rateBuckets.set(userId, timestamps);

      const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const payload = validated.action === "generate"
        ? buildGeneratePayload(validated)
        : buildTranslatePayload(validated);

      // The timer stays active until the response body has been read and parsed.
      const controller = new AbortController();
      let abortReject;
      const aborted = new Promise((_, reject) => { abortReject = reject; });
      aborted.catch(() => {});
      const timer = setTimeout(() => {
        controller.abort();
        abortReject(new AiHttpError("ai:unavailable", 502));
      }, timeoutMs);
      let response;
      let geminiData;
      try {
        try {
          response = await Promise.race([
            fetchImpl(url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
              },
              body: JSON.stringify(payload),
              signal: controller.signal,
            }),
            aborted,
          ]);
        } catch {
          throw new AiHttpError("ai:unavailable", 502);
        }
        upstreamStatus = response.status;

        if (response.status === 429) {
          await response.body?.cancel?.().catch(() => {});
          throw new AiHttpError("ai:limit", 429);
        }
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          // Bad API key or unknown model: a configuration problem, not a user error.
          await response.body?.cancel?.().catch(() => {});
          throw new AiHttpError("ai:unavailable", 503);
        }
        if (response.status >= 500) {
          await response.body?.cancel?.().catch(() => {});
          throw new AiHttpError("ai:unavailable", 502);
        }

        try {
          geminiData = await Promise.race([response.json(), aborted]);
        } catch {
          if (controller.signal.aborted) {
            response.body?.cancel?.().catch(() => {});
            throw new AiHttpError("ai:unavailable", 502);
          }
          throw new AiHttpError("ai:failed", 502);
        }
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        if (geminiData?.promptFeedback?.blockReason) {
          throw new AiHttpError("ai:blocked", 422);
        }
        throw new AiHttpError("ai:failed", 502);
      }

      const result = parseGeminiResponse(geminiData, validated.action);
      status = 200;
      return json({ ok: true, ...result }, 200);
    } catch (error) {
      if (error instanceof AiHttpError) {
        status = error.status;
        return json({ ok: false, error: error.code }, error.status);
      }
      status = 500;
      return json({ ok: false, error: "ai:failed" }, 500);
    } finally {
      const logFn = logger?.info || logger?.log;
      if (typeof logFn === "function") {
        logFn.call(logger, "ai-mail", {
          userId,
          action: LOGGED_ACTIONS.has(action) ? action : null,
          status,
          upstreamStatus,
          ms: Math.max(0, now() - startedAt),
        });
      }
    }
  };
}
