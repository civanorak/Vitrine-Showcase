/**
 * Local dev harness for the admin dashboard (M4), until Vercel exists (M5).
 *
 * Vercel Functions are not running locally, so this is a ~90-line Node server that
 * plays their role: it loads .env.local, imports the SAME endpoint handlers the
 * production functions export, and adapts Node's req/res to the minimal
 * Vercel-shaped interface those handlers expect. The endpoints talk to the REAL
 * Neon database through api/_db.ts — exactly as in production. Nothing here is a
 * mock; it is the production cores over a plain HTTP listener.
 *
 * Run:  npm run dev:admin      (tsx — resolves the cores' extensionless imports)
 *        then `npm run dev:dash` in another terminal
 * The Vite dev server (port 5174) proxies /api/* here (port 8787), so the browser
 * sees one same-origin app and the signed session cookie behaves as it will live.
 */

import fs from "node:fs";
import http from "node:http";

// --- load .env.local (same loader as scripts/smoke.mjs) --------------------
for (const line of fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}

const loginHandler = (await import("../api/admin/login.ts")).default;
const pinsHandler = (await import("../api/admin/pins.ts")).default;
const updateHandler = (await import("../api/admin/update.ts")).default;

const PORT = 8787;

/** Collect a request body and JSON-parse it, the way Vercel pre-parses req.body. */
function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => { data += c; });
    req.on("end", () => {
      if (!data) return resolve(undefined);
      try { resolve(JSON.parse(data)); } catch { resolve(undefined); }
    });
  });
}

/** Adapt Node's ServerResponse to the ApiResponse the handlers write to. */
function adaptRes(nodeRes) {
  let statusCode = 200;
  const res = {
    status(code) { statusCode = code; return res; },
    setHeader(k, v) { nodeRes.setHeader(k, v); },
    json(body) { nodeRes.writeHead(statusCode, { "content-type": "application/json" }); nodeRes.end(JSON.stringify(body)); },
    end() { nodeRes.writeHead(statusCode); nodeRes.end(); },
  };
  return res;
}

const server = http.createServer(async (nodeReq, nodeRes) => {
  const url = new URL(nodeReq.url, `http://localhost:${PORT}`);
  const route = `${nodeReq.method} ${url.pathname}`;

  const req = {
    method: nodeReq.method,
    query: Object.fromEntries(url.searchParams),
    headers: nodeReq.headers,
    body: nodeReq.method === "POST" ? await readBody(nodeReq) : undefined,
    socket: { remoteAddress: nodeReq.socket.remoteAddress },
  };
  const res = adaptRes(nodeRes);

  try {
    if (route === "POST /api/admin/login") return void (await loginHandler(req, res));
    if (route === "GET /api/admin/pins") return void (await pinsHandler(req, res));
    if (route === "POST /api/admin/update") return void (await updateHandler(req, res));
    nodeRes.writeHead(404, { "content-type": "application/json" });
    nodeRes.end(JSON.stringify({ error: "not found" }));
  } catch (e) {
    console.error(`${route} →`, e.message);
    if (!nodeRes.headersSent) { nodeRes.writeHead(500); nodeRes.end(JSON.stringify({ error: "server error" })); }
  }
});

server.listen(PORT, () => {
  console.log(`admin dev harness → http://localhost:${PORT}  (real Neon, eu-central-1)`);
  console.log("proxied from the Vite dashboard on :5174 — run `npm run dev:dash` next");
});
