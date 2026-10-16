import { Database } from "bun:sqlite";

const DB_PATH = "/storage/edgar/ontology.db";

const raw = await Bun.stdin.text();
const headEnd = raw.indexOf("\r\n\r\n") >= 0 ? raw.indexOf("\r\n\r\n") : raw.indexOf("\n\n");
const head = headEnd >= 0 ? raw.slice(0, headEnd) : raw;
const requestLine = head.split(/\r?\n/)[0] ?? "";
const target = requestLine.split(" ")[1] ?? "/";
const url = new URL(target, "http://local");
const p = url.searchParams;
const op = p.get("op") ?? "overview";
const int = (name: string, fallback: number, max = 5000) => Math.min(Math.max(parseInt(p.get(name) ?? "", 10) || fallback, 0), max);

function respond(status: string, body: unknown) {
  const json = JSON.stringify(body);
  process.stdout.write(
    `HTTP/1.1 ${status}\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,
  );
}

const db = new Database(DB_PATH, { readonly: true });
db.exec("PRAGMA busy_timeout = 8000;");
const q = <T>(sql: string, ...args: unknown[]): T[] => db.query(sql).all(...(args as never[])) as T[];
const one = <T>(sql: string, ...args: unknown[]): T | null => (db.query(sql).get(...(args as never[])) as T) ?? null;

const OBJECT_TYPES = [
  { id: "company", title: "Company", plural: "Companies", icon: "building", table: "companies", key: "cik", description: "SEC registrant with filing history, financial facts and geospatial HQ." },
  { id: "person", title: "Person", plural: "People", icon: "user", table: "people", key: "person_cik", description: "Insider (officer, director or 10% owner) derived from Form 3/4/5 ownership filings." },
  { id: "filing", title: "Filing", plural: "Filings", icon: "document", table: "filings", key: "acc", description: "A document submitted to EDGAR. Event object with a filing date." },
  { id: "transaction", title: "Insider transaction", plural: "Insider transactions", icon: "swap", table: "transactions", key: "id", description: "Purchase, sale or award recorded on a Form 4. Event object." },
  { id: "institution", title: "Institution", plural: "Institutions", icon: "bank", table: "institutions", key: "inst_cik", description: "13F institutional investment manager." },
  { id: "case", title: "Investigation", plural: "Investigations", icon: "folder", table: "cases", key: "id", description: "Analyst-created case linking objects of interest." },
];

const LINK_TYPES = [
  { id: "employs", from: "company", to: "person", title: "employs / is governed by", inverse: "holds role at", source: "Form 3/4/5 reporting owner relationship" },
  { id: "filed", from: "company", to: "filing", title: "filed", inverse: "filed by", source: "EDGAR submissions" },
  { id: "traded", from: "person", to: "transaction", title: "executed", inverse: "executed by", source: "Form 4 transaction table" },
  { id: "security_of", from: "transaction", to: "company", title: "in securities of", inverse: "securities traded in", source: "Form 4 issuer" },
  { id: "holds", from: "institution", to: "company", title: "holds position in", inverse: "held by", source: "Form 13F-HR information table" },
  { id: "co_board", from: "person", to: "person", title: "shares a board with", inverse: "shares a board with", source: "Derived: two insiders reporting at the same issuer" },
  { id: "peer", from: "company", to: "company", title: "SIC peer of", inverse: "SIC peer of", source: "Derived: identical SIC code" },
  { id: "in_case", from: "case", to: "company", title: "includes", inverse: "referenced by", source: "Analyst writeback" },
];

type Filters = {
  where: string;
  args: unknown[];
};

function companyFilters(): Filters {
  const clauses: string[] = ["1=1"];
  const args: unknown[] = [];
  const qs = p.get("q")?.trim();
  if (qs) {
    clauses.push("(c.name LIKE ? OR c.ticker LIKE ? OR c.cik LIKE ? OR c.city LIKE ?)");
    args.push(`%${qs}%`, `${qs}%`, `%${qs}%`, `%${qs}%`);
  }
  for (const [param, col] of [["sic", "c.sic_desc"], ["state", "c.state"], ["exchange", "c.exchange"], ["category", "c.category"], ["state_inc", "c.state_inc"]] as const) {
    const vals = p.getAll(param).filter(Boolean);
    if (vals.length) {
      clauses.push(`${col} IN (${vals.map(() => "?").join(",")})`);
      args.push(...vals);
    }
  }
  const minRev = p.get("minRevenue");
  if (minRev) {
    clauses.push("COALESCE((SELECT MAX(val) FROM facts f WHERE f.cik = c.cik AND f.metric = 'Revenues'), 0) >= ?");
    args.push(Number(minRev));
  }
  const tag = p.get("tag");
  if (tag) {
    clauses.push("EXISTS (SELECT 1 FROM tags t WHERE t.object_type = 'company' AND t.object_id = c.cik AND t.tag = ?)");
    args.push(tag);
  }
  if (p.get("watchlist") === "1") clauses.push("EXISTS (SELECT 1 FROM watchlist w WHERE w.object_type = 'company' AND w.object_id = c.cik)");
  if (p.get("enrichedOnly") === "1") clauses.push("c.enriched_at IS NOT NULL");
  const caseId = p.get("caseId");
  if (caseId) {
    clauses.push("EXISTS (SELECT 1 FROM case_objects co WHERE co.case_id = ? AND co.object_type = 'company' AND co.object_id = c.cik)");
    args.push(caseId);
  }
  return { where: clauses.join(" AND "), args };
}

const COMPANY_SELECT = `
  SELECT c.cik, c.name, c.ticker, c.exchange, c.sic, c.sic_desc, c.category, c.state, c.city, c.state_inc,
         c.lat, c.lon, c.filing_count, c.rank, c.enriched_at,
         (SELECT MAX(val) FROM facts f WHERE f.cik = c.cik AND f.metric = 'Revenues') AS revenue,
         (SELECT MAX(val) FROM facts f WHERE f.cik = c.cik AND f.metric = 'Assets') AS assets,
         (SELECT val FROM facts f WHERE f.cik = c.cik AND f.metric = 'NetIncomeLoss' ORDER BY fy DESC LIMIT 1) AS net_income,
         (SELECT COUNT(*) FROM roles r WHERE r.cik = c.cik) AS insider_count,
         (SELECT COUNT(*) FROM holdings h WHERE h.cik = c.cik) AS holder_count,
         (SELECT MAX(filing_date) FROM filings fl WHERE fl.cik = c.cik) AS last_filing,
         EXISTS (SELECT 1 FROM watchlist w WHERE w.object_type = 'company' AND w.object_id = c.cik) AS watched
  FROM companies c`;

const SORTS: Record<string, string> = {
  rank: "c.rank ASC",
  name: "c.name ASC",
  revenue: "revenue DESC NULLS LAST",
  assets: "assets DESC NULLS LAST",
  filings: "c.filing_count DESC",
  insiders: "insider_count DESC",
  recent: "last_filing DESC NULLS LAST",
};

function ontologyMeta() {
  const counts: Record<string, number> = {};
  for (const t of OBJECT_TYPES) counts[t.id] = one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t.table}`)!.n;
  const linkCounts: Record<string, number> = {
    employs: one<{ n: number }>("SELECT COUNT(*) AS n FROM roles")!.n,
    filed: one<{ n: number }>("SELECT COUNT(*) AS n FROM filings")!.n,
    traded: one<{ n: number }>("SELECT COUNT(*) AS n FROM transactions")!.n,
    security_of: one<{ n: number }>("SELECT COUNT(*) AS n FROM transactions")!.n,
    holds: one<{ n: number }>("SELECT COUNT(*) AS n FROM holdings")!.n,
    co_board: one<{ n: number }>("SELECT COUNT(*) AS n FROM (SELECT a.person_cik, b.person_cik FROM roles a JOIN roles b ON a.cik = b.cik AND a.person_cik < b.person_cik)")!.n,
    peer: one<{ n: number }>("SELECT COUNT(*) AS n FROM (SELECT a.cik FROM companies a JOIN companies b ON a.sic = b.sic AND a.cik < b.cik WHERE a.sic IS NOT NULL)")!.n,
    in_case: one<{ n: number }>("SELECT COUNT(*) AS n FROM case_objects")!.n,
  };
  return {
    objectTypes: OBJECT_TYPES.map((t) => ({ ...t, count: counts[t.id] })),
    linkTypes: LINK_TYPES.map((l) => ({ ...l, count: linkCounts[l.id] ?? 0 })),
    properties: {
      company: ["name", "ticker", "cik", "exchange", "sic", "sicDescription", "category", "hqCity", "hqState", "stateOfIncorporation", "latitude", "longitude", "revenue", "assets", "netIncome", "filingCount"],
      person: ["name", "cik", "city", "state", "roles", "lastSeen"],
      filing: ["accession", "form", "filingDate", "reportDate", "description", "url"],
      transaction: ["date", "code", "security", "shares", "price", "direction", "derivative"],
      institution: ["name", "cik", "quarter", "positions", "portfolioValue"],
    },
    pipeline: {
      phase: one<{ value: string }>("SELECT value FROM state WHERE key = 'phase'")?.value ?? "unknown",
      lastCompleted: one<{ value: string }>("SELECT value FROM state WHERE key = 'last_completed'")?.value ?? null,
      sources: [
        { name: "EDGAR company tickers", url: "https://www.sec.gov/files/company_tickers.json" },
        { name: "EDGAR submissions API", url: "https://data.sec.gov/submissions/" },
        { name: "XBRL company concept API", url: "https://data.sec.gov/api/xbrl/companyconcept/" },
        { name: "Form 3/4/5 ownership XML", url: "https://www.sec.gov/Archives/edgar/data/" },
        { name: "Form 13F-HR information tables", url: "https://www.sec.gov/Archives/edgar/data/" },
        { name: "Zippopotam.us postcode geocoding", url: "https://api.zippopotam.us/" },
      ],
    },
  };
}

