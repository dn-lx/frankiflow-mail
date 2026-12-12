import test from "node:test";
import assert from "node:assert/strict";
import { makeFixture } from "./ai-mail-helpers.mjs";

test("OPTIONS preflight returns CORS headers including main branch deploy origin", async () => {
  const { request } = makeFixture();
  const res = await request(null, {
    method: "OPTIONS",
    token: null,
    origin: "https://main--frankiflow-mail.netlify.app",
  });
  assert.equal(res.status, 200);
  assert.equal(res.response.headers.get("Access-Control-Allow-Origin"), "https://main--frankiflow-mail.netlify.app");
  assert.equal(res.response.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
});

test("non-POST/OPTIONS methods return 405", async () => {
  const { request } = makeFixture();
  const res = await request(null, { method: "GET" });
  assert.equal(res.status, 405);
});

test("missing or invalid auth returns 401 auth:required", async () => {
  const f1 = makeFixture();
  const res1 = await f1.request({ action: "generate" }, { token: null });
  assert.equal(res1.status, 401);
  assert.equal(res1.body.error, "auth:required");

  const f2 = makeFixture({ unauthorized: true });
  const res2 = await f2.request({ action: "generate" });
  assert.equal(res2.status, 401);
  assert.equal(res2.body.error, "auth:required");
});

test("missing GEMINI_API_KEY returns 503 ai:unavailable without calling fetchImpl", async () => {
  const { request, fetchCalls } = makeFixture({ env: { GEMINI_API_KEY: "" } });
  const res = await request({
    action: "generate",
    prompt: "Write a follow-up",
    tone: "neutral",
    length: "short",
    language: "en",
  });
  assert.equal(res.status, 503);
  assert.equal(res.body.error, "ai:unavailable");
  assert.equal(fetchCalls.length, 0);
});

test("validation rejects oversized bodies (413) and invalid fields (400)", async () => {
  const { request, fetchCalls } = makeFixture();

  const huge = await request(null, { rawBody: JSON.stringify({ action: "translate", text: "a".repeat(70 * 1024), targetLanguage: "en" }) });
  assert.equal(huge.status, 413);
  assert.equal(huge.body.error, "ai:invalid");

  const badJson = await request(null, { rawBody: "{bad" });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error, "ai:invalid");

  const cases = [
    { action: "unknown" },
    { action: "generate", prompt: "   ", tone: "neutral", length: "short", language: "en" },
    { action: "generate", prompt: "x".repeat(2001), tone: "neutral", length: "short", language: "en" },
    { action: "generate", prompt: "ok", tone: "angry", length: "short", language: "en" },
    { action: "generate", prompt: "ok", tone: "neutral", length: "huge", language: "en" },
    { action: "generate", prompt: "ok", tone: "neutral", length: "short", language: "EN" },
    { action: "generate", prompt: "ok", tone: "neutral", length: "short", language: "eng" },
    { action: "translate", text: "  ", targetLanguage: "de" },
    { action: "translate", text: "x".repeat(20001), targetLanguage: "de" },
    { action: "translate", text: "hello", targetLanguage: "deu" },
  ];
  for (const payload of cases) {
    const res = await request(payload);
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "ai:invalid");
  }
  assert.equal(fetchCalls.length, 0);
});

test("rate limit allows 20 requests per 10 minutes per user and resets afterwards", async () => {
  const { request, advanceTime } = makeFixture();
  const valid = { action: "translate", text: "Hallo", targetLanguage: "en" };

  for (let i = 0; i < 20; i++) {
    const res = await request(valid);
    assert.equal(res.status, 200);
  }
  const blocked = await request(valid);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, "ai:limit");

  advanceTime(10 * 60 * 1000 + 1);
  const afterReset = await request(valid);
  assert.equal(afterReset.status, 200);
});

