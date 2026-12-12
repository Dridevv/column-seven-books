// The bridge between JavaScript and COBOL.
//
// It writes a request as fixed-width records, runs the compiled COBOL program,
// and turns the pipe-delimited reply back into objects. It does no arithmetic
// and knows no shop rules: those live in cobol/BOOKSHOP.cbl.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const fromRoot = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

export const paths = {
  program: fromRoot("bin/bookshop"),
  seed: fromRoot("data/books.seed.dat"),
  books: process.env.BOOKS_FILE ?? fromRoot("data/books.dat"),
  orders: process.env.ORDERS_FILE ?? fromRoot("data/orders.dat"),
};

const TIMEOUT_MS = 5000;

/** The request cannot be written as a record (the caller's fault). */
export class RequestError extends Error {}
/** COBOL did not run or did not finish (our fault). */
export class EngineError extends Error {}

// Field widths match REQUEST-HEADER and REQUEST-ITEM in BOOKSHOP.cbl.
const HEADER = { action: 8, promo: 10, shipping: 8, customer: 30 };
const ITEM = { id: 4, quantity: 6 };

// Pads a value to its PIC X(n) width. A value that is too long is refused, not
// cut: cutting "B0011" to "B001" would quietly order a different book.
function field(name, value, width) {
  const text = String(value ?? "").trim();
  if (/[\p{Cc}|]/u.test(text)) {
    throw new RequestError(`The ${name} contains a character that is not allowed.`);
  }
  const bytes = Buffer.byteLength(text);
  if (bytes > width) throw new RequestError(`The ${name} is too long.`);
  return text + " ".repeat(width - bytes);
}

const record = (layout, values) =>
  Object.entries(layout)
    .map(([name, width]) => field(name, values[name], width))
    .join("");

export function encodeRequest(action, { items = [], ...header } = {}) {
  return [
    record(HEADER, { ...header, action }),
    ...items.map((item) => record(ITEM, item ?? {})),
  ].join("\n") + "\n";
}

// "BULK-DISCOUNT" -> "bulkDiscount"
const camel = (label) =>
  label.toLowerCase().replace(/-(.)/g, (_, letter) => letter.toUpperCase());

// Money stays as the exact text COBOL printed ("99.57"), so it never passes
// through floating point on its way to the screen.
export function decodeResponse(output) {
  const reply = {
    status: "", rules: {}, books: [], order: null,
    lines: [], copies: 0, totals: {}, errors: [], notices: [],
  };
  for (const row of output.split("\n")) {
    const [type, ...f] = row.trimEnd().split("|");
    switch (type) {
      case "STATUS": reply.status = f[0]; break;
      case "RULE": reply.rules[camel(f[0])] = f[1]; break;
      case "BOOK":
        reply.books.push({
          id: f[0], title: f[1], author: f[2], genre: f[3],
          price: f[4], stock: Number(f[5]),
        });
        break;
      case "ORDER":
        reply.order = { number: f[0], placedAt: f[1], customer: f[2] };
        break;
      case "LINE":
        reply.lines.push({
          id: f[0], title: f[1], quantity: Number(f[2]), price: f[3],
          gross: f[4], discount: f[5], net: f[6],
        });
        break;
      case "COPIES": reply.copies = Number(f[0]); break;
      case "TOTAL": reply.totals[camel(f[0])] = f[1]; break;
      case "ERROR":
      case "NOTICE":
        reply[type === "ERROR" ? "errors" : "notices"].push({
          code: f[0], bookId: f[1].trim() || null, message: f[2],
        });
        break;
    }
  }
  return reply;
}

function execute(request) {
  return new Promise((resolve, reject) => {
    const child = spawn(paths.program, {
      env: { ...process.env, BOOKS_FILE: paths.books, ORDERS_FILE: paths.orders },
      timeout: TIMEOUT_MS,
    });
    let output = "";
    let problems = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (output += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (problems += chunk));
    child.stdin.on("error", () => {}); // An early exit is reported by "close".
    child.on("error", (error) =>
      reject(new EngineError(`COBOL could not start: ${error.message}`)));
    child.on("close", (code, signal) =>
      code === 0
        ? resolve(output)
        : reject(new EngineError(
            `COBOL stopped (${signal ?? `exit ${code}`}): ${problems || output}`)));
    child.stdin.end(request);
  });
}

// COBOL rewrites the stock file during an order, so runs happen one at a time.
// Two customers can then never buy the same last copy.
let queue = Promise.resolve();

export async function runCobol(action, cart) {
  const request = encodeRequest(action, cart);
  const run = queue.then(async () => {
    if (!existsSync(paths.books)) await copyFile(paths.seed, paths.books);
    return execute(request);
  });
  queue = run.catch(() => {});
  const response = await run;
  return { ...decodeResponse(response), trace: { request, response } };
}
