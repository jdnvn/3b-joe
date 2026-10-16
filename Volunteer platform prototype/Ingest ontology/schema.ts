import { Database } from "bun:sqlite";

export const DB_PATH = "/storage/edgar/ontology.db";

export function openDb(readonly = false): Database {
  const db = new Database(DB_PATH, readonly ? { readonly: true } : { create: true });
  db.exec("PRAGMA journal_mode = DELETE; PRAGMA busy_timeout = 10000;");
  return db;
}

export function migrate(db: Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      cik TEXT PRIMARY KEY, name TEXT, ticker TEXT, exchange TEXT, sic TEXT, sic_desc TEXT,
      category TEXT, entity_type TEXT, state_inc TEXT, city TEXT, state TEXT, zip TEXT,
      street TEXT, phone TEXT, fy_end TEXT, former_names TEXT, lat REAL, lon REAL,
      filing_count INTEGER DEFAULT 0, enriched_at TEXT, rank INTEGER
    );
    CREATE INDEX IF NOT EXISTS companies_name ON companies(name);
    CREATE INDEX IF NOT EXISTS companies_sic ON companies(sic);
    CREATE INDEX IF NOT EXISTS companies_state ON companies(state);

    CREATE TABLE IF NOT EXISTS filings (
      acc TEXT PRIMARY KEY, cik TEXT, form TEXT, filing_date TEXT, report_date TEXT,
      doc_desc TEXT, url TEXT, size INTEGER
    );
    CREATE INDEX IF NOT EXISTS filings_cik ON filings(cik, filing_date DESC);
    CREATE INDEX IF NOT EXISTS filings_form ON filings(form, filing_date DESC);
    CREATE INDEX IF NOT EXISTS filings_date ON filings(filing_date DESC);

    CREATE TABLE IF NOT EXISTS people (
      person_cik TEXT PRIMARY KEY, name TEXT, city TEXT, state TEXT, last_seen TEXT
    );
    CREATE INDEX IF NOT EXISTS people_name ON people(name);

    CREATE TABLE IF NOT EXISTS roles (
      person_cik TEXT, cik TEXT, officer_title TEXT, is_director INTEGER, is_officer INTEGER,
      is_ten_pct INTEGER, last_seen TEXT, PRIMARY KEY (person_cik, cik)
    );
    CREATE INDEX IF NOT EXISTS roles_cik ON roles(cik);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY, acc TEXT, cik TEXT, person_cik TEXT, tx_date TEXT, code TEXT,
      security TEXT, shares REAL, price REAL, direction TEXT, derivative INTEGER
    );
    CREATE INDEX IF NOT EXISTS tx_cik ON transactions(cik, tx_date DESC);
    CREATE INDEX IF NOT EXISTS tx_person ON transactions(person_cik, tx_date DESC);

    CREATE TABLE IF NOT EXISTS facts (
      cik TEXT, metric TEXT, fy INTEGER, fp TEXT, end_date TEXT, val REAL,
      PRIMARY KEY (cik, metric, fy, fp)
    );
    CREATE INDEX IF NOT EXISTS facts_metric ON facts(metric, fy);

    CREATE TABLE IF NOT EXISTS institutions (
      inst_cik TEXT PRIMARY KEY, name TEXT, quarter TEXT, total_value REAL, positions INTEGER
    );

    CREATE TABLE IF NOT EXISTS holdings (
      inst_cik TEXT, cik TEXT, quarter TEXT, value REAL, shares REAL,
      PRIMARY KEY (inst_cik, cik, quarter)
    );
    CREATE INDEX IF NOT EXISTS holdings_cik ON holdings(cik);

    CREATE TABLE IF NOT EXISTS zips (zip TEXT PRIMARY KEY, lat REAL, lon REAL);

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, object_type TEXT, object_id TEXT, body TEXT, author TEXT, created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS notes_obj ON notes(object_type, object_id);

    CREATE TABLE IF NOT EXISTS tags (
      object_type TEXT, object_id TEXT, tag TEXT, author TEXT, created_at TEXT,
      PRIMARY KEY (object_type, object_id, tag)
    );
    CREATE INDEX IF NOT EXISTS tags_tag ON tags(tag);

    CREATE TABLE IF NOT EXISTS watchlist (
      object_type TEXT, object_id TEXT, author TEXT, created_at TEXT,
      PRIMARY KEY (object_type, object_id, author)
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY, title TEXT, status TEXT, priority TEXT, summary TEXT,
      author TEXT, created_at TEXT, updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS case_objects (
      case_id TEXT, object_type TEXT, object_id TEXT, role TEXT, added_at TEXT,
      PRIMARY KEY (case_id, object_type, object_id)
    );

    CREATE TABLE IF NOT EXISTS explorations (
      id TEXT PRIMARY KEY, name TEXT, query TEXT, author TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, actor TEXT, action TEXT,
      object_type TEXT, object_id TEXT, detail TEXT
    );
    CREATE INDEX IF NOT EXISTS audit_ts ON audit(ts DESC);

    CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT);
  `);
}

export function getState(db: Database, key: string, fallback: string): string {
  const row = db.query<{ value: string }, [string]>("SELECT value FROM state WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

export function setState(db: Database, key: string, value: string) {
  db.query("INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
