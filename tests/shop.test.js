// End-to-end tests: real HTTP requests, the real API and the real COBOL program,
// run against a throwaway copy of the catalog.

import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";

const folder = await mkdtemp(join(tmpdir(), "bookshop-"));
process.env.BOOKS_FILE = join(folder, "books.dat");
process.env.ORDERS_FILE = join(folder, "orders.dat");
const { server } = await import("../api/server.js");
const { paths } = await import("../api/cobol.js");

let base;
before(async () => {
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(async () => {
  await copyFile(paths.seed, paths.books);
  await rm(paths.orders, { force: true });
});
after(async () => {
  server.close();
  await rm(folder, { recursive: true });
});

const get = async (path) => (await fetch(base + path)).json();
async function post(path, cart) {
  const body = typeof cart === "string" ? cart : JSON.stringify({ shipping: "STANDARD", ...cart });
  const res = await fetch(base + path, { method: "POST", body });
  return { http: res.status, ...(await res.json()) };
}
const quote = (items, extra) => post("/api/quote", { items, ...extra });
const order = (items, extra) => post("/api/orders", { items, customer: "Grace Hopper", ...extra });
const stockOf = async (id) => (await get("/api/books")).books.find((b) => b.id === id).stock;
const codes = (reply) => reply.errors.map((e) => e.code);

test("the catalog and rules come from COBOL", async () => {
  const { books, rules } = await get("/api/books");
  assert.equal(books.length, 12);
  assert.deepEqual(books[0], {
    id: "B001", title: "Moby-Dick", author: "Herman Melville",
    genre: "Adventure", price: "16.99", stock: 12,
  });
  assert.equal(rules.taxPercent, "8.00");
});

test("a small order pays standard shipping and tax", async () => {
  const reply = await quote([{ id: "B002", quantity: 2 }]);
  assert.equal(reply.http, 200);
  assert.deepEqual(reply.totals, {
    subtotal: "23.00", bulkDiscount: "0.00", promoDiscount: "0.00",
    shipping: "4.99", tax: "1.84", total: "29.83",
  });
});

test("five copies earn the bulk discount, four do not", async () => {
  assert.equal((await quote([{ id: "B001", quantity: 4 }])).totals.bulkDiscount, "0.00");
  assert.equal((await quote([{ id: "B001", quantity: 5 }])).totals.bulkDiscount, "8.50");
});

test("READ10 stacks on the bulk discount", async () => {
  const reply = await quote(
    [{ id: "B001", quantity: 5 }, { id: "B003", quantity: 2 }], { promo: "read10" });
  assert.deepEqual(reply.totals, {
    subtotal: "110.93", bulkDiscount: "8.50", promoDiscount: "10.24",
    shipping: "0.00", tax: "7.38", total: "99.57",
  });
});

test("READ10 below its minimum gives a notice and no discount", async () => {
  const reply = await quote([{ id: "B002", quantity: 1 }], { promo: "READ10" });
  assert.equal(reply.totals.promoDiscount, "0.00");
  assert.equal(reply.notices[0].code, "PROMO-MINIMUM");
});

test("STUDENT5 discounts qualifying carts and notices below its minimum", async () => {
  const qualifying = await quote([{ id: "B002", quantity: 3 }], { promo: "STUDENT5" });
  assert.equal(qualifying.totals.promoDiscount, "5.00");
  assert.equal(qualifying.totals.total, "36.85");

  const belowMinimum = await quote([{ id: "B002", quantity: 1 }], { promo: "STUDENT5" });
  assert.equal(belowMinimum.totals.promoDiscount, "0.00");
  assert.equal(belowMinimum.notices[0].code, "PROMO-MINIMUM");
});

test("shipping: free over the threshold, FREESHIP covers standard only", async () => {
  assert.equal((await quote([{ id: "B003", quantity: 4 }])).totals.shipping, "4.99");
  assert.equal((await quote([{ id: "B010", quantity: 4 }])).totals.shipping, "0.00");
  const small = [{ id: "B002", quantity: 1 }];
  assert.equal((await quote(small, { promo: "FREESHIP" })).totals.shipping, "0.00");
  assert.equal(
    (await quote(small, { promo: "FREESHIP", shipping: "EXPRESS" })).totals.shipping, "12.99");
});

test("COBOL rejects quantities that are not whole numbers of 1 or more", async () => {
  for (const quantity of [0, -1, 2.5, "abc", "", null, "1 2"]) {
    const reply = await quote([{ id: "B001", quantity }]);
    assert.equal(reply.http, 422, `quantity ${quantity}`);
    assert.deepEqual(codes(reply), ["BAD-QUANTITY"], `quantity ${quantity}`);
    assert.deepEqual(reply.totals, {});
  }
});

test("COBOL reports every problem in the cart at once", async () => {
  const reply = await order([
    { id: "B012", quantity: 1 }, { id: "B008", quantity: 4 }, { id: "B011", quantity: 21 },
    { id: "ZZZZ", quantity: 1 }, { id: "B003", quantity: 1 }, { id: "B003", quantity: 1 },
  ], { promo: "NOPE", customer: " ", shipping: "DRONE" });
  assert.equal(reply.http, 422);
  assert.deepEqual(codes(reply), [
    "BAD-SHIPPING", "BAD-PROMO", "NO-NAME",
    "OUT-OF-STOCK", "LOW-STOCK", "OVER-LIMIT", "UNKNOWN-BOOK", "DUPLICATE-BOOK",
  ]);
});

test("empty and oversized carts are rejected", async () => {
  assert.deepEqual(codes(await quote([])), ["EMPTY-CART"]);
  const many = Array.from({ length: 60 }, (_, i) => ({ id: `X${i}`, quantity: 1 }));
  assert.ok(codes(await quote(many)).includes("TOO-MANY-LINES"));
});

test("a quote leaves stock alone, an order reduces it and is logged", async () => {
  await quote([{ id: "B001", quantity: 2 }]);
  assert.equal(await stockOf("B001"), 12);

  const reply = await order([{ id: "B001", quantity: 2 }]);
  assert.equal(reply.http, 201);
  assert.equal(reply.order.number, "000001");
  assert.equal(reply.order.customer, "Grace Hopper");
  assert.equal(await stockOf("B001"), 10);

  assert.equal((await order([{ id: "B002", quantity: 1 }])).order.number, "000002");
  const ledger = (await readFile(paths.orders, "utf8")).trim().split("\n");
  assert.deepEqual(ledger.map((row) => row[0]), ["H", "D", "H", "D"]);
});

test("a rejected order changes nothing", async () => {
  await order([{ id: "B001", quantity: 1 }, { id: "B012", quantity: 1 }]);
  assert.equal(await stockOf("B001"), 12);
  await assert.rejects(readFile(paths.orders));
});

test("simultaneous orders cannot oversell the last copies", async () => {
  const replies = await Promise.all(
    Array.from({ length: 6 }, () => order([{ id: "B008", quantity: 1 }])));
  assert.equal(replies.filter((r) => r.http === 201).length, 3);
  assert.equal(await stockOf("B008"), 0);
});

test("accented names survive the round trip", async () => {
  const reply = await order([{ id: "B001", quantity: 1 }], { customer: "Zoë Núñez" });
  assert.equal(reply.order.customer, "Zoë Núñez");
});

test("the API refuses input that does not fit a record", async () => {
  const item = { id: "B001", quantity: 1 };
  assert.equal((await post("/api/quote", "not json")).http, 400);
  assert.equal((await post("/api/quote", "{}")).http, 400);
  assert.equal((await quote([{ id: "B0011", quantity: 1 }])).http, 400);
  assert.equal((await order([item], { customer: "x\nB0029" })).http, 400);
  assert.equal((await order([item], { customer: "a|b" })).http, 400);
});

test("files outside public are not served", async () => {
  for (const path of ["/..%2fpackage.json", "/%2e%2e/api/server.js", "/nope.js"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});
