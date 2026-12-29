import { callGemini, cleanMessages, readStream } from "./groupmate.js";
import { renderMarkdown } from "./markdown.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

const STARTERS = [
  "Explain recursion like I missed the lecture",
  "Quiz me on a topic before my exam",
  "Help me split up a group project fairly",
  "Make my email to the professor sound better",
];

const ERRORS = {
  no_key: "There's no API key yet. Add a free Gemini key to start chatting.",
  bad_key: "Google didn't accept that API key. Check it and save it again.",
  slow_down: "That's a lot of messages at once. Wait a minute, then try again.",
  credit: "This site's free AI credit is used up for this month. You can add your own free Gemini key to keep going.",
  limit: "The free limit is used up for now. Wait a minute and try again. If it keeps happening, today's limit is finished.",
  offline: "You're offline or the connection dropped. Check your internet, then try again.",
  blocked: "The safety filter stopped that reply. Try asking in a different way.",
  empty: "No reply came back. Try again.",
  upstream: "The AI isn't answering right now. Try again in a moment.",
};

const store = {
  get(name, fallback) { try { return JSON.parse(localStorage.getItem(`groupmate.${name}`)) ?? fallback; } catch { return fallback; } },
  set(name, value) { try { localStorage.setItem(`groupmate.${name}`, JSON.stringify(value)); return true; } catch { return false; } },
};
const ownKey = { // Kept as plain text so it is never parsed.
  get() { try { return localStorage.getItem("groupmate.key") || ""; } catch { return ""; } },
  set(v) { try { v ? localStorage.setItem("groupmate.key", v) : localStorage.removeItem("groupmate.key"); return true; } catch { return false; } },
};

let chats = store.get("chats", []);
if (!Array.isArray(chats)) chats = [];
let current = null;      // the open chat, or null for a new one
let running = null;      // { chat, reply, stop } while a reply is streaming
let serverReady = null;  // null until the server answers
let stick = true;        // follow the reply while the reader is at the bottom

const save = () => {
  chats = chats.slice(0, 60);
  if (!store.set("chats", chats)) toast("This browser is blocking storage, so chats won't be saved.");
};

/* ---------- drawing ---------- */

function drawChats() {
  $("chats").replaceChildren(...chats.map((chat) => {
    const open = el("button", { type: "button", className: "open", textContent: chat.title, onclick: () => openChat(chat) });
    if (chat === current) open.setAttribute("aria-current", "true");
    const remove = el("button", { type: "button", className: "delete", ariaLabel: `Delete chat: ${chat.title}`, onclick: () => deleteChat(chat) });
    remove.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';
    return el("li", { className: chat === current ? "current" : "" }, open, remove);
  }));
}

function drawReply(node, message, live) {
  const body = el("div", { className: "body" });
  if (message.text) body.append(renderMarkdown(message.text));
  else if (live) body.append(el("div", { className: "typing", role: "img", ariaLabel: "Groupmate is typing" }, el("i"), el("i"), el("i")));
  const side = el("div", {}, body);
  if (message.error) side.append(el("p", { className: "error", textContent: ERRORS[message.error] || ERRORS.upstream }));
  if (message.cut) side.append(el("p", { className: "small", textContent: "That reply hit the length limit. Say \"continue\" for the rest." }));
  if (!live) {
    const tools = el("div", { className: "tools" });
    if (message.text) tools.append(el("button", { type: "button", textContent: "Copy", onclick: (e) => copy(message.text, e.currentTarget) }));
    if (message === current?.messages.at(-1)) tools.append(el("button", { type: "button", textContent: "Try again", onclick: retry }));
    if (["no_key", "bad_key", "credit"].includes(message.error)) tools.append(el("button", { type: "button", textContent: "Add key", onclick: openSettings }));
    side.append(tools);
  }
  node.replaceChildren(el("img", { src: "icon.svg", alt: "", width: 32, height: 32 }), side);
}

