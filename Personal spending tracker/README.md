Personal finance app that syncs bank and credit card transactions from Plaid and analyzes spending patterns.

**Flow**
- [Connect bank](<Connect bank/script.ts>) — webpage at `/connect-bank` hosting Plaid Link; stores access tokens in the `finance` volume (SQLite at `/storage/finance/finance.db`).
- [Sync transactions](<Sync transactions/script.ts>) — cron (daily 06:00) pulling transactions via Plaid `/transactions/sync` into SQLite.
- [Finance API](<Finance API/script.ts>) — JSON API at `/finance-api`: spending summary, transactions, budgets CRUD, recurring-charge detection.
- [Insights](<Insights/script.ts>) — `/insights-api`, generates AI spending insights with Claude.
- [Spending app](<Spending app/App.tsx>) — React dashboard at `/spending`.

External services: Plaid (production environment), Anthropic. All routes are space-private.
