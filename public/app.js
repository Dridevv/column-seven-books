// The shop's interface. It keeps track of what the customer picked, sends that
// to the API, and shows what comes back. It never works out a price itself.

import { coverFor } from "./covers.js";

const $ = (id) => document.getElementById(id);
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isZero = (amount) => Number(amount) === 0;

const state = {
  books: [],
  rules: {},
  genre: "All",
  cart: loadCart(), // Map of book ID -> quantity exactly as typed
  promo: "",
  quote: null,
  placing: false,
};

/* ---- Talking to the API ------------------------------------------------ */

async function api(path, cart) {
  const response = await fetch(path, cart && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cart),
  });
  const reply = await response.json();
  // 422 carries COBOL's list of problems, so it is an answer and not a failure.
  if (!response.ok && response.status !== 422) throw new Error(reply.message);
  return reply;
}

const cartRequest = () => ({
  items: [...state.cart].map(([id, quantity]) => ({ id, quantity })),
  promo: state.promo,
  shipping: document.querySelector("[name=shipping]:checked").value,
  customer: $("customer").value,
});

async function loadBooks() {
  try {
    const { books, rules } = await api("/api/books");
    Object.assign(state, { books, rules });
    showRules();
    showGenres();
    showBooks();
  } catch {
    $("shelf-message").hidden = false;
    $("shelf-message").textContent = "The shelves did not load. Refresh the page to try again.";
  }
}

// Each change asks COBOL for a new quote. If an older answer arrives late,
// its number no longer matches and it is ignored.
let latest = 0;
let timer;
function cartChanged({ wait = 0 } = {}) {
  saveCart();
  state.quote = null;
  const number = ++latest;
  clearTimeout(timer);
  showOrder();
  if (state.cart.size > 0) timer = setTimeout(() => requestQuote(number), wait);
}

async function requestQuote(number) {
  let quote;
  try {
    quote = await api("/api/quote", cartRequest());
  } catch (error) {
    if (number === latest) $("order-message").textContent = error.message;
    return;
  }
  if (number !== latest) return;

  const badPromo = quote.errors.find((e) => e.code === "BAD-PROMO");
  if (badPromo) {
    state.promo = "";
    cartChanged();
    showPromoMessage(badPromo.message, true);
    return;
  }
  state.quote = quote;
  if (state.promo) showPromoMessage(quote.notices[0]?.message ?? `${state.promo} applied.`);
  showOrder();
}

async function placeOrder(event) {
  event.preventDefault();
  if (state.placing || state.quote?.status !== "OK") return;
  state.placing = true;
  showOrder();
  let failure = "";
  try {
    const reply = await api("/api/orders", cartRequest());
    if (reply.status === "OK") {
      showReceipt(reply);
      state.cart.clear();
      state.promo = $("promo").value = "";
      showPromoMessage("");
      cartChanged();
    } else {
      const noName = reply.errors.find((e) => e.code === "NO-NAME");
      $("customer-message").textContent = noName?.message ?? "";
      if (noName) $("customer").focus();
      // If only the name is missing, the prices on screen are still right.
      if (reply.errors.some((e) => e !== noName)) state.quote = reply;
    }
    await loadBooks(); // Stock has changed, here or in someone else's order.
  } catch (error) {
    failure = error.message;
  }
  state.placing = false;
  showOrder();
  if (failure) $("order-message").textContent = failure;
}

/* ---- Cart -------------------------------------------------------------- */

function loadCart() {
  try {
    return new Map(JSON.parse(localStorage.getItem("cart")) ?? []);
  } catch {
    return new Map();
  }
}
function saveCart() {
  try {
    localStorage.setItem("cart", JSON.stringify([...state.cart]));
  } catch { /* Private browsing: the cart just lasts until the page closes. */ }
}

function changeQuantity(id, action) {
  const current = Math.trunc(Number(state.cart.get(id))) || 0;
  const next = { add: 1, more: current + 1, fewer: current - 1, remove: 0 }[action];
  if (next > 0) state.cart.set(id, String(next));
  else state.cart.delete(id);
  cartChanged();
  if (action === "add") document.querySelector(`.book[data-id="${id}"] [data-action=more]`).focus();
}

/* ---- Showing things ---------------------------------------------------- */