function facets(where: string, args: unknown[]) {
  const facet = (col: string) =>
    q<{ value: string; count: number }>(
      `SELECT ${col} AS value, COUNT(*) AS count FROM companies c WHERE ${where} AND ${col} IS NOT NULL GROUP BY value ORDER BY count DESC LIMIT 25`,
      ...args,
    );
  return {
    sic: facet("c.sic_desc"),
    state: facet("c.state"),
    exchange: facet("c.exchange"),
    category: facet("c.category"),
  };
}

function objectView(type: string, id: string) {
  if (type === "company") {
    const company = one<Record<string, unknown>>(`${COMPANY_SELECT} WHERE c.cik = ?`, id);
    if (!company) return null;
    return {
      type,
      id,
      title: company.name,
      properties: company,
      formerNames: JSON.parse((one<{ former_names: string }>("SELECT former_names FROM companies WHERE cik = ?", id)?.former_names) || "[]"),
      financials: q("SELECT metric, fy, val FROM facts WHERE cik = ? ORDER BY fy", id),
      filings: q("SELECT acc, form, filing_date, report_date, doc_desc, url FROM filings WHERE cik = ? ORDER BY filing_date DESC LIMIT 60", id),
      filingsByForm: q("SELECT form, COUNT(*) AS count, MAX(filing_date) AS latest FROM filings WHERE cik = ? GROUP BY form ORDER BY count DESC", id),
      insiders: q(
        `SELECT r.person_cik, pe.name, r.officer_title, r.is_director, r.is_officer, r.is_ten_pct, r.last_seen,
                (SELECT COUNT(*) FROM transactions t WHERE t.person_cik = r.person_cik AND t.cik = r.cik) AS tx_count
         FROM roles r JOIN people pe ON pe.person_cik = r.person_cik WHERE r.cik = ? ORDER BY tx_count DESC`,
        id,
      ),
      transactions: q(
        `SELECT t.id, t.tx_date, t.code, t.security, t.shares, t.price, t.direction, t.derivative, pe.name AS person, t.person_cik
         FROM transactions t LEFT JOIN people pe ON pe.person_cik = t.person_cik WHERE t.cik = ? ORDER BY t.tx_date DESC LIMIT 100`,
        id,
      ),
      holders: q(
        "SELECT h.inst_cik, i.name, h.value, h.shares, h.quarter FROM holdings h JOIN institutions i ON i.inst_cik = h.inst_cik WHERE h.cik = ? ORDER BY h.value DESC",
        id,
      ),
      peers: q(
        "SELECT cik, name, ticker, sic_desc FROM companies WHERE sic = (SELECT sic FROM companies WHERE cik = ?) AND cik != ? AND sic IS NOT NULL ORDER BY rank LIMIT 12",
        id,
        id,
      ),
      notes: q("SELECT id, body, author, created_at FROM notes WHERE object_type = 'company' AND object_id = ? ORDER BY created_at DESC", id),
      tags: q("SELECT tag, author, created_at FROM tags WHERE object_type = 'company' AND object_id = ?", id),
      cases: q("SELECT c.id, c.title, c.status, co.role FROM case_objects co JOIN cases c ON c.id = co.case_id WHERE co.object_type = 'company' AND co.object_id = ?", id),
    };
  }
  if (type === "person") {
    const person = one<Record<string, unknown>>("SELECT * FROM people WHERE person_cik = ?", id);
    if (!person) return null;
    return {
      type,
      id,
      title: person.name,
      properties: person,
      roles: q(
        `SELECT r.cik, c.name, c.ticker, c.sic_desc, r.officer_title, r.is_director, r.is_officer, r.is_ten_pct, r.last_seen
         FROM roles r JOIN companies c ON c.cik = r.cik WHERE r.person_cik = ?`,
        id,
      ),
      transactions: q(
        `SELECT t.id, t.tx_date, t.code, t.security, t.shares, t.price, t.direction, t.derivative, c.name AS company, t.cik
         FROM transactions t JOIN companies c ON c.cik = t.cik WHERE t.person_cik = ? ORDER BY t.tx_date DESC LIMIT 100`,
        id,
      ),
      coInsiders: q(
        `SELECT DISTINCT p2.person_cik, p2.name, c.name AS via, c.cik
         FROM roles r1 JOIN roles r2 ON r1.cik = r2.cik AND r2.person_cik != r1.person_cik
         JOIN people p2 ON p2.person_cik = r2.person_cik JOIN companies c ON c.cik = r1.cik
         WHERE r1.person_cik = ? LIMIT 60`,
        id,
      ),
      notes: q("SELECT id, body, author, created_at FROM notes WHERE object_type = 'person' AND object_id = ? ORDER BY created_at DESC", id),
      tags: q("SELECT tag, author, created_at FROM tags WHERE object_type = 'person' AND object_id = ?", id),
      cases: q("SELECT c.id, c.title, c.status, co.role FROM case_objects co JOIN cases c ON c.id = co.case_id WHERE co.object_type = 'person' AND co.object_id = ?", id),
    };
  }
  if (type === "institution") {
    const inst = one<Record<string, unknown>>("SELECT * FROM institutions WHERE inst_cik = ?", id);
    if (!inst) return null;
    return {
      type,
      id,
      title: inst.name,
      properties: inst,
      holdings: q(
        "SELECT h.cik, c.name, c.ticker, c.sic_desc, h.value, h.shares FROM holdings h JOIN companies c ON c.cik = h.cik WHERE h.inst_cik = ? ORDER BY h.value DESC LIMIT 80",
        id,
      ),
      notes: q("SELECT id, body, author, created_at FROM notes WHERE object_type = 'institution' AND object_id = ? ORDER BY created_at DESC", id),
      tags: q("SELECT tag, author, created_at FROM tags WHERE object_type = 'institution' AND object_id = ?", id),
      cases: [],
    };
  }
  if (type === "filing") {
    const filing = one<Record<string, unknown>>(
      "SELECT f.*, c.name AS company, c.ticker FROM filings f LEFT JOIN companies c ON c.cik = f.cik WHERE f.acc = ?",
      id,
    );
    if (!filing) return null;
    return {
      type,
      id,
      title: `${filing.form} — ${filing.company ?? filing.cik}`,
      properties: filing,
      transactions: q("SELECT t.*, pe.name AS person FROM transactions t LEFT JOIN people pe ON pe.person_cik = t.person_cik WHERE t.acc = ?", id),
      notes: q("SELECT id, body, author, created_at FROM notes WHERE object_type = 'filing' AND object_id = ? ORDER BY created_at DESC", id),
      tags: q("SELECT tag, author, created_at FROM tags WHERE object_type = 'filing' AND object_id = ?", id),
      cases: q("SELECT c.id, c.title, c.status, co.role FROM case_objects co JOIN cases c ON c.id = co.case_id WHERE co.object_type = 'filing' AND co.object_id = ?", id),
    };
  }
  return null;
}

