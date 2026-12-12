#!/usr/bin/env bash
# Compiles the COBOL order engine into bin/bookshop.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v cobc >/dev/null; then
  echo "GnuCOBOL (cobc) is not installed." >&2
  echo "  macOS:         brew install gnucobol" >&2
  echo "  Ubuntu/Debian: sudo apt-get install gnucobol3" >&2
  exit 1
fi

mkdir -p bin
cobc -x -Wall -debug -o bin/bookshop cobol/BOOKSHOP.cbl
echo "Built bin/bookshop with $(cobc --version | head -1)"
