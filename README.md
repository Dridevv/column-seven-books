# Column Seven Books

An online bookstore whose prices, discounts, stock checks and totals are all worked out by a COBOL program.

The name comes from COBOL itself: in classic fixed-format source code, column 7 is the indicator column, where an asterisk marks a comment.

## Run it

**GitHub Codespaces (easiest).** On GitHub choose **Code → Codespaces → Create codespace**. It installs COBOL, runs the tests and opens the shop by itself.

**On your own computer.** You need Node 20 or newer and GnuCOBOL.

```bash
brew install gnucobol
```

```bash
npm start
```

On Ubuntu or Debian, install COBOL with `sudo apt-get install gnucobol3`. Then open <http://localhost:3000>. There are no npm packages to install.

| Command | What it does |
| --- | --- |
| `npm start` | Compiles the COBOL and opens the shop on port 3000 |
| `npm run dev` | The same, and restarts when a file in `api/` changes |
| `npm test` | Compiles the COBOL and tests the whole path from HTTP to COBOL |
| `npm run reset` | Restores the starting stock and clears all orders |

## How it fits together

```mermaid
sequenceDiagram
    participant UI as Browser (public/)
    participant API as Node API (api/)
    participant COBOL as BOOKSHOP (cobol/)
    participant Files as data/*.dat
    UI->>API: POST /api/orders (JSON)
    API->>COBOL: fixed-width records on stdin
    COBOL->>Files: read catalog and stock
    COBOL->>COBOL: validate, discount, ship, tax, total
    COBOL->>Files: rewrite stock, append to ledger
    COBOL->>API: pipe-delimited records on stdout
    API->>UI: JSON result
```

| Part | File | Job |
| --- | --- | --- |
| UI | [public/app.js](public/app.js) | Collects choices, shows results. Calculates no prices. |
| API | [api/server.js](api/server.js) | Receives HTTP requests and sends replies |
| Bridge | [api/cobol.js](api/cobol.js) | Turns JSON into records, runs COBOL, turns the reply into JSON |
| Backend | [cobol/BOOKSHOP.cbl](cobol/BOOKSHOP.cbl) | Every rule, check and calculation |
| Data | [data/books.seed.dat](data/books.seed.dat) | The starting catalog, as fixed-width records |

To see it happen, add a book and open **See the COBOL records** under the order. It shows the exact text sent to COBOL and the exact text that came back.

## Shop rules (all in COBOL)

- Quantities must be whole numbers from 1 to 20 per title, and no more than the stock.
- 5 or more copies of one title: 10% off that title.
- `READ10`: 10% off the books once they reach $50 after bulk discounts.
- `STUDENT5`: $5 off the books once they reach $30 after bulk discounts.
- `FREESHIP`: free standard shipping.
- Standard shipping is $4.99, or free when the books come to $60 or more after discounts. Express is $12.99.
- Tax is 8% of the books after discounts. Shipping is not taxed.

## API

| Request | Purpose | Success |
| --- | --- | --- |
| `GET /api/books` | Catalog and shop rules | 200 |
| `POST /api/quote` | Price a cart, change nothing | 200 |
| `POST /api/orders` | Place an order and reduce stock | 201 |
| `GET /api/health` | Check that COBOL is answering | 200 |

```json
{
  "items": [{ "id": "B001", "quantity": 5 }],
  "promo": "READ10",
  "shipping": "STANDARD",
  "customer": "Grace Hopper"
}
```

Other replies: **422** when COBOL rejects the cart (with its reasons), **400** when the request cannot be read, **503** when COBOL does not run.

This is a class project. It takes no payments, and stock and orders are kept in local files.
