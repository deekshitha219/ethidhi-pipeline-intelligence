ETIDHI TRACKER UPGRADE

1. Copy server/index.cjs -> your project's server/index.cjs
2. Copy src/App.jsx -> your project's src/App.jsx
3. Copy src/App.css -> your project's src/App.css
4. Copy src/main.jsx and src/index.css if your current files are broken.
5. From the project root run:
   npm install
6. Terminal 1:
   npm run server
7. Terminal 2:
   npm run dev
8. Open:
   http://localhost:5173

The backend creates server/etidhi.db and seeds 60 demo companies the first time the database is empty.
It includes:
- SQLite backend
- CRUD for companies
- 60 dummy records
- pipeline/stage analytics
- partner analytics
- monthly trend
- weighted revenue forecast
- conversion rate
- at-risk deals
- follow-up alerts
- opportunity score
- CSV export
- responsive mobile layout

IMPORTANT:
If you already have an old server/etidhi.db and want the 60 dummy records, rename/delete that old DB once, then start the backend again.
