# Study guide

Use this to get ready to explain the project in your own words.

## The 30-second explanation

> The browser collects the books and quantities and sends them to my API as JSON. The API rewrites them as fixed-width records and runs my compiled COBOL program. COBOL reads the catalog, checks the order, calculates the discounts, shipping, tax and total, and prints the result. The API turns that into JSON and the browser shows it.

## Follow one order through the code

Open these side by side and follow the order down:

1. `placeOrder` in `public/app.js` sends the cart to `POST /api/orders`.
2. `readCart` in `api/server.js` reads the JSON and passes it to `runCobol("ORDER", …)`.
3. `encodeRequest` in `api/cobol.js` pads each value to the width COBOL expects.
4. `execute` starts `bin/bookshop` and writes the records to its standard input.
5. `MAIN-PROCESS` in `cobol/BOOKSHOP.cbl` reads them, loads the catalog, and runs `PROCESS-CART`.
6. `VALIDATE-CART` checks everything. If anything is wrong, COBOL prints `STATUS|REJECTED` and the reasons.
7. `CALCULATE-TOTALS` does the arithmetic. `COMMIT-ORDER` saves the stock and the ledger.
8. `decodeResponse` turns the printed lines back into an object, and `showReceipt` displays it.

## Check the maths by hand

5 × Moby-Dick and 2 × Pride and Prejudice with `READ10`:

| Step | Calculation | Amount |
| --- | --- | --- |
| Subtotal | 5 × 16.99 + 2 × 12.99 | 110.93 |
| Bulk discount | 10% of 84.95, rounded | −8.50 |
| Promo | 10% of 102.43, rounded | −10.24 |
| Shipping | 92.19 is at least 60 | 0.00 |
| Tax | 8% of 92.19, rounded | 7.38 |
| **Total** | | **99.57** |

3 × B002 with `STUDENT5`:

| Step | Calculation | Amount |
| --- | --- | --- |
| Subtotal | 3 × 11.50 | 34.50 |
| Promo | 34.50 is at least 30, so subtract 5.00 | −5.00 |
| Shipping | 29.50 is below 60 | 4.99 |
| Tax | 8% of 29.50, rounded | 2.36 |
| **Total** | | **36.85** |

## Questions you may be asked

**How can you prove COBOL does the work?**
Change `TAX-PERCENT` from 8 to 50 in `BOOKSHOP.cbl`, restart with `npm start`, and the total changes. Or delete `bin/bookshop` while the shop is running: ordering stops working.

**How do Node and COBOL talk?**
Through standard input and output. Node starts the program, writes text to it, and reads what it prints. No library connects them.

**What does `PIC 9(7)V99` mean?**
Seven digits, then two decimal digits. `V` marks where the decimal point is without storing it, so $16.99 is stored as `001699` in the catalog. Money is exact decimal, which avoids the tiny errors of floating-point numbers (in JavaScript, `0.1 + 0.2` is not exactly `0.3`).

**What does `ROUNDED` do?**
Without it COBOL cuts off extra decimals. With it, 8.495 becomes 8.50.

**What is an 88 level? A 78 level?**
An `88` gives a name to a value, so `IF PROMO-READ10` means "if the promo code is READ10". A `78` is a named constant; the shop's rules are 78s.

**Why does the quantity arrive as text?**
So COBOL can check it. `PARSE-QUANTITY` accepts only digits, so `-1`, `2.5` and `abc` are all rejected.

**What if two people buy the last copy together?**
The API runs COBOL one request at a time. The second order sees the new stock and is rejected. A test covers this.

**Why fixed-width records?**
They are how COBOL programs traditionally exchange data: each field is found by its position. The widths in `api/cobol.js` must match the `PIC` clauses in `REQUEST-HEADER` and `REQUEST-ITEM`.

## Make it yours

Try these in order. Each teaches a different part of the project.

1. **Add a book.** Add a line to `data/books.seed.dat`, keeping the columns lined up, then run `npm run reset`. One test expects exactly 12 books, so update it too.
2. **Draw its cover.** Add an entry in `public/covers.js`. Without one, it gets a plain cover.
3. **Change a rule.** Edit a 78-level value in `BOOKSHOP.cbl`. Run `npm test` and see which tests notice.
4. **Add a promo code.** Add an 88 level under `WS-PROMO`, allow it in `VALIDATE-CART`, and apply it in `APPLY-PROMO`. Then write a test.

## Before you submit

- [ ] The GitHub repository is **public** (check it in a private browser window)
- [ ] The **Test** workflow is green in the Actions tab
- [ ] A new Codespace opens the shop
- [ ] You finished [Code with GitHub Codespaces](https://learn.microsoft.com/en-us/training/modules/code-with-github-codespaces/) on Microsoft Learn while signed in
- [ ] Your achievement link opens in a private browser window
- [ ] You can explain the section above without reading it
