import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { GET, POST } from "../api/chat.js";
import { cleanMessages, readStream } from "../public/groupmate.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; delete process.env.GEMINI_API_KEY; delete process.env.VERCEL; });

let visitor = 0;
const post = (body, headers = {}) => POST(new Request("http://app.test/api/chat", {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { host: "app.test", origin: "http://app.test", "x-forwarded-for": `10.0.0.${++visitor}`, ...headers },
}));
const hello = { messages: [{ role: "user", text: "hi" }] };

test("says whether a key is set, never the key", async () => {
  assert.deepEqual(await GET(new Request("http://app.test/api/chat")).json(), { ready: false });
  process.env.GEMINI_API_KEY = "secret";
  assert.deepEqual(await GET(new Request("http://app.test/api/chat")).json(), { ready: true });
});

test("refuses other sites, missing keys and bad bodies", async () => {
  assert.equal((await post(hello)).status, 503);
  process.env.GEMINI_API_KEY = "secret";
  assert.equal((await post(hello, { origin: "http://evil.test" })).status, 403);
  assert.equal((await post("not json")).status, 400);
  assert.equal((await post({ messages: [] })).status, 400);
});

test("streams a reply and sends the key only in a header", async () => {
  process.env.GEMINI_API_KEY = "secret";
  let call;
  globalThis.fetch = async (url, options) => { call = { url, options }; return new Response("data: {}\n\n"); };
  const answer = await post(hello);
  assert.equal(answer.status, 200);
  assert.ok(!call.url.includes("secret"));
  assert.equal(call.options.headers["x-goog-api-key"], "secret");
  assert.equal(JSON.parse(call.options.body).contents[0].parts[0].text, "hi");
});

test("reports the free limit and hides Google's error text", async () => {
  process.env.GEMINI_API_KEY = "secret";
  globalThis.fetch = async () => new Response("details", { status: 429 });
  const answer = await post(hello);
  assert.equal(answer.status, 429);
  assert.deepEqual(await answer.json(), { code: "limit" });
});

test("slows down one visitor", async () => {
  process.env.GEMINI_API_KEY = "secret";
  globalThis.fetch = async () => new Response("data: {}\n\n");
  const codes = [];
  for (let i = 0; i < 9; i++) codes.push((await post(hello, { "x-forwarded-for": "1.1.1.1" })).status);
  assert.deepEqual(codes, [...Array(8).fill(200), 429]);
});

test("history starts with the user and drops junk", () => {
  assert.deepEqual(cleanMessages([{ role: "model", text: "a" }, { role: "system", text: "b" }, { role: "user", text: "c" }, null]), [{ role: "user", text: "c" }]);
});

test("reads text split across chunks and skips hidden thoughts", async () => {
  const bytes = new TextEncoder().encode('data: {"candidates":[{"content":{"parts":[{"text":"secret","thought":true},{"text":"Café"}]},"finishReason":"STOP"}]}\r\n\r\n');
  const body = new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(new Uint8Array([b])); c.close(); } });
  const pieces = [];
  for await (const p of readStream(body)) pieces.push(p);
  assert.deepEqual(pieces, [{ text: "Café", finish: "STOP" }]);
});

test("works on Vercel without a key, and ignores that header anywhere else", async () => {
  let call;
  globalThis.fetch = async (url, options) => { call = { url, options }; return new Response("data: {}\n\n"); };
  const header = { "x-vercel-oidc-token": "token" };
  assert.equal((await post(hello, header)).status, 503);
  process.env.VERCEL = "1";
  assert.equal((await post(hello, header)).status, 200);
  assert.equal(call.options.headers.Authorization, "Bearer token");
  assert.equal(JSON.parse(call.options.body).messages.at(-1).content, "hi");
  globalThis.fetch = async () => new Response("{}", { status: 402 });
  assert.deepEqual(await (await post(hello, header)).json(), { code: "credit" });
  globalThis.fetch = async () => new Response('{"error":{"type":"customer_verification_required"}}', { status: 403 });
  assert.deepEqual(await (await post(hello, header)).json(), { code: "no_key" });
  assert.deepEqual(await GET(new Request("http://app.test/api/chat", { headers: header })).json(), { ready: false });
});

test("reads the Vercel stream format", async () => {
  const pieces = [];
  const body = new Response('data: {"choices":[{"delta":{"content":"Hey"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n').body;
  for await (const p of readStream(body)) pieces.push(p);
  assert.deepEqual(pieces, [{ text: "Hey", finish: "" }, { text: "", finish: "STOP" }]);
});