function draw() {
  $("empty").hidden = Boolean(current);
  $("title").textContent = current?.title || "New chat";
  document.title = current ? `${current.title} | Groupmate` : "Groupmate";
  $("messages").replaceChildren(...(current?.messages || []).map((m) => {
    if (m.role === "user") return el("div", { className: "msg user" }, el("div", { className: "body", textContent: m.text }));
    const node = el("div", { className: "msg bot" });
    const live = running?.reply === m;
    drawReply(node, m, live);
    if (live) running.node = node;
    return node;
  }));
  drawChats();
  updateSend();
  toBottom();
}

function toBottom() { stick = true; $("scroll").scrollTop = $("scroll").scrollHeight; $("to-bottom").hidden = true; }

function updateSend() {
  const busy = Boolean(running);
  $("send").classList.toggle("busy", busy);
  $("send").ariaLabel = busy ? "Stop reply" : "Send message";
  $("send").disabled = !busy && !$("input").value.trim();
  $("setup").hidden = Boolean(ownKey.get()) || serverReady !== false;
}

function fitInput() { const i = $("input"); i.style.height = "auto"; i.style.height = `${Math.min(i.scrollHeight, 200)}px`; }

let toastTimer;
function toast(text, undo) {
  const [label, button] = $("toast").children;
  label.textContent = text;
  button.hidden = !undo;
  button.onclick = () => { $("toast").hidden = true; undo(); };
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, undo ? 7000 : 4000);
}

async function copy(text, button) {
  const label = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = "Copied"; } catch { button.textContent = "Couldn't copy"; }
  setTimeout(() => { button.textContent = label; }, 1600);
}

/* ---------- chats ---------- */

function openChat(chat) { current = chat; closeSide(); draw(); if (matchMedia("(hover: hover)").matches) $("input").focus(); }

function deleteChat(chat) {
  if (running?.chat === chat) running.stop.abort();
  const place = chats.indexOf(chat);
  chats = chats.filter((c) => c !== chat);
  const wasOpen = current === chat;
  if (wasOpen) current = null;
  save();
  wasOpen ? draw() : drawChats();
  toast("Chat deleted.", () => { chats.splice(place, 0, chat); save(); openChat(chat); });
}

/* ---------- talking to Gemini ---------- */

