// Keeps the API key on the server. The browser only ever talks to this file.
import { callGemini, cleanMessages, DEFAULT_MODEL } from "../public/groupmate.js";

const PER_MINUTE = 8;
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

export function GET() {
  return Response.json({ ready: Boolean(process.env.GEMINI_API_KEY) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  let sameSite = false;
  try { sameSite = new URL(origin).host === host; } catch {}
  if (!sameSite) return fail(403, "origin");

  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail(503, "no_key");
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
    const reply = await callGemini({ key, messages, model: process.env.GEMINI_MODEL || DEFAULT_MODEL, signal: request.signal });
    if (!reply.ok) {
      console.error("Gemini error", reply.status);
      return fail(reply.status === 429 ? 429 : 502, reply.status === 429 ? "limit" : "upstream");
    }
    return new Response(reply.body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.name !== "AbortError") console.error("Gemini request failed", error.name);
    return fail(502, "upstream");
  }
}