const stepper = (id, title, quantity) => `
  <div class="stepper">
    <button type="button" data-action="fewer" aria-label="One fewer copy of ${escape(title)}">−</button>
    <input data-quantity inputmode="numeric" maxlength="6" autocomplete="off" value="${escape(quantity)}" aria-label="Copies of ${escape(title)}">
    <button type="button" data-action="more" aria-label="One more copy of ${escape(title)}">+</button>
  </div>`;

function showRules() {
  const r = state.rules;
  const whole = (amount) => amount.replace(/\.00$/, "");
  $("offer").textContent =
    `Buy ${whole(r.bulkCopies)} or more copies of a title and save ${whole(r.bulkPercent)}% on it. ` +
    `Standard shipping is free from $${whole(r.freeShipping)}.`;
  $("standard-fee").textContent = `$${r.standardFee}`;
  $("express-fee").textContent = `$${r.expressFee}`;
}

function showGenres() {
  const genres = ["All", ...new Set(state.books.map((book) => book.genre))];
  $("genres").innerHTML = genres.map((genre) =>
    `<button type="button" data-genre="${escape(genre)}" aria-pressed="${genre === state.genre}">${escape(genre)}</button>`).join("");
}

function showBooks() {
  const search = $("search").value.trim().toLowerCase();
  const sorters = {
    title: (a, b) => a.title.localeCompare(b.title),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
  };
  const books = state.books.filter((book) =>
    (state.genre === "All" || book.genre === state.genre) &&
    `${book.title} ${book.author}`.toLowerCase().includes(search));
  const sorter = sorters[$("sort").value];
  if (sorter) books.sort(sorter);

  $("books").innerHTML = books.map((book) => {
    const { id, title, author, price, stock } = book;
    const low = stock > 0 && stock <= 5;
    return `<li class="book ${stock ? "" : "sold-out"}" data-id="${id}">
      ${coverFor(book)}
      <h2>${escape(title)}</h2>
      <p class="author">${escape(author)}</p>
      <p class="facts"><span class="price">$${price}</span>
        <span class="stock ${low ? "low" : ""}">${low ? `Only ${stock} left` : stock ? `${stock} in stock` : "Sold out"}</span></p>
      <button type="button" class="add" data-action="add" ${stock ? "" : "disabled"} aria-label="${stock ? "Add" : "Sold out:"} ${escape(title)}">${stock ? "Add to order" : "Sold out"}</button>
      ${stepper(id, title, "")}
    </li>`;
  }).join("");
  $("shelf-message").hidden = books.length > 0;
  $("shelf-message").textContent = "No books match. Try another title, author or genre.";
  syncSteppers();
}

// Updates quantities in place, so a field is never replaced while being typed in.
function syncSteppers() {
  const badBooks = new Set(state.quote?.errors.map((e) => e.bookId));
  for (const holder of document.querySelectorAll("[data-id]")) {
    const { id } = holder.dataset;
    const box = holder.querySelector(".stepper");
    const input = box.querySelector("input");
    const inCart = state.cart.has(id);
    const add = holder.querySelector(".add");
    if (add) {
      add.hidden = inCart;
      box.hidden = !inCart;
    }
    if (inCart && input !== document.activeElement) input.value = state.cart.get(id);
    box.classList.toggle("invalid", badBooks.has(id));
    input.setAttribute("aria-invalid", badBooks.has(id));
  }
}

function totalsHtml({ totals }) {
  const row = (label, amount, sign = "") => `<div><dt>${label}</dt><dd>${sign}$${amount}</dd></div>`;
  return [
    row("Subtotal", totals.subtotal),
    isZero(totals.bulkDiscount) ? "" : row("Bulk discount", totals.bulkDiscount, "−"),
    isZero(totals.promoDiscount) ? "" : row("Promo discount", totals.promoDiscount, "−"),
    isZero(totals.shipping) ? "<div><dt>Shipping</dt><dd>Free</dd></div>" : row("Shipping", totals.shipping),
    row(`Tax (${Number(state.rules.taxPercent)}%)`, totals.tax),
    `<div class="grand"><dt>Total</dt><dd>$${totals.total}</dd></div>`,
  ].join("");
}

