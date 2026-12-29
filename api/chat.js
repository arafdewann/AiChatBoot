// Keeps the API key on the server. The browser only ever talks to this file.
import { callGemini, callVercel, cleanMessages, DEFAULT_MODEL } from "../public/groupmate.js";

const VERCEL_MODEL = "google/gemini-2.5-flash-lite";
const PER_MINUTE = 8;
let vercelLocked = false;
const visits = new Map(); // Best effort: each server instance keeps its own count.

function tooMany(ip) {
  const now = Date.now();
  if (visits.size > 5000) visits.clear();
  const recent = (visits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= PER_MINUTE) return true;
  visits.set(ip, [...recent, now]);
  return false;
}

const fail = (status, code) => Response.json({ code }, { status, headers: { "Cache-Control": "no-store" } });

// Vercel adds this header to every request it runs. It lets the app use AI without a stored key.
const vercelToken = (request) => (process.env.VERCEL && !vercelLocked ? request.headers.get("x-vercel-oidc-token") : null);

export function GET(request) {
  return Response.json({ ready: Boolean(process.env.GEMINI_API_KEY || vercelToken(request)) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  let sameSite = false;
  try { sameSite = new URL(origin).host === host; } catch {}
  if (!sameSite) return fail(403, "origin");

  const key = process.env.GEMINI_API_KEY;
  const token = vercelToken(request);
  if (!key && !token) return fail(503, "no_key");
  if (tooMany((request.headers.get("x-forwarded-for") || "local").split(",")[0].trim())) return fail(429, "slow_down");

  let messages;
  try {
    const raw = await request.text();
    if (raw.length > 600_000) return fail(413, "too_long");
    messages = cleanMessages(JSON.parse(raw).messages);
  } catch {
    return fail(400, "bad_request");
  }
  if (!messages.length || messages.at(-1).role !== "user") return fail(400, "bad_request");

  try {
    const reply = key
      ? await callGemini({ key, messages, model: process.env.GEMINI_MODEL || DEFAULT_MODEL, signal: request.signal })
      : await callVercel({ token, messages: messages.slice(-11), model: process.env.VERCEL_AI_MODEL || VERCEL_MODEL, signal: request.signal });
    if (!reply.ok) {
      const reason = key ? "" : (await reply.text()).slice(0, 300);
      console.error(key ? "Gemini error" : "Vercel AI error", reply.status, reason);
      if (reason.includes("customer_verification_required")) { // The Vercel account has no card on file.
        vercelLocked = true;
        return fail(503, "no_key");
      }
      if (reply.status === 402) return fail(402, "credit");
      return fail(reply.status === 429 ? 429 : 502, reply.status === 429 ? "limit" : "upstream");
    }
    return new Response(reply.body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.name !== "AbortError") console.error("AI request failed", error.name);
    return fail(502, "upstream");
  }
}