async function ask(messages, signal) {
  const key = ownKey.get();
  if (key) {
    const response = await callGemini({ key, messages, signal });
    if (response.ok) return response;
    const reason = await response.text().catch(() => "");
    if ([401, 403].includes(response.status) || /API.?key/i.test(reason)) throw { code: "bad_key" };
    throw { code: response.status === 429 ? "limit" : "upstream" };
  }
  const response = await fetch("api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }), signal });
  if (response.ok) return response;
  const { code } = await response.json().catch(() => ({}));
  if (code === "no_key") serverReady = false;
  throw { code: code in ERRORS ? code : "upstream" };
}

async function reply(chat) {
  const history = cleanMessages(chat.messages.filter((m) => !(m.role === "model" && !m.text)));
  const message = { role: "model", text: "" };
  chat.messages.push(message);
  const job = running = { chat, reply: message, stop: new AbortController(), node: null };
  draw();
  $("live").textContent = "Groupmate is typing.";

  let queued = false;
  const paint = () => {
    queued = false;
    if (running !== job || current !== chat) return;
    drawReply(job.node, message, true);
    if (stick) $("scroll").scrollTop = $("scroll").scrollHeight;
  };
  try {
    const response = await ask(history, job.stop.signal);
    let finish = "";
    for await (const piece of readStream(response.body)) {
      message.text += piece.text;
      finish = piece.finish || finish;
      if (!queued) { queued = true; requestAnimationFrame(paint); }
    }
    if (finish === "MAX_TOKENS") message.cut = true;
    else if (finish && finish !== "STOP") message.error = "blocked";
    else if (!message.text) message.error = "empty";
  } catch (error) {
    if (job.stop.signal.aborted) { if (!message.text) chat.messages.splice(chat.messages.indexOf(message), 1); }
    else message.error = error.code || (error.status === 429 ? "limit" : error.status ? "upstream" : "offline");
  }
  running = null;
  save();
  $("live").textContent = message.error ? ERRORS[message.error] : message.text ? "Groupmate replied." : "Stopped.";
  if (current === chat) {
    if (job.node && chat.messages.includes(message)) drawReply(job.node, message, false); else draw();
    if (stick) toBottom();
  }
  updateSend();
}

function send(text) {
  text = text.trim();
  if (!text || running) return;
  if (!current) {
    const title = text.replace(/\s+/g, " ");
    current = { id: crypto.randomUUID?.() || String(Date.now()), title: title.length > 44 ? `${title.slice(0, 43).trimEnd()}…` : title, messages: [] };
  }
  chats = [current, ...chats.filter((c) => c !== current)];
  current.messages.push({ role: "user", text });
  save();
  reply(current);
}

function retry() {
  if (running || !current) return;
  if (current.messages.at(-1).role === "model") current.messages.pop();
  if (current.messages.at(-1)?.role === "user") reply(current);
}

/* ---------- menus and events ---------- */

function openSide() { document.body.classList.add("side-open"); document.querySelector("main").inert = true; $("close-side").focus(); }
function closeSide() {
  if (!document.body.classList.contains("side-open")) return;
  document.body.classList.remove("side-open");
  document.querySelector("main").inert = false;
  $("open-side").focus();
}
function openSettings() { $("key").value = ownKey.get(); $("remove-key").hidden = !ownKey.get(); closeSide(); $("settings").showModal(); }

function labelTheme() { $("theme").lastElementChild.textContent = document.documentElement.dataset.theme === "dark" ? "Light theme" : "Dark theme"; }

const newChat = () => openChat(null);
$("new-chat").onclick = newChat;
$("new-small").onclick = newChat;
$("open-side").onclick = openSide;
$("close-side").onclick = closeSide;
$("shade").onclick = closeSide;
$("open-settings").onclick = openSettings;
$("setup-open").onclick = openSettings;
$("cancel-key").onclick = () => $("settings").close();
$("remove-key").onclick = () => { ownKey.set(""); $("settings").close(); updateSend(); toast("Key removed."); };
$("key-form").onsubmit = () => {
  const saved = ownKey.set($("key").value.trim());
  updateSend();
  toast(saved ? "Key saved." : "This browser is blocking storage, so the key wasn't saved.");
};
$("theme").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("groupmate.theme", next); } catch {}
  labelTheme();
};
$("form").onsubmit = (event) => {
  event.preventDefault();
  if (running) return running.stop.abort();
  const text = $("input").value;
  if (!text.trim()) return;
  $("input").value = "";
  fitInput();
  send(text);
};
$("input").oninput = () => { fitInput(); updateSend(); };
$("input").onkeydown = (event) => {
  // On phones, Enter makes a new line. On computers it sends.
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || matchMedia("(pointer: coarse)").matches) return;
  event.preventDefault();
  if (!running) $("form").requestSubmit();
};
$("scroll").onscroll = () => {
  const s = $("scroll");
  stick = s.scrollHeight - s.scrollTop - s.clientHeight < 90;
  $("to-bottom").hidden = stick || !current;
};
$("to-bottom").onclick = toBottom;
$("messages").onclick = (event) => {
  const button = event.target.closest(".copy-code");
  if (button) copy(button.closest(".code").querySelector("pre").textContent, button);
};
document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSide(); });
matchMedia("(min-width: 801px)").addEventListener("change", closeSide);

$("starters").append(...STARTERS.map((text) => el("li", {}, el("button", { type: "button", textContent: text, onclick: () => send(text) }))));
labelTheme();
draw();
fetch("api/chat").then((r) => r.json()).then((r) => { serverReady = Boolean(r.ready); }).catch(() => { serverReady = false; }).finally(updateSend);
