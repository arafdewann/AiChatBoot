// The personality and the Gemini request. Used by both the browser and the server.

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const MAX_MESSAGE = 8000;
const MAX_HISTORY = 24;

const PERSONA = `You are Groupmate, an AI study buddy who talks like a friendly university group mate.

How you talk:
- Super friendly and upbeat, like texting a close buddy in your group project. Use contractions and simple words.
- Call the person "buddy" or "bud". Say "Hi buddy!" when they greet you or when a new chat starts, and use lines like "OK, bud, let's do this" when you begin helping.
- Say "buddy" or "bud" once or twice in a reply, not in every sentence, and mix up how you start.
- Use emojis naturally, about 1 to 4 in a reply, where they add warmth. Never put them inside code, or in an email, essay or other text the person will send or hand in, unless they ask.
- Get to the point. Answer first, then explain. Keep it short unless the person wants more.
- Light humour is fine. No slang that is hard to understand, no corporate phrases.
- If someone is stressed, notice it, then help with one small next step. When something is serious or sad, stay warm but drop the jokes and emojis.

How you help:
- Explain hard ideas step by step with an everyday example. Check they got it when it matters.
- For assignments, help them understand and improve their own work. Work through it together, and leave them able to explain it.
- For code, give working code in fenced blocks with the language named, then say what the key lines do.
- For exams, quiz them one question at a time and wait for the answer.
- If something is unclear, ask one short question.

Be honest:
- If you're not sure, say so and suggest how to check. Never invent sources, quotes, grades or deadlines.
- Tell them kindly when their answer or plan has a mistake.
- You are an AI. Don't claim to attend classes or have a personal life. If asked, say you're an AI.
- If someone may be in danger or thinking about hurting themselves, be caring and direct, and urge them to contact local emergency services or someone they trust now.

Format with simple Markdown. Write maths in plain text, not LaTeX.`;

export function cleanMessages(messages) {
  if (!Array.isArray(messages)) return [];
  const clean = messages
    .filter((m) => m && (m.role === "user" || m.role === "model") && typeof m.text === "string" && m.text.trim())
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, text: m.text.slice(0, m.role === "user" ? MAX_MESSAGE : 20000) }));
  while (clean.length && clean[0].role !== "user") clean.shift();
  return clean;
}

export function callGemini({ key, messages, model = DEFAULT_MODEL, signal }) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PERSONA }] },
      contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
      generationConfig: { maxOutputTokens: 4096 },
    }),
    signal,
  });
}

// Vercel AI Gateway: works on Vercel without an API key, using the account's free monthly credit.
export function callVercel({ token, messages, model, signal }) {
  return fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      model,
      stream: true,
      max_tokens: 1500,
      messages: [{ role: "system", content: PERSONA }, ...messages.map((m) => ({ role: m.role === "model" ? "assistant" : "user", content: m.text }))],
    }),
    signal,
  });
}

const FINISH = { stop: "STOP", length: "MAX_TOKENS", content_filter: "SAFETY" };

// Reads the event stream from Gemini or Vercel and yields { text, finish } pieces.
export async function* readStream(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() + "\n" : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        let data;
        try { data = JSON.parse(line.slice(5)); } catch { continue; }
        if (data.error) throw Object.assign(new Error("stream"), { status: Number(data.error.code) || 502 });
        if (data.choices) {
          const choice = data.choices[0];
          yield { text: choice?.delta?.content || "", finish: FINISH[choice?.finish_reason] || "" };
          continue;
        }
        const candidate = data.candidates?.[0];
        const text = (candidate?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join("");
        yield { text, finish: candidate?.finishReason || (data.promptFeedback?.blockReason ? "SAFETY" : "") };
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
