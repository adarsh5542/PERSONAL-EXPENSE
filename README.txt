PERSONAL EXPENSE TRACKER WITH ANALYTICS  (frontend demo)

HOW TO RUN
1. Extract the zip (do not run it from inside the zip).
2. Double-click index.html. It opens in Chrome or Edge.
No installation, server or internet is needed.

DEMO LOGIN
Click "Open demo account", or use  demo@tracker.com / demo123

SUGGESTED PRESENTATION FLOW (about 5 minutes)
1. Register screen: show that an account can be created. Then log out and open the demo account.
2. Dashboard: cards, category doughnut, monthly bars, savings trend. Click a doughnut slice.
3. Add transaction: first enter amount -50 to show validation. Then add a Food & Dining expense of 1500.
   On fresh demo data: monthly budget shows a warning (84.3%) and Food shows exceeded.
4. Budgets: green, orange and red bars, and the daily limit.
5. Transactions: search, filter, edit, delete.
6. Monthly Report: choose November 2026. It matches Section 8.3 of the report:
   income 15,000, expense 9,500, savings 5,500, savings rate 36.7%, expense change +41.8%.
7. Narrow the browser window to show the mobile layout.

Before presenting again: Profile > Reset demo data.

IF THE EXAMINER ASKS
This demo is frontend only. The report describes Python Flask, SQLite and Pandas; in this
demo that logic is rewritten in JavaScript (js/core.js) and data is kept in the browser's
localStorage (js/store.js) with the same four entities: users, categories, transactions, budgets.
Passwords are stored as salted SHA-256 hashes (the report uses Werkzeug), and browser-only
login is not real server security. CSV export and print-to-PDF are listed in the report under
Future Scope.
The report mentions 14 Python tests; those belong to the Flask code, not to this demo.

LIBRARIES (in lib/): Chart.js and Bootstrap (both MIT licence).
