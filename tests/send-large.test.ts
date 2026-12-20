import test from "node:test";
import assert from "node:assert/strict";

// The handler is plain JavaScript without type declarations, so it is loaded as `any`.
const { createHandler } = await import(new URL("../netlify/lib/send-mail/handler.mjs", import.meta.url).href);

type Row = Record<string, any>;
const MiB = 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const account = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", address: "sender@example.com", display_name: "Sender" };
const pdf = new Uint8Array([37, 80, 68, 70, 45, 0, 255, 128, 10]);
const smallPdf = { filename: "small.pdf", contentType: "application/pdf", content: Buffer.from(pdf).toString("base64") };

function fixture(options: Row = {}) {
  const state: any = { events: [], files: new Map<string, Uint8Array>(), uploads: new Map<string, Uint8Array>(), taken: [], shares: [], sends: 0,
    tables: { frankiflow_mail_users: [{ user_id: "user", active: true }], frankiflow_mail_accounts: [account], frankiflow_mail_messages: [],
      frankiflow_mail_attachments: [], frankiflow_mail_threads: [],
      frankiflow_mail_user_accounts: [{ user_id: "user", account_id: account.id, can_send: true, is_default: true }] }, ...options };
  function from(table: string) {
    let operation = "select", values: any, single = false;
    const filters: ((row: Row) => boolean)[] = [];
    const query: any = {
      select: () => query, order: () => query, limit: () => query,
      eq(key: string, value: unknown) { filters.push(row => row[key] === value); return query; },
      maybeSingle() { single = true; return query; }, single() { single = true; return query; },
      insert(value: any) { operation = "insert"; values = value; return query; },
      update(value: any) { operation = "update"; values = value; return query; },
      delete() { operation = "delete"; return query; },
      then(resolve: any, reject: any) {
        return Promise.resolve().then(() => {
          state.events.push(`${table}:${operation}`);
          const rows: Row[] = state.tables[table] ||= [];
          const selected = rows.filter(row => filters.every(filter => filter(row)));
          let result: Row[] = selected;
          if (operation === "insert") { result = [values].flat().map((row: Row) => ({ ...row })); rows.push(...result); }
          if (operation === "update") selected.forEach(row => Object.assign(row, values));
          if (operation === "delete") {
            state.tables[table] = rows.filter(row => !selected.includes(row));
            if (table === "frankiflow_mail_messages") state.tables.frankiflow_mail_attachments = state.tables.frankiflow_mail_attachments.filter((file: Row) => !selected.some(row => row.id === file.message_id));
          }
          return { data: single ? result[0] ?? null : result, error: null };
        }).then(resolve, reject);
      },
    };
    return query;
  }
  const client = { from, rpc: async () => ({ data: state.canSend !== false, error: null }),
    auth: { getUser: async () => ({ data: { user: state.unauthorized ? null : { id: "user" } }, error: null }) },
    storage: { from: () => ({
      upload: async (path: string, bytes: Uint8Array) => { state.events.push("upload"); state.files.set(path, bytes); return { data: { path }, error: null }; },
      remove: async (paths: string[]) => { paths.forEach(path => state.files.delete(path)); return { data: paths, error: null }; },
    }) },
  };
  class Resend {
    emails = {
      send: async (payload: any, request: any) => {
        state.sends++; state.events.push("provider-send"); state.payload = payload; state.request = request;
        return { data: { id: "provider-id" }, error: null };
      },
      get: async () => ({ data: { message_id: "<rfc-id@example.com>" }, error: null }),
    };
  }
  const takeUpload = async (userId: string, uploadId: string, size: number) => {
    state.events.push("take-upload"); state.taken.push({ userId, uploadId, size });
    const bytes = state.uploads.get(uploadId);
    if (!bytes) throw Object.assign(new Error("Upload not found"), { status: 404 });
    state.uploads.delete(uploadId);
    return bytes;
  };
  const createShare = async (share: Row) => {
    state.events.push("share"); state.shares.push(share);
    if (state.failShare) throw new Error("Share service unavailable");
    return `https://files.example/d/${state.shares.length}?t=a&n=${state.shares.length}`;
  };
  const handler = createHandler({ createClient: () => client, Resend, takeUpload, createShare,
    env: (name: string) => (name === "RESEND_API_KEY" ? "test-provider" : undefined), logger: { warn() {}, error() {} } });
  let counter = 0;
  // Stages a file the way the upload step would and returns the browser's attachment entry for it.
  function stage(filename: string, size: number, extra: Row = {}) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i += 4096) bytes[i] = (i / 4096) % 251;
    bytes[size - 1] = 42;
    const uploadId = `upload-${++counter}`;
    state.uploads.set(uploadId, bytes);
    return { bytes, entry: { filename, contentType: "application/octet-stream", uploadId, size, ...extra } };
  }
  async function send(body: Row = {}, origin = "https://develop--frankiflow-mail.netlify.app") {
    const response = await handler(new Request("https://mail.example/api/send-mail", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer user", Origin: origin },
      body: JSON.stringify({ fromAddress: account.address, to: ["recipient@example.com"], subject: "Files", text: "See files", ...body }) }));
    return { status: response.status, body: await response.json() };
  }
  return { state, stage, send };
}

