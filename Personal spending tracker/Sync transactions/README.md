Daily cron (06:00). Iterates connected Plaid items, pages `/transactions/sync` with a stored cursor, and upserts into `transactions` in `/storage/finance/finance.db`.
