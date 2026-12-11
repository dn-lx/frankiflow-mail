// Live backend: calling the AI service with a time limit.
import type { Session } from "@supabase/supabase-js";
import type { UserSession } from "../types.ts";
import { abortError, throwIfAborted } from "../../ai.ts";
import { CONFIG } from "./config.ts";
import { row, string, type Row } from "./map.ts";
import { offline } from "./db-requests.ts";
import { AI_TIMEOUT_MS } from "./constants.ts";

export function createAiCaller({
  requireSession,
}: {
  requireSession: () => Promise<{ session: Session; user: UserSession }>;
}) {
  /** POSTs to the ai-mail Edge Function; every failure becomes an `ai:*` or `auth:required` code. */
  async function callAi(body: Row, signal?: AbortSignal): Promise<Row> {
    throwIfAborted(signal);
    if (offline()) throw new Error("ai:unavailable");
    let auth: Awaited<ReturnType<typeof requireSession>>;
    try {
      auth = await requireSession();
    } catch (error) {
      // No session means sign in again; any other session lookup or network failure is "unavailable".
      throw new Error(
        error instanceof Error && error.message === "auth:required"
          ? "auth:required"
          : "ai:unavailable",
      );
    }
    throwIfAborted(signal);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    // The caller's signal (Stop, panel closed) cancels the request as well as the timeout does.
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    let response: Response;
    let payload: Row = {};
    try {
      response = await fetch(CONFIG.aiFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.session.access_token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      try {
        payload = row(JSON.parse(await response.text()));
      } catch {
        payload = {};
      }
    } catch {
      throw signal?.aborted ? abortError() : new Error("ai:unavailable");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
    throwIfAborted(signal); // aborted while the body was read
    if (response.ok && payload.ok === true) return payload;
    const code = string(payload.error);
    if (response.status === 401 || code === "auth:required")
      throw new Error("auth:required");
    if (/^ai:(invalid|unavailable|limit|blocked|failed)$/.test(code))
      throw new Error(code);
    const status = response.status;
    throw new Error(
      status === 400 || status === 413
        ? "ai:invalid"
        : status === 429
          ? "ai:limit"
          : status === 422
            ? "ai:blocked"
            : status === 502 || status === 503 || status === 504
              ? "ai:unavailable"
              : "ai:failed",
    );
  }

  return {
    callAi,
  };
}