test("a real 50 MiB staged file is archived first and sent as a 7-day download link", async () => {
  const { state, stage, send } = fixture();
  const big = stage("site-plan.pdf", 50 * MiB, { contentType: "application/pdf" });
  const before = Date.now();
  const result = await send({ attachments: [big.entry] });
  assert.equal(result.status, 200);
  assert.equal(result.body.attachments_archived, 1); assert.equal(result.body.attachments_linked, 1);
  assert.deepEqual(state.taken, [{ userId: "user", uploadId: big.entry.uploadId, size: 50 * MiB }]);
  const record = state.tables.frankiflow_mail_attachments[0];
  assert.equal(record.size_bytes, 50 * MiB); assert.equal(record.filename, "site-plan.pdf");
  assert.equal(state.files.get(record.storage_path), big.bytes);
  assert.equal(state.shares.length, 1);
  const share = state.shares[0];
  assert.deepEqual({ ...share, availableAt: 0 }, { path: record.storage_path, filename: "site-plan.pdf", size: 50 * MiB, availableAt: 0 });
  assert.ok(share.availableAt >= before && share.availableAt <= Date.now());
  assert.ok(state.events.indexOf("upload") < state.events.indexOf("share"));
  assert.ok(state.events.indexOf("share") < state.events.indexOf("provider-send"));
  const payload = state.payload;
  assert.equal(payload.attachments, undefined);
  assert.equal(payload.html, undefined);
  assert.equal(payload.text, `See files\n\nDownload links, valid for 7 days (until ${new Date(share.availableAt + 7 * DAY).toISOString().slice(0, 16).replace("T", " ")} UTC):\n- site-plan.pdf (50.0 MB): https://files.example/d/1?t=a&n=1`);
  assert.equal(state.tables.frankiflow_mail_messages[0].text_body, "See files");
  assert.equal(state.tables.frankiflow_mail_messages[0].folder, "sent");
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes(big.entry.uploadId), false);
  assert.equal(serialized.includes(record.storage_path), false);
});

test("a 27 MiB staged file is attached directly within the base64 budget", async () => {
  const { state, stage, send } = fixture();
  const file = stage("survey.zip", 27 * MiB, { contentType: "application/zip" });
  const result = await send({ attachments: [file.entry] });
  assert.equal(result.status, 200); assert.equal(result.body.attachments_linked, 0);
  assert.equal(state.shares.length, 0);
  assert.equal(state.payload.text, "See files");
  assert.equal(state.payload.attachments.length, 1);
  const sent = state.payload.attachments[0];
  assert.deepEqual(Object.keys(sent).sort(), ["content", "contentType", "filename"]);
  assert.equal(sent.filename, "survey.zip"); assert.equal(sent.contentType, "application/zip");
  assert.equal(sent.content.length, Math.ceil(27 * MiB / 3) * 4);
  assert.ok(sent.content.length <= 39_000_000);
  assert.ok(Buffer.from(sent.content, "base64").equals(file.bytes));
  assert.equal(state.files.get(state.tables.frankiflow_mail_attachments[0].storage_path), file.bytes);
});

