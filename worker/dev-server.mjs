// Servidor local para probar el Worker sin wrangler.
// Uso: node dev-server.mjs
// Escucha en http://localhost:8787 y usa worker/.dev.vars.

import fs from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const env = { ...process.env };

const varsPath = path.join(here, ".dev.vars");
if (fs.existsSync(varsPath)) {
  for (const line of fs.readFileSync(varsPath, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
}

if (!env.ALLOW_DEV_ORIGINS) env.ALLOW_DEV_ORIGINS = "true";

const { default: worker } = await import("./src/index.js");

const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) headers.set(key, value.join(", "));
    else if (value !== undefined) headers.set(key, value);
  }
  if (!headers.has("origin")) headers.set("origin", "http://localhost:5173");

  let response;
  try {
    const request = new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    response = await worker.fetch(request, env);
  } catch (err) {
    response = new Response(
      JSON.stringify({ ok: false, error: { code: "DEV", message: String(err) } }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const out = {};
  response.headers.forEach((value, key) => { out[key] = value; });
  res.writeHead(response.status, out);
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.listen(8787, "127.0.0.1", () => {
  console.log("Worker local en http://localhost:8787");
  console.log("Modelo: " + (env.MODEL || "nvidia/nemotron-3-ultra-550b-a55b:free"));
});