type Node = { id: string; type: string; label: string; sub?: string | null; metric?: number | null };
type Edge = { from: string; to: string; type: string; label: string; weight?: number };

function expandGraph(seeds: string[], depth: number, linkTypes: Set<string>) {
  const nodes = new Map<string, Node>();
  const edges: Edge[] = [];
  const addNode = (n: Node) => {
    if (!nodes.has(n.id)) nodes.set(n.id, n);
  };
  const key = (type: string, id: string) => `${type}:${id}`;
  const hydrate = (type: string, id: string) => {
    if (type === "company") {
      const c = one<{ name: string; ticker: string; sic_desc: string; filing_count: number }>("SELECT name, ticker, sic_desc, filing_count FROM companies WHERE cik = ?", id);
      if (c) addNode({ id: key(type, id), type, label: c.name, sub: c.ticker ?? c.sic_desc, metric: c.filing_count });
    } else if (type === "person") {
      const pe = one<{ name: string; state: string }>("SELECT name, state FROM people WHERE person_cik = ?", id);
      if (pe) addNode({ id: key(type, id), type, label: pe.name, sub: pe.state });
    } else if (type === "institution") {
      const i = one<{ name: string; positions: number }>("SELECT name, positions FROM institutions WHERE inst_cik = ?", id);
      if (i) addNode({ id: key(type, id), type, label: i.name, sub: `${i.positions} tracked positions` });
    } else if (type === "filing") {
      const f = one<{ form: string; filing_date: string }>("SELECT form, filing_date FROM filings WHERE acc = ?", id);
      if (f) addNode({ id: key(type, id), type, label: `${f.form} ${f.filing_date}`, sub: id });
    }
  };

  let frontier = seeds.map((s) => {
    const [type, ...rest] = s.split(":");
    return { type, id: rest.join(":") };
  });
  frontier.forEach((f) => hydrate(f.type, f.id));
  const visited = new Set(frontier.map((f) => key(f.type, f.id)));

  for (let d = 0; d < depth; d++) {
    const nextFrontier: Array<{ type: string; id: string }> = [];
    for (const node of frontier) {
      if (node.type === "company") {
        if (linkTypes.has("employs")) {
          for (const r of q<{ person_cik: string; name: string; officer_title: string; tx: number }>(
            `SELECT r.person_cik, pe.name, r.officer_title, (SELECT COUNT(*) FROM transactions t WHERE t.person_cik = r.person_cik AND t.cik = r.cik) AS tx
             FROM roles r JOIN people pe ON pe.person_cik = r.person_cik WHERE r.cik = ? ORDER BY tx DESC LIMIT 12`,
            node.id,
          )) {
            addNode({ id: key("person", r.person_cik), type: "person", label: r.name, sub: r.officer_title, metric: r.tx });
            edges.push({ from: key("company", node.id), to: key("person", r.person_cik), type: "employs", label: r.officer_title || "insider" });
            if (!visited.has(key("person", r.person_cik))) {
              visited.add(key("person", r.person_cik));
              nextFrontier.push({ type: "person", id: r.person_cik });
            }
          }
        }
        if (linkTypes.has("holds")) {
          for (const h of q<{ inst_cik: string; name: string; value: number }>(
            "SELECT h.inst_cik, i.name, h.value FROM holdings h JOIN institutions i ON i.inst_cik = h.inst_cik WHERE h.cik = ? ORDER BY h.value DESC LIMIT 10",
            node.id,
          )) {
            addNode({ id: key("institution", h.inst_cik), type: "institution", label: h.name, sub: "13F filer" });
            edges.push({ from: key("institution", h.inst_cik), to: key("company", node.id), type: "holds", label: "holds", weight: h.value });
            if (!visited.has(key("institution", h.inst_cik))) {
              visited.add(key("institution", h.inst_cik));
              nextFrontier.push({ type: "institution", id: h.inst_cik });
            }
          }
        }
        if (linkTypes.has("peer")) {
          for (const pr of q<{ cik: string; name: string; ticker: string }>(
            "SELECT cik, name, ticker FROM companies WHERE sic = (SELECT sic FROM companies WHERE cik = ?) AND cik != ? AND sic IS NOT NULL ORDER BY rank LIMIT 6",
            node.id,
            node.id,
          )) {
            addNode({ id: key("company", pr.cik), type: "company", label: pr.name, sub: pr.ticker });
            edges.push({ from: key("company", node.id), to: key("company", pr.cik), type: "peer", label: "SIC peer" });
            if (!visited.has(key("company", pr.cik))) {
              visited.add(key("company", pr.cik));
              nextFrontier.push({ type: "company", id: pr.cik });
            }
          }
        }
        if (linkTypes.has("filed")) {
          for (const f of q<{ acc: string; form: string; filing_date: string }>(
            "SELECT acc, form, filing_date FROM filings WHERE cik = ? AND form IN ('10-K','10-Q','8-K','DEF 14A','SC 13D','SC 13G') ORDER BY filing_date DESC LIMIT 6",
            node.id,
          )) {
            addNode({ id: key("filing", f.acc), type: "filing", label: `${f.form} ${f.filing_date}`, sub: f.acc });
            edges.push({ from: key("company", node.id), to: key("filing", f.acc), type: "filed", label: "filed" });
          }
        }
      } else if (node.type === "person") {
        for (const r of q<{ cik: string; name: string; officer_title: string; ticker: string }>(
          "SELECT r.cik, c.name, c.ticker, r.officer_title FROM roles r JOIN companies c ON c.cik = r.cik WHERE r.person_cik = ?",
          node.id,
        )) {
          addNode({ id: key("company", r.cik), type: "company", label: r.name, sub: r.ticker });
          edges.push({ from: key("company", r.cik), to: key("person", node.id), type: "employs", label: r.officer_title || "insider" });
          if (!visited.has(key("company", r.cik))) {
            visited.add(key("company", r.cik));
            nextFrontier.push({ type: "company", id: r.cik });
          }
        }
      } else if (node.type === "institution") {
        for (const h of q<{ cik: string; name: string; ticker: string; value: number }>(
          "SELECT h.cik, c.name, c.ticker, h.value FROM holdings h JOIN companies c ON c.cik = h.cik WHERE h.inst_cik = ? ORDER BY h.value DESC LIMIT 15",
          node.id,
        )) {
          addNode({ id: key("company", h.cik), type: "company", label: h.name, sub: h.ticker });
          edges.push({ from: key("institution", node.id), to: key("company", h.cik), type: "holds", label: "holds", weight: h.value });
          if (!visited.has(key("company", h.cik))) {
            visited.add(key("company", h.cik));
            nextFrontier.push({ type: "company", id: h.cik });
          }
        }
      }
    }
    frontier = nextFrontier;
    if (!frontier.length) break;
  }

  const seen = new Set<string>();
  const uniqueEdges = edges.filter((e) => {
    const k = `${e.from}|${e.to}|${e.type}`;
    if (seen.has(k) || !nodes.has(e.from) || !nodes.has(e.to)) return false;
    seen.add(k);
    return true;
  });
  return { nodes: [...nodes.values()], edges: uniqueEdges };
}