test("the largest non-inline files are linked first; inline images and small files stay attached; HTML is escaped", async () => {
  const { state, stage, send } = fixture();
  const photo = stage("photo.png", 20 * MiB, { contentType: "image/png", contentId: "photo@frankiflow" });
  const plan = stage(`<b>"Plan" & co</b>.pdf`, 12 * MiB);
  const notes = stage("notes.txt", 5 * MiB);
  const html = "<html><body><p>Hello <img src=\"cid:photo@frankiflow\"></p></body></html>";
  const result = await send({ html, attachments: [photo.entry, smallPdf, plan.entry, notes.entry] });
  assert.equal(result.status, 200);
  assert.equal(result.body.attachments_archived, 4); assert.equal(result.body.attachments_linked, 1);
  assert.equal(state.files.size, 4);
  assert.deepEqual(state.shares.map((share: Row) => share.filename), [`<b>"Plan" & co</b>.pdf`]);
  const sent = state.payload.attachments;
  assert.deepEqual(sent.map((file: Row) => file.filename), ["photo.png", "small.pdf", "notes.txt"]);
  assert.equal(sent[0].contentId, "photo@frankiflow");
  assert.equal(sent[1].content, smallPdf.content);
  for (const file of sent) assert.deepEqual(Object.keys(file).filter(key => !["filename", "content", "contentType", "contentId"].includes(key)), []);
  const outgoing = state.payload.html as string;
  assert.ok(outgoing.includes(`<a href="https://files.example/d/1?t=a&amp;n=1">&lt;b&gt;&quot;Plan&quot; &amp; co&lt;/b&gt;.pdf</a> (12.0 MB)`));
  assert.equal(outgoing.includes(`<b>"Plan"`), false);
  assert.ok(outgoing.includes("valid for 7 days"));
  assert.ok(outgoing.indexOf("Download links") < outgoing.indexOf("</body>"));
  assert.ok(state.payload.text.includes(`- <b>"Plan" & co</b>.pdf (12.0 MB): https://files.example/d/1?t=a&n=1`));
  const saved = state.tables.frankiflow_mail_messages[0];
  assert.equal(saved.html_body, html); assert.equal(saved.text_body, "See files");
});

test("an HTML-only mail gets links in its HTML and still leaves the text to the provider", async () => {
  const { state, stage, send } = fixture();
  const big = stage("model.ifc", 30 * MiB);
  const result = await send({ text: "", html: "<p>Model attached</p>", attachments: [big.entry] });
  assert.equal(result.status, 200);
  assert.equal(state.payload.text, undefined);
  assert.ok(state.payload.html.startsWith("<p>Model attached</p><div"));
  assert.ok(state.payload.html.includes("model.ifc</a> (30.0 MB)"));
});

test("scheduled mail stores every file and makes links available at the scheduled time", async () => {
  const { state, stage, send } = fixture();
  const big = stage("handover.mp4", 40 * MiB);
  const scheduledAt = new Date(Date.now() + 2 * 3600000).toISOString();
  const result = await send({ scheduledAt, attachments: [big.entry, smallPdf] });
  assert.equal(result.status, 200); assert.equal(result.body.scheduled_at, scheduledAt);
  assert.equal(state.files.size, 2);
  assert.equal(state.shares[0].availableAt, Date.parse(scheduledAt));
  assert.equal(state.payload.scheduledAt, scheduledAt);
  assert.ok(state.payload.text.includes(`until ${new Date(Date.parse(scheduledAt) + 7 * DAY).toISOString().slice(0, 16).replace("T", " ")} UTC`));
  assert.deepEqual(state.payload.attachments.map((file: Row) => file.filename), ["small.pdf"]);
  assert.equal(state.tables.frankiflow_mail_messages[0].folder, "scheduled");
});