test("generate OK sends expected Gemini request, truncates outputs, and logs metadata only", async () => {
  const { request, fetchCalls, logs } = makeFixture({
    geminiResponse: () => Response.json({
      candidates: [{
        finishReason: "STOP",
        content: {
          parts: [{
            text: JSON.stringify({ subject: "S".repeat(250), text: "T".repeat(21000) }),
          }],
        },
      }],
    }),
  });

  const secretPrompt = "Sensitive prompt text 12345";
  const res = await request({
    action: "generate",
    prompt: secretPrompt,
    tone: "formal",
    length: "medium",
    language: "de",
    reply: { subject: "Anfrage", text: "Bitte um Angebot" },
    currentDraft: "Sehr geehrte Damen und Herren,",
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.subject.length, 200);
  assert.equal(res.body.text.length, 20000);

  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  assert.equal(fetchCalls[0].init.headers["x-goog-api-key"], "secret-gemini-key");
  const sentBody = JSON.parse(fetchCalls[0].init.body);
  assert.equal(sentBody.generationConfig.temperature, 0.7);
  assert.equal(sentBody.generationConfig.maxOutputTokens, 2048);
  assert.match(sentBody.contents[0].parts[0].text, /<<<USER_PROMPT_[0-9a-f]{32}>>>/);
  assert.match(sentBody.contents[0].parts[0].text, /<<<THREAD_CONTEXT_[0-9a-f]{32}>>>/);
  assert.match(sentBody.contents[0].parts[0].text, /<<<CURRENT_DRAFT_[0-9a-f]{32}>>>/);

  assert.equal(logs.length, 1);
  assert.deepEqual(Object.keys(logs[0].meta).sort(), ["action", "ms", "status", "upstreamStatus", "userId"]);
  assert.equal(logs[0].meta.action, "generate");
  assert.equal(logs[0].meta.upstreamStatus, 200);
  const serializedLogs = JSON.stringify(logs);
  assert.equal(serializedLogs.includes(secretPrompt), false);
  assert.equal(serializedLogs.includes("secret-gemini-key"), false);
});

test("translate OK returns translated text and detectedLanguage", async () => {
  const { request, fetchCalls } = makeFixture();
  const res = await request({
    action: "translate",
    text: "Guten Tag, wir bestätigen den Termin.",
    targetLanguage: "en",
  });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    ok: true,
    text: "Translated text",
    detectedLanguage: "de",
  });
  const sentBody = JSON.parse(fetchCalls[0].init.body);
  assert.equal(sentBody.generationConfig.temperature, 0.3);
  assert.equal(sentBody.generationConfig.maxOutputTokens, 8192);
});

test("safety block via promptFeedback or finishReason returns 422 ai:blocked", async () => {
  const f1 = makeFixture({
    geminiResponse: () => Response.json({ promptFeedback: { blockReason: "SAFETY" } }),
  });
  const r1 = await f1.request({ action: "translate", text: "test", targetLanguage: "en" });
  assert.equal(r1.status, 422);
  assert.equal(r1.body.error, "ai:blocked");

  const f2 = makeFixture({
    geminiResponse: () => Response.json({
      candidates: [{ finishReason: "SAFETY", content: { parts: [] } }],
    }),
  });
  const r2 = await f2.request({ action: "translate", text: "test", targetLanguage: "en" });
  assert.equal(r2.status, 422);
  assert.equal(r2.body.error, "ai:blocked");
});

test("Gemini 429 returns 429 ai:limit", async () => {
  const { request } = makeFixture({
    geminiResponse: () => new Response("rate limited", { status: 429 }),
  });
  const res = await request({ action: "translate", text: "hello", targetLanguage: "de" });
  assert.equal(res.status, 429);
  assert.equal(res.body.error, "ai:limit");
});

test("Gemini 5xx and network/abort errors return 502 ai:unavailable", async () => {
  const f1 = makeFixture({
    geminiResponse: () => new Response("upstream error", { status: 503 }),
  });
  const r1 = await f1.request({ action: "translate", text: "hello", targetLanguage: "de" });
  assert.equal(r1.status, 502);
  assert.equal(r1.body.error, "ai:unavailable");

  const f2 = makeFixture({ fetchError: new DOMException("Aborted", "AbortError") });
  const r2 = await f2.request({ action: "translate", text: "hello", targetLanguage: "de" });
  assert.equal(r2.status, 502);
  assert.equal(r2.body.error, "ai:unavailable");
});

test("bad JSON from Gemini returns 502 ai:failed", async () => {
  const f1 = makeFixture({
    geminiResponse: () => new Response("not-json", { status: 200 }),
  });
  const r1 = await f1.request({ action: "translate", text: "hello", targetLanguage: "de" });
  assert.equal(r1.status, 502);
  assert.equal(r1.body.error, "ai:failed");

  const f2 = makeFixture({
    geminiResponse: () => Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{not json" }] } }],
    }),
  });
  const r2 = await f2.request({ action: "translate", text: "hello", targetLanguage: "de" });
  assert.equal(r2.status, 502);
  assert.equal(r2.body.error, "ai:failed");
});