function shortestPath(from: string, to: string) {
  const adjacency = (nodeKey: string): Array<{ next: string; type: string; label: string }> => {
    const [type, id] = [nodeKey.slice(0, nodeKey.indexOf(":")), nodeKey.slice(nodeKey.indexOf(":") + 1)];
    const out: Array<{ next: string; type: string; label: string }> = [];
    if (type === "company") {
      for (const r of q<{ person_cik: string; officer_title: string }>("SELECT person_cik, officer_title FROM roles WHERE cik = ?", id))
        out.push({ next: `person:${r.person_cik}`, type: "employs", label: r.officer_title || "insider" });
      for (const h of q<{ inst_cik: string }>("SELECT inst_cik FROM holdings WHERE cik = ?", id)) out.push({ next: `institution:${h.inst_cik}`, type: "holds", label: "holds" });
    } else if (type === "person") {
      for (const r of q<{ cik: string; officer_title: string }>("SELECT cik, officer_title FROM roles WHERE person_cik = ?", id))
        out.push({ next: `company:${r.cik}`, type: "employs", label: r.officer_title || "insider" });
    } else if (type === "institution") {
      for (const h of q<{ cik: string }>("SELECT cik FROM holdings WHERE inst_cik = ? ORDER BY value DESC LIMIT 200", id)) out.push({ next: `company:${h.cik}`, type: "holds", label: "holds" });
    }
    return out;
  };
  const prev = new Map<string, { from: string; type: string; label: string }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    if (prev.size > 20000) break;
    for (const edge of adjacency(cur)) {
      if (seen.has(edge.next)) continue;
      seen.add(edge.next);
      prev.set(edge.next, { from: cur, type: edge.type, label: edge.label });
      queue.push(edge.next);
    }
  }
  if (from !== to && !prev.has(to)) return { found: false, path: [], edges: [] as Edge[] };
  const path: string[] = [to];
  const edges: Edge[] = [];
  let cursor = to;
  while (cursor !== from) {
    const step = prev.get(cursor)!;
    edges.push({ from: step.from, to: cursor, type: step.type, label: step.label });
    cursor = step.from;
    path.unshift(cursor);
  }
  const nodes = path.map((nodeKey) => {
    const type = nodeKey.slice(0, nodeKey.indexOf(":"));
    const id = nodeKey.slice(nodeKey.indexOf(":") + 1);
    const label =
      type === "company"
        ? one<{ name: string }>("SELECT name FROM companies WHERE cik = ?", id)?.name
        : type === "person"
          ? one<{ name: string }>("SELECT name FROM people WHERE person_cik = ?", id)?.name
          : one<{ name: string }>("SELECT name FROM institutions WHERE inst_cik = ?", id)?.name;
    return { id: nodeKey, type, label: label ?? id };
  });
  return { found: true, path: nodes, edges };
}

