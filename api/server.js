// HTTP API and static file server. It uses only Node's standard library.
//
//   GET  /api/books    the catalog and shop rules
//   POST /api/quote    price a cart without buying it
//   POST /api/orders   place the order
//   GET  /api/health   is the COBOL program answering?

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { EngineError, RequestError, runCobol } from "./cobol.js";

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));
const MAX_BODY_BYTES = 20_000;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readCart(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new RequestError("The request is too large.");
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError("The request is not valid JSON.");
  }
  if (!Array.isArray(body?.items)) {
    throw new RequestError('The request needs an "items" list.');
  }
  const { items, promo, shipping, customer } = body;
  return { items, promo, shipping, customer };
}

// 422 means the request was readable but COBOL's rules turned it down.
const sendResult = (res, reply, success) =>
  sendJson(res, reply.status === "OK" ? success : 422, reply);

const routes = {
  "GET /api/books": async (req, res) => sendResult(res, await runCobol("CATALOG"), 200),
  "POST /api/quote": async (req, res) =>
    sendResult(res, await runCobol("QUOTE", await readCart(req)), 200),
  "POST /api/orders": async (req, res) =>
    sendResult(res, await runCobol("ORDER", await readCart(req)), 201),
  "GET /api/health": async (req, res) => {
    const { status, books } = await runCobol("CATALOG");
    sendJson(res, 200, { engine: "COBOL", status, titles: books.length });
  },
};

async function sendFile(pathname, res) {
  const path = normalize(join(PUBLIC, pathname === "/" ? "index.html" : pathname));
  const type = TYPES[extname(path)];
  if (!path.startsWith(PUBLIC) || !type) return sendJson(res, 404, { message: "Not found." });
  try {
    const file = await readFile(path);
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    res.end(file);
  } catch {
    sendJson(res, 404, { message: "Not found." });
  }
}

export const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(req.url.split("?")[0]);
    const route = routes[`${req.method} ${pathname}`];
    if (route) await route(req, res);
    else if (req.method === "GET" && !pathname.startsWith("/api/")) await sendFile(pathname, res);
    else sendJson(res, 404, { message: "Not found." });
  } catch (error) {
    if (error instanceof RequestError || error instanceof URIError) {
      sendJson(res, 400, { message: error.message });
    } else {
      console.error(error);
      sendJson(res, error instanceof EngineError ? 503 : 500, {
        message: "The order system is not responding. Try again in a moment.",
      });
    }
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  server.on("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    console.error(`Port ${port} is already in use. The shop may already be open at http://localhost:${port}`);
    console.error(`Stop the other copy with Ctrl+C, or use another port: PORT=${port + 1} npm start`);
    process.exit(1);
  });
  server.listen(port, () => console.log(`Column Seven Books is open at http://localhost:${port}`));
}
