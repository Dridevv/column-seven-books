# Column Seven Books

Class project: browser UI → Node API → COBOL backend. The student must be able to explain every part, so prefer simple, readable code and explain changes plainly.

- **All business logic stays in `cobol/BOOKSHOP.cbl`**: prices, discounts, shipping, tax, stock, validation. Never calculate or duplicate a rule in `api/` or `public/`.
- `BOOKSHOP.cbl` is fixed-format: code in columns 8–72. It must compile on GnuCOBOL 3.1 (Codespaces) and 3.2 (Homebrew).
- The field widths in `api/cobol.js` must match `REQUEST-HEADER` and `REQUEST-ITEM`.
- No npm dependencies.
- Run `npm test` after every change. It compiles the COBOL and tests end to end.
- If a rule changes, update the tests, `README.md` and `STUDY-GUIDE.md`.