try {
  if (op === "ontology") {
    respond("200 OK", ontologyMeta());
  } else if (op === "overview") {
    const f = companyFilters();
    respond("200 OK", {
      ontology: ontologyMeta(),
      metrics: {
        enrichedCompanies: one<{ n: number }>("SELECT COUNT(*) AS n FROM companies WHERE enriched_at IS NOT NULL")!.n,
        geocoded: one<{ n: number }>("SELECT COUNT(*) AS n FROM companies WHERE lat IS NOT NULL")!.n,
        watchlist: one<{ n: number }>("SELECT COUNT(*) AS n FROM watchlist")!.n,
        openCases: one<{ n: number }>("SELECT COUNT(*) AS n FROM cases WHERE status != 'closed'")!.n,
        notes: one<{ n: number }>("SELECT COUNT(*) AS n FROM notes")!.n,
        latestFiling: one<{ d: string }>("SELECT MAX(filing_date) AS d FROM filings")?.d ?? null,
      },
      recentFilings: q(
        "SELECT f.acc, f.form, f.filing_date, f.doc_desc, f.cik, c.name, c.ticker FROM filings f JOIN companies c ON c.cik = f.cik ORDER BY f.filing_date DESC LIMIT 15",
      ),
      recentTransactions: q(
        `SELECT t.id, t.tx_date, t.code, t.shares, t.price, t.direction, pe.name AS person, c.name AS company, t.cik, t.person_cik
         FROM transactions t JOIN people pe ON pe.person_cik = t.person_cik JOIN companies c ON c.cik = t.cik
         WHERE t.shares IS NOT NULL ORDER BY t.tx_date DESC LIMIT 15`,
      ),
      topSectors: q(`SELECT sic_desc AS value, COUNT(*) AS count FROM companies c WHERE ${f.where} AND sic_desc IS NOT NULL GROUP BY value ORDER BY count DESC LIMIT 8`, ...f.args),
      cases: q("SELECT id, title, status, priority, updated_at, (SELECT COUNT(*) FROM case_objects co WHERE co.case_id = cases.id) AS objects FROM cases ORDER BY updated_at DESC LIMIT 8"),
      audit: q("SELECT id, ts, actor, action, object_type, object_id, detail FROM audit ORDER BY id DESC LIMIT 10"),
    });
  } else if (op === "search") {
    const type = p.get("type") ?? "company";
    const limit = int("limit", 50, 500);
    const offset = int("offset", 0, 100000);
    if (type === "company") {
      const f = companyFilters();
      const sort = SORTS[p.get("sort") ?? "rank"] ?? SORTS.rank;
      const rows = q(`${COMPANY_SELECT} WHERE ${f.where} ORDER BY ${sort} LIMIT ? OFFSET ?`, ...f.args, limit, offset);
      const total = one<{ n: number }>(`SELECT COUNT(*) AS n FROM companies c WHERE ${f.where}`, ...f.args)!.n;
      const agg = one<{ revenue: number; assets: number; filings: number }>(
        `SELECT SUM((SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues')) AS revenue,
                SUM((SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Assets')) AS assets,
                SUM(c.filing_count) AS filings FROM companies c WHERE ${f.where}`,
        ...f.args,
      );
      respond("200 OK", { type, total, rows, aggregates: agg, facets: facets(f.where, f.args) });
    } else if (type === "person") {
      const qs = `%${p.get("q")?.trim() ?? ""}%`;
      const rows = q(
        `SELECT pe.person_cik, pe.name, pe.city, pe.state, pe.last_seen,
                (SELECT COUNT(*) FROM roles r WHERE r.person_cik = pe.person_cik) AS role_count,
                (SELECT GROUP_CONCAT(DISTINCT c.name) FROM roles r JOIN companies c ON c.cik = r.cik WHERE r.person_cik = pe.person_cik) AS companies,
                (SELECT GROUP_CONCAT(DISTINCT r.officer_title) FROM roles r WHERE r.person_cik = pe.person_cik AND r.officer_title IS NOT NULL) AS titles,
                (SELECT COUNT(*) FROM transactions t WHERE t.person_cik = pe.person_cik) AS tx_count
         FROM people pe WHERE pe.name LIKE ? ORDER BY role_count DESC, tx_count DESC LIMIT ? OFFSET ?`,
        qs,
        limit,
        offset,
      );
      respond("200 OK", { type, total: one<{ n: number }>("SELECT COUNT(*) AS n FROM people WHERE name LIKE ?", qs)!.n, rows, facets: {} });
    } else if (type === "filing") {
      const clauses = ["1=1"];
      const args: unknown[] = [];
      const qs = p.get("q")?.trim();
      if (qs) {
        clauses.push("(c.name LIKE ? OR f.doc_desc LIKE ? OR f.acc LIKE ?)");
        args.push(`%${qs}%`, `%${qs}%`, `%${qs}%`);
      }
      const forms = p.getAll("form").filter(Boolean);
      if (forms.length) {
        clauses.push(`f.form IN (${forms.map(() => "?").join(",")})`);
        args.push(...forms);
      }
      if (p.get("from")) {
        clauses.push("f.filing_date >= ?");
        args.push(p.get("from"));
      }
      if (p.get("to")) {
        clauses.push("f.filing_date <= ?");
        args.push(p.get("to"));
      }
      if (p.get("cik")) {
        clauses.push("f.cik = ?");
        args.push(p.get("cik"));
      }
      const where = clauses.join(" AND ");
      respond("200 OK", {
        type,
        total: one<{ n: number }>(`SELECT COUNT(*) AS n FROM filings f JOIN companies c ON c.cik = f.cik WHERE ${where}`, ...args)!.n,
        rows: q(
          `SELECT f.acc, f.form, f.filing_date, f.report_date, f.doc_desc, f.url, f.cik, c.name, c.ticker
           FROM filings f JOIN companies c ON c.cik = f.cik WHERE ${where} ORDER BY f.filing_date DESC LIMIT ? OFFSET ?`,
          ...args,
          limit,
          offset,
        ),
        facets: {
          form: q<{ value: string; count: number }>(
            `SELECT f.form AS value, COUNT(*) AS count FROM filings f JOIN companies c ON c.cik = f.cik WHERE ${where} GROUP BY value ORDER BY count DESC LIMIT 25`,
            ...args,
          ),
        },
      });
    } else if (type === "institution") {
      respond("200 OK", {
        type,
        total: one<{ n: number }>("SELECT COUNT(*) AS n FROM institutions")!.n,
        rows: q(
          `SELECT i.*, (SELECT SUM(value) FROM holdings h WHERE h.inst_cik = i.inst_cik) AS matched_value,
                  (SELECT COUNT(*) FROM holdings h WHERE h.inst_cik = i.inst_cik) AS matched_positions
           FROM institutions i ORDER BY matched_value DESC NULLS LAST`,
        ),
        facets: {},
      });
    } else if (type === "transaction") {
      const clauses = ["t.shares IS NOT NULL"];
      const args: unknown[] = [];
      if (p.get("code")) {
        clauses.push("t.code = ?");
        args.push(p.get("code"));
      }
      if (p.get("from")) {
        clauses.push("t.tx_date >= ?");
        args.push(p.get("from"));
      }
      const where = clauses.join(" AND ");
      respond("200 OK", {
        type,
        total: one<{ n: number }>(`SELECT COUNT(*) AS n FROM transactions t WHERE ${where}`, ...args)!.n,
        rows: q(
          `SELECT t.id, t.tx_date, t.code, t.security, t.shares, t.price, t.direction, t.derivative, t.cik, t.person_cik,
                  c.name AS company, pe.name AS person
           FROM transactions t JOIN companies c ON c.cik = t.cik LEFT JOIN people pe ON pe.person_cik = t.person_cik
           WHERE ${where} ORDER BY t.tx_date DESC LIMIT ? OFFSET ?`,
          ...args,
          limit,
          offset,
        ),
        facets: { code: q(`SELECT t.code AS value, COUNT(*) AS count FROM transactions t WHERE ${where} GROUP BY value ORDER BY count DESC`, ...args) },
      });
    } else {
      respond("400 Bad Request", { error: `unknown object type ${type}` });
    }
  } else if (op === "object") {
    const view = objectView(p.get("type") ?? "company", p.get("id") ?? "");
    if (!view) respond("404 Not Found", { error: "object not found" });
    else respond("200 OK", view);
  } else if (op === "graph") {
    const seeds = p.getAll("seed").filter(Boolean);
    const linkTypes = new Set(p.getAll("link").filter(Boolean));
    if (!linkTypes.size) ["employs", "holds", "peer"].forEach((l) => linkTypes.add(l));
    if (!seeds.length) respond("400 Bad Request", { error: "at least one seed required" });
    else respond("200 OK", expandGraph(seeds, int("depth", 1, 3), linkTypes));
  } else if (op === "path") {
    respond("200 OK", shortestPath(p.get("from") ?? "", p.get("to") ?? ""));
  } else if (op === "map") {
    const f = companyFilters();
    respond("200 OK", {
      points: q(
        `SELECT c.cik, c.name, c.ticker, c.city, c.state, c.sic_desc, c.lat, c.lon, c.filing_count,
                (SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues') AS revenue
         FROM companies c WHERE ${f.where} AND c.lat IS NOT NULL LIMIT 1000`,
        ...f.args,
      ),
      byState: q(`SELECT c.state AS value, COUNT(*) AS count FROM companies c WHERE ${f.where} AND c.state IS NOT NULL GROUP BY value ORDER BY count DESC`, ...f.args),
    });
  } else if (op === "timeline") {
    const from = p.get("from") ?? "2015-01-01";
    const to = p.get("to") ?? "2100-01-01";
    respond("200 OK", {
      filingsByMonth: q(
        `SELECT substr(filing_date, 1, 7) AS month, form, COUNT(*) AS count FROM filings
         WHERE filing_date BETWEEN ? AND ?
           AND form IN ('4','8-K','10-K','10-Q','DEF 14A','SC 13G','SC 13D','144','13F-HR','6-K','3','424B2')
         GROUP BY month, form ORDER BY month`,
        from,
        to,
      ),
      events: q(
        `SELECT f.acc AS id, 'filing' AS kind, f.filing_date AS date, f.form AS label, c.name AS company, f.cik, f.url
         FROM filings f JOIN companies c ON c.cik = f.cik WHERE f.filing_date BETWEEN ? AND ?
           AND f.form IN ('10-K','10-Q','8-K','DEF 14A','SC 13D','SC 13G','S-1')
         ORDER BY f.filing_date DESC LIMIT 150`,
        from,
        to,
      ),
      insiderFlow: q(
        `SELECT substr(tx_date, 1, 7) AS month,
                SUM(CASE WHEN direction = 'A' THEN shares * COALESCE(price, 0) ELSE 0 END) AS acquired_value,
                SUM(CASE WHEN direction = 'D' THEN shares * COALESCE(price, 0) ELSE 0 END) AS disposed_value,
                COUNT(*) AS transactions
         FROM transactions WHERE tx_date BETWEEN ? AND ? GROUP BY month ORDER BY month`,
        from,
        to,
      ),
    });
  } else if (op === "dashboard") {
    const f = companyFilters();
    respond("200 OK", {
      filters: Object.fromEntries([...p.entries()].filter(([k]) => k !== "op")),
      totals: {
        ...one<Record<string, number>>(
          `SELECT COUNT(*) AS companies,
                  SUM((SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues')) AS revenue,
                  SUM((SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Assets')) AS assets,
                  SUM(c.filing_count) AS filings
           FROM companies c WHERE ${f.where}`,
          ...f.args,
        )!,
        ...one<Record<string, number>>(
          `SELECT COUNT(*) AS transactions,
                  SUM(CASE WHEN t.direction = 'A' THEN t.shares * COALESCE(t.price, 0) ELSE -t.shares * COALESCE(t.price, 0) END) AS netInsiderFlow
           FROM transactions t JOIN companies c ON c.cik = t.cik WHERE ${f.where}`,
          ...f.args,
        )!,
      },
      bySector: q(
        `SELECT c.sic_desc AS label, COUNT(*) AS count FROM companies c
         WHERE ${f.where} AND c.sic_desc IS NOT NULL GROUP BY label ORDER BY count DESC LIMIT 12`,
        ...f.args,
      ),
      revenueBySector: q(
        `SELECT c.sic_desc AS label, SUM((SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues')) AS value
         FROM companies c WHERE ${f.where} AND c.sic_desc IS NOT NULL GROUP BY label
         HAVING value > 0 ORDER BY value DESC LIMIT 12`,
        ...f.args,
      ),
      byState: q(
        `SELECT c.state AS label, COUNT(*) AS count FROM companies c
         WHERE ${f.where} AND c.state IS NOT NULL GROUP BY label ORDER BY count DESC LIMIT 12`,
        ...f.args,
      ),
      topCompanies: q(
        `SELECT c.cik, c.name, c.ticker,
                (SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues') AS revenue
         FROM companies c WHERE ${f.where} ORDER BY revenue DESC NULLS LAST LIMIT 12`,
        ...f.args,
      ),
      rdIntensity: q(
        `SELECT c.cik, c.name, c.ticker,
                (SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'Revenues') AS revenue,
                (SELECT MAX(val) FROM facts fa WHERE fa.cik = c.cik AND fa.metric = 'ResearchAndDevelopment') AS rd
         FROM companies c WHERE ${f.where} AND revenue > 0 AND rd > 0 ORDER BY rd DESC LIMIT 80`,
        ...f.args,
      ),
      insiderFlow: q(
        `SELECT t.code AS label, COUNT(*) AS count, SUM(t.shares * COALESCE(t.price, 0)) AS value
         FROM transactions t JOIN companies c ON c.cik = t.cik WHERE ${f.where}
         GROUP BY label HAVING value > 0 ORDER BY value DESC LIMIT 10`,
        ...f.args,
      ),
      filingMix: q(
        `SELECT fl.form AS label, COUNT(*) AS count FROM filings fl JOIN companies c ON c.cik = fl.cik
         WHERE ${f.where} GROUP BY label ORDER BY count DESC LIMIT 12`,
        ...f.args,
      ),
      ownership: q(
        `SELECT i.name AS institution, COUNT(*) AS positions, SUM(h.value) AS value
         FROM holdings h JOIN institutions i ON i.inst_cik = h.inst_cik JOIN companies c ON c.cik = h.cik
         WHERE ${f.where} GROUP BY institution ORDER BY value DESC LIMIT 12`,
        ...f.args,
      ),
    });
  } else if (op === "cases") {
    respond("200 OK", {
      cases: q(
        `SELECT c.*, (SELECT COUNT(*) FROM case_objects co WHERE co.case_id = c.id) AS object_count,
                (SELECT COUNT(*) FROM notes n WHERE n.object_type = 'case' AND n.object_id = c.id) AS note_count
         FROM cases c ORDER BY c.updated_at DESC`,
      ),
    });
  } else if (op === "case") {
    const id = p.get("id") ?? "";
    const record = one("SELECT * FROM cases WHERE id = ?", id);
    if (!record) respond("404 Not Found", { error: "case not found" });
    else
      respond("200 OK", {
        case: record,
        objects: q(
          `SELECT co.object_type, co.object_id, co.role, co.added_at,
                  COALESCE(cp.name, pe.name, i.name, fl.form) AS label,
                  COALESCE(cp.ticker, pe.state, fl.filing_date) AS sub
           FROM case_objects co
           LEFT JOIN companies cp ON co.object_type = 'company' AND cp.cik = co.object_id
           LEFT JOIN people pe ON co.object_type = 'person' AND pe.person_cik = co.object_id
           LEFT JOIN institutions i ON co.object_type = 'institution' AND i.inst_cik = co.object_id
           LEFT JOIN filings fl ON co.object_type = 'filing' AND fl.acc = co.object_id
           WHERE co.case_id = ? ORDER BY co.added_at`,
          id,
        ),
        notes: q("SELECT id, body, author, created_at FROM notes WHERE object_type = 'case' AND object_id = ? ORDER BY created_at DESC", id),
        audit: q("SELECT id, ts, actor, action, object_type, object_id, detail FROM audit WHERE detail LIKE ? ORDER BY id DESC LIMIT 50", `%${id}%`),
      });
  } else if (op === "audit") {
    respond("200 OK", { entries: q("SELECT id, ts, actor, action, object_type, object_id, detail FROM audit ORDER BY id DESC LIMIT ?", int("limit", 200, 1000)) });
  } else if (op === "explorations") {
    respond("200 OK", { explorations: q("SELECT id, name, query, author, created_at FROM explorations ORDER BY created_at DESC LIMIT 100") });
  } else if (op === "watchlist") {
    respond("200 OK", {
      items: q(
        `SELECT w.object_type, w.object_id, w.author, w.created_at, COALESCE(c.name, pe.name, i.name) AS label, c.ticker
         FROM watchlist w
         LEFT JOIN companies c ON w.object_type = 'company' AND c.cik = w.object_id
         LEFT JOIN people pe ON w.object_type = 'person' AND pe.person_cik = w.object_id
         LEFT JOIN institutions i ON w.object_type = 'institution' AND i.inst_cik = w.object_id
         ORDER BY w.created_at DESC`,
      ),
      tags: q("SELECT tag, COUNT(*) AS count FROM tags GROUP BY tag ORDER BY count DESC"),
    });
  } else if (op === "fulltext") {
    const query = p.get("q")?.trim();
    if (!query) respond("400 Bad Request", { error: "q required" });
    else {
      const params = new URLSearchParams({ q: query });
      p.getAll("form").filter(Boolean).forEach((f) => params.append("forms", f));
      if (p.get("from")) params.set("dateRange", "custom"), params.set("startdt", p.get("from")!), params.set("enddt", p.get("to") ?? new Date().toISOString().slice(0, 10));
      const res = await fetch(`https://efts.sec.gov/LATEST/search-index?${params}`, {
        headers: { "User-Agent": "3B Foundry Clone research (contact: analyst@example.com)" },
      });
      if (!res.ok) respond("502 Bad Gateway", { error: `EDGAR full-text search returned ${res.status}` });
      else {
        const data = (await res.json()) as any;
        respond("200 OK", {
          total: data.hits?.total?.value ?? 0,
          hits: (data.hits?.hits ?? []).map((h: any) => {
            const [acc, doc] = String(h._id).split(":");
            const cik = (h._source.ciks ?? [])[0];
            return {
              acc,
              url: cik ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, "")}/${doc}` : null,
              form: h._source.root_form ?? h._source.file_type,
              filed: h._source.file_date,
              display: (h._source.display_names ?? [])[0] ?? "",
              cik: cik ?? null,
              inOntology: cik ? Boolean(one("SELECT 1 FROM companies WHERE cik = ?", cik)) : false,
            };
          }),
        });
      }
    }
  } else {
    respond("404 Not Found", { error: `unknown op ${op}` });
  }
} catch (err) {
  console.error(err);
  respond("500 Internal Server Error", { error: String(err) });
  db.close();
  process.exit(1);
}
db.close();