test("a missing or mismatched staged upload fails before storage and delivery", async () => {
  const { state, send } = fixture();
  const missing = await send({ attachments: [{ filename: "gone.pdf", contentType: "application/pdf", uploadId: "upload-unknown", size: 1000 }] });
  assert.equal(missing.status, 410); assert.equal(missing.body.error, "send:upload-missing");
  state.uploads.set("upload-short", new Uint8Array(10));
  const mismatch = await send({ attachments: [{ filename: "short.pdf", uploadId: "upload-short", size: 11 }] });
  assert.equal(mismatch.status, 400); assert.equal(mismatch.body.error, "send:upload-mismatch");
  assert.equal(state.sends, 0); assert.equal(state.files.size, 0);
  assert.equal(state.tables.frankiflow_mail_messages.length, 0); assert.equal(state.tables.frankiflow_mail_attachments.length, 0);
});

test("count and size bounds are checked for all files before any upload is taken", async () => {
  const { state, send } = fixture();
  const entry = (size: number, extra: Row = {}) => ({ filename: "file.bin", uploadId: "upload-x", size, ...extra });
  const cases: [Row[], RegExp][] = [
    [Array.from({ length: 15 }, () => entry(1)), /at most 14/],
    [[entry(50 * MiB + 1)], /50 MB/],
    [[entry(31 * MiB), entry(31 * MiB)], /60 MB combined/],
    [[smallPdf, entry(50 * MiB), entry(10 * MiB)], /60 MB combined/],
    [[entry(15 * MiB, { contentId: "a" }), entry(15 * MiB, { contentId: "b" })], /Inline images/],
    [[entry(1), entry(0)], /invalid/], [[entry(1.5)], /invalid/], [[entry(-1)], /invalid/], [[{ ...entry(1), size: "10" }], /invalid/],
    [[entry(1, { uploadId: "../other-user" })], /invalid/], [[entry(4, { content: "AAAA" })], /invalid/], [[entry(1, { filename: " " })], /invalid/],
    [[{ ...smallPdf, content: "A".repeat(12_000_000) }], /8 MB/],
  ];
  for (const [attachments, message] of cases) {
    const result = await send({ attachments });
    assert.equal(result.status, 400, String(message));
    assert.match(result.body.error, message);
  }
  assert.equal(state.taken.length, 0); assert.equal(state.sends, 0); assert.equal(state.files.size, 0);
});

test("sign-in, mailbox access and sender permission are checked before any upload is taken", async () => {
  for (const [options, body, status] of [[{ unauthorized: true }, {}, 401], [{ canSend: false }, {}, 403],
    [{}, { fromAddress: "other@example.com" }, 403]] as [Row, Row, number][]) {
    const { state, stage, send } = fixture(options);
    const big = stage("plan.pdf", 1024);
    assert.equal((await send({ ...body, attachments: [big.entry] })).status, status);
    assert.equal(state.taken.length, 0); assert.equal(state.sends, 0); assert.equal(state.files.size, 0);
  }
  const { state, stage, send } = fixture();
  state.tables.frankiflow_mail_users[0].active = false;
  assert.equal((await send({ attachments: [stage("plan.pdf", 1024).entry] })).status, 403);
  assert.equal(state.taken.length, 0);
});

test("a failed download link removes the staged copy and nothing is delivered", async () => {
  const { state, stage, send } = fixture({ failShare: true });
  const big = stage("site-plan.pdf", 45 * MiB);
  const result = await send({ attachments: [big.entry, smallPdf] });
  assert.equal(result.status, 500); assert.equal(result.body.error, "send:failed");
  assert.equal(state.sends, 0); assert.equal(state.files.size, 0);
  assert.equal(state.tables.frankiflow_mail_messages.length, 0); assert.equal(state.tables.frankiflow_mail_attachments.length, 0);
});
