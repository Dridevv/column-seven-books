      *****************************************************************
      * BOOKSHOP - order engine for Column Seven Books
      *
      * Every price, discount, tax, stock check and total in the shop
      * is decided here. The API only carries messages in and out.
      *
      * INPUT   stdin, fixed-width records (see REQUEST-FILE below)
      * OUTPUT  stdout, one pipe-delimited record per line
      * FILES   BOOKS_FILE   catalog and stock (read, rewritten)
      *         ORDERS_FILE  order ledger      (appended)
      *
      * ACTIONS CATALOG  list the books and the shop's rules
      *         QUOTE    validate and price a cart, change nothing
      *         ORDER    same as QUOTE, then reduce stock and log it
      *****************************************************************
       IDENTIFICATION DIVISION.
       PROGRAM-ID. BOOKSHOP.

       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT REQUEST-FILE ASSIGN TO KEYBOARD
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-REQUEST-STATUS.
           SELECT BOOKS-FILE ASSIGN TO WS-BOOKS-PATH
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-BOOKS-STATUS.
           SELECT OPTIONAL ORDERS-FILE ASSIGN TO WS-ORDERS-PATH
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-ORDERS-STATUS.

       DATA DIVISION.
       FILE SECTION.
      * The first request record is the header, the rest are items.
       FD  REQUEST-FILE.
       01  REQUEST-HEADER.
           05  RQ-ACTION               PIC X(8).
           05  RQ-PROMO                PIC X(10).
           05  RQ-SHIPPING             PIC X(8).
           05  RQ-CUSTOMER             PIC X(30).
       01  REQUEST-ITEM.
           05  RQ-BOOK-ID              PIC X(4).
           05  RQ-QUANTITY             PIC X(6).
           05  FILLER                  PIC X(46).

       FD  BOOKS-FILE.
       01  BOOK-RECORD.
           05  BR-ID                   PIC X(4).
           05  BR-TITLE                PIC X(40).
           05  BR-AUTHOR               PIC X(30).
           05  BR-GENRE                PIC X(12).
           05  BR-PRICE                PIC 9(4)V99.
           05  BR-STOCK                PIC 9(3).

      * Ledger: one H record per order, then one D record per title.
       FD  ORDERS-FILE.
       01  ORDER-HEADER-RECORD.
           05  OH-TYPE                 PIC X.
           05  OH-NUMBER               PIC 9(6).
           05  OH-TIMESTAMP            PIC X(14).
           05  OH-TOTAL                PIC 9(7)V99.
           05  OH-CUSTOMER             PIC X(30).
       01  ORDER-DETAIL-RECORD.
           05  OD-TYPE                 PIC X.
           05  OD-NUMBER               PIC 9(6).
           05  OD-BOOK-ID              PIC X(4).
           05  OD-QUANTITY             PIC 9(3).
           05  OD-AMOUNT               PIC 9(7)V99.
           05  FILLER                  PIC X(37).

       WORKING-STORAGE SECTION.
      * ---- Shop rules: change the business here, nowhere else ------
       78  MAX-COPIES-PER-TITLE        VALUE 20.
       78  MAX-CART-LINES              VALUE 50.
       78  MAX-BOOKS                   VALUE 200.
       78  BULK-COPIES                 VALUE 5.
       78  BULK-PERCENT                VALUE 10.
       78  PROMO-PERCENT               VALUE 10.
       78  PROMO-MINIMUM               VALUE 50.00.
       78  STUDENT-DISCOUNT            VALUE 5.00.
       78  STUDENT-MINIMUM             VALUE 30.00.
       78  STANDARD-FEE                VALUE 4.99.
       78  EXPRESS-FEE                 VALUE 12.99.
       78  FREE-SHIPPING-FROM          VALUE 60.00.
       78  TAX-PERCENT                 VALUE 8.

       01  WS-FILES.
           05  WS-BOOKS-PATH           PIC X(255).
           05  WS-ORDERS-PATH          PIC X(255).
           05  WS-REQUEST-STATUS       PIC XX.
           05  WS-BOOKS-STATUS         PIC XX.
           05  WS-ORDERS-STATUS        PIC XX.

       01  WS-HEADER.
           05  WS-ACTION               PIC X(8).
           05  WS-PROMO                PIC X(10).
               88  PROMO-NONE          VALUE SPACES.
               88  PROMO-READ10        VALUE "READ10".
               88  PROMO-FREESHIP      VALUE "FREESHIP".
               88  PROMO-STUDENT5      VALUE "STUDENT5".
           05  WS-SHIPPING             PIC X(8).
               88  SHIP-STANDARD       VALUE "STANDARD".
               88  SHIP-EXPRESS        VALUE "EXPRESS".
           05  WS-CUSTOMER             PIC X(30).

       01  WS-BOOK-TABLE.
           05  WS-BOOK-COUNT           PIC 9(3) VALUE 0.
           05  WS-BOOK OCCURS MAX-BOOKS TIMES INDEXED BY BX.
               10  WB-ID               PIC X(4).
               10  WB-TITLE            PIC X(40).
               10  WB-AUTHOR           PIC X(30).
               10  WB-GENRE            PIC X(12).
               10  WB-PRICE            PIC 9(4)V99.
               10  WB-STOCK            PIC 9(3).

       01  WS-CART.
           05  WS-LINE-COUNT           PIC 9(3) VALUE 0.
           05  WS-LINE OCCURS MAX-CART-LINES TIMES INDEXED BY LX.
               10  WL-ID               PIC X(4).
               10  WL-QTY-TEXT         PIC X(6).
               10  WL-QTY              PIC 9(6).
               10  WL-BOOK-INDEX       PIC 9(3).
               10  WL-GROSS            PIC 9(7)V99.
               10  WL-DISCOUNT         PIC 9(7)V99.
               10  WL-NET              PIC 9(7)V99.

       01  WS-TOTALS.
           05  WS-COPIES               PIC 9(5)    VALUE 0.
           05  WS-SUBTOTAL             PIC 9(7)V99 VALUE 0.
           05  WS-BULK-DISCOUNT        PIC 9(7)V99 VALUE 0.
           05  WS-PROMO-DISCOUNT       PIC 9(7)V99 VALUE 0.
           05  WS-MERCHANDISE          PIC 9(7)V99 VALUE 0.
           05  WS-SHIPPING-FEE         PIC 9(7)V99 VALUE 0.
           05  WS-TAX                  PIC 9(7)V99 VALUE 0.
           05  WS-GRAND-TOTAL          PIC 9(7)V99 VALUE 0.

       01  WS-SWITCHES.
           05  WS-EOF                  PIC X VALUE "N".
               88  END-OF-FILE         VALUE "Y".
           05  WS-FAILED               PIC X VALUE "N".
               88  SYSTEM-FAILED       VALUE "Y".
           05  WS-TOO-MANY             PIC X VALUE "N".
               88  TOO-MANY-LINES      VALUE "Y".
           05  WS-DUPLICATE            PIC X VALUE "N".
               88  IS-DUPLICATE        VALUE "Y".

      * Messages wait here so the STATUS record can be printed first.
       01  WS-MESSAGES.
           05  WS-ERROR-COUNT          PIC 9(3) VALUE 0.
           05  WS-MESSAGE-COUNT        PIC 9(3) VALUE 0.
           05  WS-MESSAGE OCCURS 110 TIMES PIC X(150).

       01  WS-WORK.
           05  WS-KIND                 PIC X(6).
           05  WS-CODE                 PIC X(16).
           05  WS-SUBJECT              PIC X(4).
           05  WS-TEXT                 PIC X(100).
           05  WS-LENGTH               PIC 9(3).
           05  WS-ORDER-NUMBER         PIC 9(6) VALUE 0.
           05  WS-TIMESTAMP            PIC X(14).
           05  WS-LABEL                PIC X(16).
           05  WS-AMOUNT               PIC 9(7)V99.
           05  WS-MONEY-1              PIC Z(6)9.99.
           05  WS-MONEY-2              PIC Z(6)9.99.
           05  WS-MONEY-3              PIC Z(6)9.99.
           05  WS-MONEY-4              PIC Z(6)9.99.
           05  WS-COUNT-1              PIC Z(5)9.
           05  WS-COUNT-2              PIC Z(5)9.

       PROCEDURE DIVISION.
       MAIN-PROCESS.
           PERFORM READ-REQUEST
           IF NOT SYSTEM-FAILED
               PERFORM LOAD-BOOKS
           END-IF
           IF NOT SYSTEM-FAILED
               EVALUATE WS-ACTION
                   WHEN "CATALOG"
                       PERFORM PRINT-CATALOG
                   WHEN "QUOTE"
                       PERFORM PROCESS-CART
                   WHEN "ORDER"
                       PERFORM PROCESS-CART
                   WHEN OTHER
                       MOVE "BAD-ACTION" TO WS-CODE
                       MOVE "Unknown action requested." TO WS-TEXT
                       PERFORM FAIL-SYSTEM
               END-EVALUATE
           END-IF
           IF SYSTEM-FAILED
               DISPLAY "STATUS|FAILED"
               PERFORM PRINT-MESSAGES
               MOVE 1 TO RETURN-CODE
           END-IF
           STOP RUN.

      *****************************************************************
      * INPUT
      *****************************************************************
       READ-REQUEST.
           OPEN INPUT REQUEST-FILE
           READ REQUEST-FILE
               AT END SET END-OF-FILE TO TRUE
           END-READ
           IF END-OF-FILE OR WS-REQUEST-STATUS(1:1) NOT = "0"
               MOVE "NO-REQUEST" TO WS-CODE
               MOVE "No request was received." TO WS-TEXT
               PERFORM FAIL-SYSTEM
           ELSE
               MOVE RQ-ACTION TO WS-ACTION
               MOVE FUNCTION UPPER-CASE(RQ-PROMO) TO WS-PROMO
               MOVE FUNCTION UPPER-CASE(RQ-SHIPPING) TO WS-SHIPPING
               MOVE RQ-CUSTOMER TO WS-CUSTOMER
               PERFORM UNTIL END-OF-FILE
                   READ REQUEST-FILE
                       AT END SET END-OF-FILE TO TRUE
                       NOT AT END PERFORM STORE-CART-LINE
                   END-READ
               END-PERFORM
           END-IF
           CLOSE REQUEST-FILE.

       STORE-CART-LINE.
           IF WS-LINE-COUNT >= MAX-CART-LINES
               SET TOO-MANY-LINES TO TRUE
           ELSE
               ADD 1 TO WS-LINE-COUNT
               SET LX TO WS-LINE-COUNT
               INITIALIZE WS-LINE(LX)
               MOVE RQ-BOOK-ID TO WL-ID(LX)
               MOVE FUNCTION TRIM(RQ-QUANTITY) TO WL-QTY-TEXT(LX)
           END-IF.

       LOAD-BOOKS.
           ACCEPT WS-BOOKS-PATH FROM ENVIRONMENT "BOOKS_FILE"
           ACCEPT WS-ORDERS-PATH FROM ENVIRONMENT "ORDERS_FILE"
           OPEN INPUT BOOKS-FILE
           IF WS-BOOKS-STATUS NOT = "00"
               MOVE "NO-CATALOG" TO WS-CODE
               MOVE "The catalog file could not be opened." TO WS-TEXT
               PERFORM FAIL-SYSTEM
           ELSE
               MOVE "N" TO WS-EOF
               PERFORM UNTIL END-OF-FILE
                       OR WS-BOOK-COUNT >= MAX-BOOKS
                   READ BOOKS-FILE
                       AT END SET END-OF-FILE TO TRUE
                       NOT AT END
                           ADD 1 TO WS-BOOK-COUNT
                           MOVE BOOK-RECORD TO WS-BOOK(WS-BOOK-COUNT)
                   END-READ
               END-PERFORM
               CLOSE BOOKS-FILE
           END-IF.

      *****************************************************************
      * CART: validate everything, and only price a valid cart
      *****************************************************************
       PROCESS-CART.
           PERFORM VALIDATE-CART
           IF WS-ERROR-COUNT = 0
               PERFORM CALCULATE-TOTALS
               IF WS-ACTION = "ORDER"
                   PERFORM COMMIT-ORDER
               END-IF
           END-IF
           IF NOT SYSTEM-FAILED
               IF WS-ERROR-COUNT > 0
                   DISPLAY "STATUS|REJECTED"
               ELSE
                   DISPLAY "STATUS|OK"
                   PERFORM PRINT-RESULT
               END-IF
               PERFORM PRINT-MESSAGES
           END-IF.

       VALIDATE-CART.
           MOVE SPACES TO WS-SUBJECT
           IF WS-LINE-COUNT = 0
               MOVE "EMPTY-CART" TO WS-CODE
               MOVE "Add at least one book to your order." TO WS-TEXT
               PERFORM ADD-ERROR
           END-IF
           IF TOO-MANY-LINES
               MOVE "TOO-MANY-LINES" TO WS-CODE
               MOVE "There are too many titles in this order."
                   TO WS-TEXT
               PERFORM ADD-ERROR
           END-IF
           IF NOT SHIP-STANDARD AND NOT SHIP-EXPRESS
               MOVE "BAD-SHIPPING" TO WS-CODE
               MOVE "Choose standard or express shipping." TO WS-TEXT
               PERFORM ADD-ERROR
           END-IF
           IF NOT PROMO-NONE AND NOT PROMO-READ10
                   AND NOT PROMO-FREESHIP AND NOT PROMO-STUDENT5
               MOVE "BAD-PROMO" TO WS-CODE
               MOVE "That promo code is not valid." TO WS-TEXT
               PERFORM ADD-ERROR
           END-IF
           IF WS-ACTION = "ORDER" AND WS-CUSTOMER = SPACES
               MOVE "NO-NAME" TO WS-CODE
               MOVE "Enter a name for the order." TO WS-TEXT
               PERFORM ADD-ERROR
           END-IF
           PERFORM VALIDATE-LINE
               VARYING LX FROM 1 BY 1 UNTIL LX > WS-LINE-COUNT.

      * Stops at the first problem on a line, so each title gets one
      * clear message instead of several overlapping ones.
       VALIDATE-LINE.
           MOVE WL-ID(LX) TO WS-SUBJECT
           PERFORM FIND-BOOK
           PERFORM CHECK-DUPLICATE
           PERFORM PARSE-QUANTITY
           EVALUATE TRUE
               WHEN WL-BOOK-INDEX(LX) = 0
                   MOVE "UNKNOWN-BOOK" TO WS-CODE
                   MOVE "We do not sell that book." TO WS-TEXT
                   PERFORM ADD-ERROR
               WHEN IS-DUPLICATE
                   MOVE "DUPLICATE-BOOK" TO WS-CODE
                   MOVE "This book is in the order twice." TO WS-TEXT
                   PERFORM ADD-ERROR
               WHEN WL-QTY(LX) = 0
                   MOVE "BAD-QUANTITY" TO WS-CODE
                   MOVE "Enter a whole number of 1 or more."
                       TO WS-TEXT
                   PERFORM ADD-ERROR
               WHEN WB-STOCK(WL-BOOK-INDEX(LX)) = 0
                   MOVE "OUT-OF-STOCK" TO WS-CODE
                   MOVE "This book is sold out." TO WS-TEXT
                   PERFORM ADD-ERROR
               WHEN WL-QTY(LX) > WB-STOCK(WL-BOOK-INDEX(LX))
                   MOVE "LOW-STOCK" TO WS-CODE
                   MOVE WB-STOCK(WL-BOOK-INDEX(LX)) TO WS-COUNT-1
                   MOVE SPACES TO WS-TEXT
                   STRING "Only " FUNCTION TRIM(WS-COUNT-1)
                       " in stock." DELIMITED BY SIZE INTO WS-TEXT
                   PERFORM ADD-ERROR
               WHEN WL-QTY(LX) > MAX-COPIES-PER-TITLE
                   MOVE "OVER-LIMIT" TO WS-CODE
                   MOVE MAX-COPIES-PER-TITLE TO WS-COUNT-1
                   MOVE SPACES TO WS-TEXT
                   STRING "The limit is " FUNCTION TRIM(WS-COUNT-1)
                       " copies per title."
                       DELIMITED BY SIZE INTO WS-TEXT
                   PERFORM ADD-ERROR
           END-EVALUATE.

       FIND-BOOK.
           MOVE 0 TO WL-BOOK-INDEX(LX)
           PERFORM VARYING BX FROM 1 BY 1 UNTIL BX > WS-BOOK-COUNT
               IF WB-ID(BX) = WL-ID(LX)
                   SET WL-BOOK-INDEX(LX) TO BX
               END-IF
           END-PERFORM.

       CHECK-DUPLICATE.
           MOVE "N" TO WS-DUPLICATE
           PERFORM VARYING WS-LENGTH FROM 1 BY 1
                   UNTIL WS-LENGTH >= LX
               IF WL-ID(WS-LENGTH) = WL-ID(LX)
                   SET IS-DUPLICATE TO TRUE
               END-IF
           END-PERFORM.

      * Quantities arrive as text. Anything that is not purely digits
      * ("-1", "2.5", "abc", blank) is left as zero and rejected.
       PARSE-QUANTITY.
           MOVE 0 TO WL-QTY(LX)
           IF WL-QTY-TEXT(LX) NOT = SPACES
               MOVE FUNCTION LENGTH(FUNCTION TRIM(WL-QTY-TEXT(LX)))
                   TO WS-LENGTH
               IF WL-QTY-TEXT(LX)(1:WS-LENGTH) IS NUMERIC
                   MOVE FUNCTION NUMVAL(WL-QTY-TEXT(LX))
                       TO WL-QTY(LX)
               END-IF
           END-IF.

      *****************************************************************
      * ARITHMETIC
      *****************************************************************
       CALCULATE-TOTALS.
           PERFORM CALCULATE-LINE
               VARYING LX FROM 1 BY 1 UNTIL LX > WS-LINE-COUNT
           COMPUTE WS-MERCHANDISE = WS-SUBTOTAL - WS-BULK-DISCOUNT
           PERFORM APPLY-PROMO
           PERFORM CALCULATE-SHIPPING
           COMPUTE WS-TAX ROUNDED =
               WS-MERCHANDISE * TAX-PERCENT / 100
           COMPUTE WS-GRAND-TOTAL =
               WS-MERCHANDISE + WS-SHIPPING-FEE + WS-TAX.

       CALCULATE-LINE.
           COMPUTE WL-GROSS(LX) =
               WL-QTY(LX) * WB-PRICE(WL-BOOK-INDEX(LX))
           IF WL-QTY(LX) >= BULK-COPIES
               COMPUTE WL-DISCOUNT(LX) ROUNDED =
                   WL-GROSS(LX) * BULK-PERCENT / 100
           END-IF
           COMPUTE WL-NET(LX) = WL-GROSS(LX) - WL-DISCOUNT(LX)
           ADD WL-QTY(LX)      TO WS-COPIES
           ADD WL-GROSS(LX)    TO WS-SUBTOTAL
           ADD WL-DISCOUNT(LX) TO WS-BULK-DISCOUNT.

       APPLY-PROMO.
           IF PROMO-READ10
               IF WS-MERCHANDISE >= PROMO-MINIMUM
                   COMPUTE WS-PROMO-DISCOUNT ROUNDED =
                       WS-MERCHANDISE * PROMO-PERCENT / 100
                   SUBTRACT WS-PROMO-DISCOUNT FROM WS-MERCHANDISE
               ELSE
                   MOVE PROMO-MINIMUM TO WS-MONEY-1
                   MOVE "NOTICE" TO WS-KIND
                   MOVE "PROMO-MINIMUM" TO WS-CODE
                   MOVE SPACES TO WS-SUBJECT WS-TEXT
                   STRING "READ10 applies once your books reach $"
                       FUNCTION TRIM(WS-MONEY-1) "."
                       DELIMITED BY SIZE INTO WS-TEXT
                   PERFORM ADD-MESSAGE
               END-IF
           END-IF
           IF PROMO-STUDENT5
               IF WS-MERCHANDISE >= STUDENT-MINIMUM
                   MOVE STUDENT-DISCOUNT TO WS-PROMO-DISCOUNT
                   SUBTRACT WS-PROMO-DISCOUNT FROM WS-MERCHANDISE
               ELSE
                   MOVE STUDENT-MINIMUM TO WS-MONEY-1
                   MOVE "NOTICE" TO WS-KIND
                   MOVE "PROMO-MINIMUM" TO WS-CODE
                   MOVE SPACES TO WS-SUBJECT WS-TEXT
                   STRING "STUDENT5 applies once your books reach $"
                       FUNCTION TRIM(WS-MONEY-1) "."
                       DELIMITED BY SIZE INTO WS-TEXT
                   PERFORM ADD-MESSAGE
               END-IF
           END-IF.

       CALCULATE-SHIPPING.
           EVALUATE TRUE
               WHEN SHIP-EXPRESS
                   MOVE EXPRESS-FEE TO WS-SHIPPING-FEE
                   IF PROMO-FREESHIP
                       MOVE "NOTICE" TO WS-KIND
                       MOVE "PROMO-STANDARD" TO WS-CODE
                       MOVE SPACES TO WS-SUBJECT
                       MOVE "FREESHIP covers standard shipping only."
                           TO WS-TEXT
                       PERFORM ADD-MESSAGE
                   END-IF
               WHEN PROMO-FREESHIP
                   MOVE 0 TO WS-SHIPPING-FEE
               WHEN WS-MERCHANDISE >= FREE-SHIPPING-FROM
                   MOVE 0 TO WS-SHIPPING-FEE
               WHEN OTHER
                   MOVE STANDARD-FEE TO WS-SHIPPING-FEE
           END-EVALUATE.

      *****************************************************************
      * ORDER: take the stock, then write the ledger
      *****************************************************************
       COMMIT-ORDER.
           PERFORM NEXT-ORDER-NUMBER
           IF NOT SYSTEM-FAILED
               PERFORM REDUCE-STOCK
           END-IF
           IF NOT SYSTEM-FAILED
               PERFORM WRITE-LEDGER
           END-IF.

       NEXT-ORDER-NUMBER.
           OPEN INPUT ORDERS-FILE
           IF WS-ORDERS-STATUS(1:1) NOT = "0"
               PERFORM FAIL-LEDGER
           ELSE
               MOVE "N" TO WS-EOF
               PERFORM UNTIL END-OF-FILE
                   READ ORDERS-FILE
                       AT END SET END-OF-FILE TO TRUE
                       NOT AT END
                           IF OH-TYPE = "H"
                               MOVE OH-NUMBER TO WS-ORDER-NUMBER
                           END-IF
                   END-READ
               END-PERFORM
               CLOSE ORDERS-FILE
               ADD 1 TO WS-ORDER-NUMBER
           END-IF.

       REDUCE-STOCK.
           PERFORM VARYING LX FROM 1 BY 1 UNTIL LX > WS-LINE-COUNT
               SUBTRACT WL-QTY(LX) FROM WB-STOCK(WL-BOOK-INDEX(LX))
           END-PERFORM
           OPEN OUTPUT BOOKS-FILE
           IF WS-BOOKS-STATUS NOT = "00"
               MOVE "STOCK-ERROR" TO WS-CODE
               MOVE "Stock could not be updated." TO WS-TEXT
               PERFORM FAIL-SYSTEM
           ELSE
               PERFORM VARYING BX FROM 1 BY 1
                       UNTIL BX > WS-BOOK-COUNT
                   MOVE WS-BOOK(BX) TO BOOK-RECORD
                   WRITE BOOK-RECORD
               END-PERFORM
               CLOSE BOOKS-FILE
           END-IF.

       WRITE-LEDGER.
           MOVE FUNCTION CURRENT-DATE(1:14) TO WS-TIMESTAMP
           OPEN EXTEND ORDERS-FILE
           IF WS-ORDERS-STATUS(1:1) NOT = "0"
               PERFORM FAIL-LEDGER
           ELSE
               MOVE SPACES TO ORDER-HEADER-RECORD
               MOVE "H" TO OH-TYPE
               MOVE WS-ORDER-NUMBER TO OH-NUMBER
               MOVE WS-TIMESTAMP TO OH-TIMESTAMP
               MOVE WS-GRAND-TOTAL TO OH-TOTAL
               MOVE WS-CUSTOMER TO OH-CUSTOMER
               WRITE ORDER-HEADER-RECORD
               PERFORM VARYING LX FROM 1 BY 1
                       UNTIL LX > WS-LINE-COUNT
                   MOVE SPACES TO ORDER-DETAIL-RECORD
                   MOVE "D" TO OD-TYPE
                   MOVE WS-ORDER-NUMBER TO OD-NUMBER
                   MOVE WL-ID(LX) TO OD-BOOK-ID
                   MOVE WL-QTY(LX) TO OD-QUANTITY
                   MOVE WL-NET(LX) TO OD-AMOUNT
                   WRITE ORDER-DETAIL-RECORD
               END-PERFORM
               CLOSE ORDERS-FILE
           END-IF.

       FAIL-LEDGER.
           MOVE "LEDGER-ERROR" TO WS-CODE
           MOVE "The order ledger could not be opened." TO WS-TEXT
           PERFORM FAIL-SYSTEM.

      *****************************************************************
      * OUTPUT
      *****************************************************************
       PRINT-CATALOG.
           DISPLAY "STATUS|OK"
           MOVE "BULK-COPIES" TO WS-LABEL
           MOVE BULK-COPIES TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "BULK-PERCENT" TO WS-LABEL
           MOVE BULK-PERCENT TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "MAX-COPIES" TO WS-LABEL
           MOVE MAX-COPIES-PER-TITLE TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "FREE-SHIPPING" TO WS-LABEL
           MOVE FREE-SHIPPING-FROM TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "STANDARD-FEE" TO WS-LABEL
           MOVE STANDARD-FEE TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "EXPRESS-FEE" TO WS-LABEL
           MOVE EXPRESS-FEE TO WS-AMOUNT
           PERFORM PRINT-RULE
           MOVE "TAX-PERCENT" TO WS-LABEL
           MOVE TAX-PERCENT TO WS-AMOUNT
           PERFORM PRINT-RULE
           PERFORM VARYING BX FROM 1 BY 1 UNTIL BX > WS-BOOK-COUNT
               MOVE WB-PRICE(BX) TO WS-MONEY-1
               MOVE WB-STOCK(BX) TO WS-COUNT-1
               DISPLAY "BOOK|" WB-ID(BX)
                   "|" FUNCTION TRIM(WB-TITLE(BX))
                   "|" FUNCTION TRIM(WB-AUTHOR(BX))
                   "|" FUNCTION TRIM(WB-GENRE(BX))
                   "|" FUNCTION TRIM(WS-MONEY-1)
                   "|" FUNCTION TRIM(WS-COUNT-1)
           END-PERFORM.

       PRINT-RULE.
           MOVE WS-AMOUNT TO WS-MONEY-1
           DISPLAY "RULE|" FUNCTION TRIM(WS-LABEL)
               "|" FUNCTION TRIM(WS-MONEY-1).

       PRINT-RESULT.
           IF WS-ACTION = "ORDER"
               DISPLAY "ORDER|" WS-ORDER-NUMBER "|" WS-TIMESTAMP
                   "|" FUNCTION TRIM(WS-CUSTOMER)
           END-IF
           PERFORM VARYING LX FROM 1 BY 1 UNTIL LX > WS-LINE-COUNT
               SET BX TO WL-BOOK-INDEX(LX)
               MOVE WL-QTY(LX)      TO WS-COUNT-1
               MOVE WB-PRICE(BX)    TO WS-MONEY-1
               MOVE WL-GROSS(LX)    TO WS-MONEY-2
               MOVE WL-DISCOUNT(LX) TO WS-MONEY-3
               MOVE WL-NET(LX)      TO WS-MONEY-4
               DISPLAY "LINE|" WL-ID(LX)
                   "|" FUNCTION TRIM(WB-TITLE(BX))
                   "|" FUNCTION TRIM(WS-COUNT-1)
                   "|" FUNCTION TRIM(WS-MONEY-1)
                   "|" FUNCTION TRIM(WS-MONEY-2)
                   "|" FUNCTION TRIM(WS-MONEY-3)
                   "|" FUNCTION TRIM(WS-MONEY-4)
           END-PERFORM
           MOVE WS-COPIES TO WS-COUNT-2
           DISPLAY "COPIES|" FUNCTION TRIM(WS-COUNT-2)
           MOVE "SUBTOTAL" TO WS-LABEL
           MOVE WS-SUBTOTAL TO WS-AMOUNT
           PERFORM PRINT-TOTAL
           MOVE "BULK-DISCOUNT" TO WS-LABEL
           MOVE WS-BULK-DISCOUNT TO WS-AMOUNT
           PERFORM PRINT-TOTAL
           MOVE "PROMO-DISCOUNT" TO WS-LABEL
           MOVE WS-PROMO-DISCOUNT TO WS-AMOUNT
           PERFORM PRINT-TOTAL
           MOVE "SHIPPING" TO WS-LABEL
           MOVE WS-SHIPPING-FEE TO WS-AMOUNT
           PERFORM PRINT-TOTAL
           MOVE "TAX" TO WS-LABEL
           MOVE WS-TAX TO WS-AMOUNT
           PERFORM PRINT-TOTAL
           MOVE "TOTAL" TO WS-LABEL
           MOVE WS-GRAND-TOTAL TO WS-AMOUNT
           PERFORM PRINT-TOTAL.

       PRINT-TOTAL.
           MOVE WS-AMOUNT TO WS-MONEY-1
           DISPLAY "TOTAL|" FUNCTION TRIM(WS-LABEL)
               "|" FUNCTION TRIM(WS-MONEY-1).

       PRINT-MESSAGES.
           PERFORM VARYING WS-LENGTH FROM 1 BY 1
                   UNTIL WS-LENGTH > WS-MESSAGE-COUNT
               DISPLAY FUNCTION TRIM(WS-MESSAGE(WS-LENGTH))
           END-PERFORM.

       ADD-ERROR.
           MOVE "ERROR" TO WS-KIND
           ADD 1 TO WS-ERROR-COUNT
           PERFORM ADD-MESSAGE.

       ADD-MESSAGE.
           ADD 1 TO WS-MESSAGE-COUNT
           MOVE SPACES TO WS-MESSAGE(WS-MESSAGE-COUNT)
           STRING FUNCTION TRIM(WS-KIND) "|"
               FUNCTION TRIM(WS-CODE) "|"
               WS-SUBJECT "|"
               FUNCTION TRIM(WS-TEXT)
               DELIMITED BY SIZE INTO WS-MESSAGE(WS-MESSAGE-COUNT).

       FAIL-SYSTEM.
           SET SYSTEM-FAILED TO TRUE
           MOVE SPACES TO WS-SUBJECT
           PERFORM ADD-ERROR.
