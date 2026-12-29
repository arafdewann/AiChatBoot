// Small local server: npm start, then open http://localhost:3000
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import * as chat from "../api/chat.js";

const root = fileURLToPath(new URL("../public", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
// Same security headers as the live site.
const { headers } = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const security = Object.fromEntries(headers[0].headers.map((h) => [h.key, h.value]));
const port = Number(process.env.PORT) || 3000;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/api/chat") {
    const handler = chat[req.method];
    if (!handler) return res.writeHead(405).end();
    const stop = new AbortController();
    res.on("close", () => stop.abort());
    const answer = await handler(new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method, headers: req.headers, signal: stop.signal,
      ...(req.method === "POST" && { body: Readable.toWeb(req), duplex: "half" }),
    }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    if (!answer.body) return res.end();
    return Readable.fromWeb(answer.body).on("error", () => res.destroy()).pipe(res);
  }
  try {
    const file = normalize(join(root, decodeURIComponent(pathname === "/" ? "/index.html" : pathname)));
    if (!file.startsWith(root + sep)) throw new Error("outside");
    const body = await readFile(file);
    res.writeHead(200, { ...security, "Content-Type": `${types[extname(file)] || "application/octet-stream"}; charset=utf-8` }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Groupmate is running at http://localhost:${port}`));