function showOrder() {
  const { cart, quote } = state;
  $("empty").hidden = cart.size > 0;
  $("filled").hidden = cart.size === 0;
  $("order-bar").hidden = cart.size === 0;

  // Rebuild the list only when a title is added or removed.
  const list = $("lines");
  const ids = [...cart.keys()];
  if ([...list.children].map((line) => line.dataset.id).join() !== ids.join()) {
    list.innerHTML = ids.map((id) => {
      const title = state.books.find((book) => book.id === id)?.title ?? id;
      return `<li class="line" data-id="${escape(id)}">
        <div class="line-top"><span>${escape(title)}</span><span data-net></span></div>
        <div class="line-bottom">${stepper(id, title, cart.get(id))}<span data-each></span>
          <button type="button" class="remove" data-action="remove" aria-label="Remove ${escape(title)}">Remove</button></div>
        <p class="saving" data-saving></p><p class="message error" data-error role="alert"></p>
      </li>`;
    }).join("");
  }
  syncSteppers();
  $("totals").classList.toggle("stale", !quote);
  $("place").disabled = state.placing || quote?.status !== "OK";
  $("place").textContent = state.placing ? "Placing order…" : "Place order";
  $("order-bar").innerHTML = `<span>View order</span><span>${quote?.totals.total ? `$${quote.totals.total}` : ""}</span>`;
  if (!quote) return;

  for (const line of list.children) {
    const priced = quote.lines.find((l) => l.id === line.dataset.id);
    const problem = quote.errors.find((e) => e.bookId === line.dataset.id);
    const put = (name, text) => (line.querySelector(`[data-${name}]`).textContent = text);
    put("net", priced ? `$${priced.net}` : "");
    put("each", priced ? `$${priced.price} each` : "");
    put("saving", priced && !isZero(priced.discount) ? `Bulk discount saves $${priced.discount}` : "");
    put("error", problem?.message ?? "");
  }
  const orderProblem = quote.errors.find((e) => !e.bookId && e.code !== "NO-NAME");
  $("order-message").textContent = orderProblem?.message ??
    (quote.errors.some((e) => e.bookId) ? "Fix the marked books to see your total." : "");
  $("totals").innerHTML = quote.status === "OK" ? totalsHtml(quote) : "";
  $("trace-request").textContent = quote.trace.request;
  $("trace-response").textContent = quote.trace.response;
}

function showPromoMessage(text, isError = false) {
  $("promo-message").textContent = text;
  $("promo-message").classList.toggle("error", isError);
}

function showReceipt(reply) {
  $("receipt-heading").textContent = `Order ${reply.order.number} is placed`;
  $("receipt-details").textContent =
    `${reply.copies} ${reply.copies === 1 ? "copy" : "copies"} for ${reply.order.customer}`;
  $("receipt-lines").innerHTML = reply.lines.map((line) => `
    <li class="line"><div class="line-top"><span>${escape(line.title)}</span><span>$${line.net}</span></div>
    <div class="line-bottom">${line.quantity} × $${line.price}</div></li>`).join("");
  $("receipt-totals").innerHTML = totalsHtml(reply);
  $("receipt").showModal();
}

/* ---- Events ------------------------------------------------------------ */

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) changeQuantity(button.closest("[data-id]").dataset.id, button.dataset.action);
});
document.addEventListener("input", (event) => {
  if (!event.target.matches("[data-quantity]")) return;
  state.cart.set(event.target.closest("[data-id]").dataset.id, event.target.value);
  cartChanged({ wait: 250 });
});
$("genres").addEventListener("click", (event) => {
  const { genre } = event.target.dataset;
  if (!genre) return;
  state.genre = genre;
  for (const button of $("genres").children) button.setAttribute("aria-pressed", button.dataset.genre === genre);
  showBooks();
});
$("search").addEventListener("input", showBooks);
$("sort").addEventListener("change", showBooks);
document.querySelector(".shipping").addEventListener("change", () => cartChanged());
function applyPromo() {
  state.promo = $("promo").value.trim().toUpperCase();
  showPromoMessage("");
  cartChanged();
}
$("apply").addEventListener("click", applyPromo);
$("promo").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault(); // Enter applies the code instead of placing the order.
  applyPromo();
});
$("customer").addEventListener("input", () => ($("customer-message").textContent = ""));
$("order-form").addEventListener("submit", placeOrder);

await loadBooks();
cartChanged();
