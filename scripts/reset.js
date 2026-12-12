// Puts every book back to its starting stock and clears the order ledger.
import { copyFile, rm } from "node:fs/promises";
import { paths } from "../api/cobol.js";

await copyFile(paths.seed, paths.books);
await rm(paths.orders, { force: true });
console.log("Stock restored and order ledger cleared.");
