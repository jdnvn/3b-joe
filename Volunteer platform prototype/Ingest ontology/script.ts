import { openDb, migrate, getState, setState } from "./schema";

const UA = { "User-Agent": "3B Foundry Clone research (contact: analyst@example.com)", "Accept-Encoding": "gzip, deflate" };
const COMPANY_UNIVERSE = 600;
const ENRICH_TARGET = 150;
const COMPANIES_PER_RUN = 25;
const INSTITUTIONS_PER_RUN = 3;
const MAX_ITERATIONS = 30;

const METRICS: Array<[string, string, string]> = [
  ["Revenues", "us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax"],
  ["Revenues", "us-gaap", "Revenues"],
  ["NetIncomeLoss", "us-gaap", "NetIncomeLoss"],
  ["Assets", "us-gaap", "Assets"],
  ["Liabilities", "us-gaap", "Liabilities"],
  ["StockholdersEquity", "us-gaap", "StockholdersEquity"],
  ["ResearchAndDevelopment", "us-gaap", "ResearchAndDevelopmentExpense"],
];

// Fallback names only; the authoritative name comes from each filer's EDGAR submissions record.
const INSTITUTIONS: Array<[string, string]> = [
  ["0001067983", "Berkshire Hathaway Inc"],
  ["0001350694", "Bridgewater Associates LP"],
  ["0001649339", "Scion Asset Management LLC"],
  ["0001167483", "Tiger Global Management LLC"],
  ["0001061768", "Baupost Group LLC"],
  ["0001336528", "Pershing Square Capital Management"],
  ["0001423053", "Citadel Advisors LLC"],
  ["0001037389", "Renaissance Technologies LLC"],
  ["0001418814", "Coatue Management LLC"],
  ["0001656456", "Appaloosa LP"],
  ["0000807985", "Soros Fund Management LLC"],
  ["0001112520", "Duquesne Family Office LLC"],
];

let requestBudgetStart = Date.now();
let requestCount = 0;

async function throttled(url: string, kind: "json" | "text"): Promise<any> {
  // SEC allows 10 requests/second; stay comfortably under it.
  requestCount++;
  const targetElapsed = requestCount * 140;
  const wait = targetElapsed - (Date.now() - requestBudgetStart);
  if (wait > 0) await Bun.sleep(wait);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return kind === "json" ? await res.json() : await res.text();
    } catch (err) {
      if (attempt === 2) throw err;
      await Bun.sleep(600 * (attempt + 1));
    }
  }
}

const pad = (cik: string | number) => String(cik).replace(/\D/g, "").padStart(10, "0");
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : "";
};
const blocks = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map((m) => m[1]);
const num = (v: string) => {
  const n = Number(v.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const normName = (s: string) =>
  s
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\b(INC|CORP|CORPORATION|COMPANY|CO|LTD|PLC|LLC|LP|HOLDINGS|HOLDING|GROUP|THE|CLASS|COM|NEW|SA|NV|AG)\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

const db = openDb();
migrate(db);
db.query("UPDATE companies SET lat = NULL, lon = NULL WHERE state IS NOT NULL AND LENGTH(state) > 2").run();

// A manual run may pass {"phase":"seed"|"enrich"|"institutions"} to jump straight to a stage.
let requestedPhase = "";
try {
  const stdin = await Bun.stdin.text();
  const parsed = stdin.trim() ? JSON.parse(stdin) : {};
  if (["seed", "enrich", "institutions"].includes(parsed.phase)) requestedPhase = parsed.phase;
} catch {
  requestedPhase = "";
}
if (requestedPhase) setState(db, "phase", requestedPhase);

const phase = getState(db, "phase", "seed");
const iteration = Number(getState(db, "iteration", "0")) + 1;
setState(db, "iteration", String(iteration));

async function seed() {
  const list = (await throttled("https://www.sec.gov/files/company_tickers.json", "json")) as Record<string, { cik_str: number; ticker: string; title: string }>;
  const rows = Object.values(list).slice(0, COMPANY_UNIVERSE);
  const upsert = db.query(`
    INSERT INTO companies (cik, name, ticker, rank) VALUES (?, ?, ?, ?)
    ON CONFLICT(cik) DO UPDATE SET name = excluded.name, ticker = excluded.ticker, rank = MIN(companies.rank, excluded.rank)
  `);
  db.transaction(() => rows.forEach((r, i) => upsert.run(pad(r.cik_str), r.title, r.ticker, i + 1)))();
  console.error(`seeded ${rows.length} companies`);
  setState(db, "phase", "enrich");
}

async function geocode(zip: string): Promise<[number, number] | null> {
  const clean = (zip || "").slice(0, 5);
  if (!/^\d{5}$/.test(clean)) return null;
  const cached = db.query<{ lat: number; lon: number }, [string]>("SELECT lat, lon FROM zips WHERE zip = ?").get(clean);
  if (cached) return [cached.lat, cached.lon];
  const data = await throttled(`https://api.zippopotam.us/us/${clean}`, "json");
  const place = data?.places?.[0];
  if (!place) return null;
  const lat = Number(place.latitude);
  const lon = Number(place.longitude);
  db.query("INSERT OR REPLACE INTO zips (zip, lat, lon) VALUES (?, ?, ?)").run(clean, lat, lon);
  return [lat, lon];
}

async function enrichCompany(cik: string) {
  const sub = await throttled(`https://data.sec.gov/submissions/CIK${cik}.json`, "json");
  if (!sub) {
    db.query("UPDATE companies SET enriched_at = ? WHERE cik = ?").run(new Date().toISOString(), cik);
    return;
  }
  const addr = sub.addresses?.business ?? sub.addresses?.mailing ?? {};
  // Only US postcodes are geocodable here; a foreign postcode would otherwise collide with a US ZIP.
  const isUs = /^[A-Z]{2}$/.test(addr.stateOrCountry ?? "") && addr.stateOrCountry === addr.stateOrCountryDescription && !addr.isForeignLocation;
  const coords = isUs ? await geocode(addr.zipCode ?? "") : null;
  const recent = sub.filings?.recent ?? { form: [] };
  const filings = db.query(`
    INSERT INTO filings (acc, cik, form, filing_date, report_date, doc_desc, url, size)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(acc) DO NOTHING
  `);
  const form4: Array<{ acc: string; doc: string }> = [];
  db.transaction(() => {
    for (let i = 0; i < (recent.form?.length ?? 0) && i < 400; i++) {
      const acc = recent.accessionNumber[i];
      const nodash = acc.replace(/-/g, "");
      filings.run(
        acc,
        cik,
        recent.form[i],
        recent.filingDate[i],
        recent.reportDate[i] || null,
        recent.primaryDocDescription[i] || recent.form[i],
        `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${nodash}/${recent.primaryDocument[i]}`,
        recent.size[i] ?? 0,
      );
      if (recent.form[i] === "4" && form4.length < 10) form4.push({ acc, doc: recent.primaryDocument[i] });
    }
  })();

  db.query(`
    UPDATE companies SET name = ?, ticker = ?, exchange = ?, sic = ?, sic_desc = ?, category = ?, entity_type = ?,
      state_inc = ?, city = ?, state = ?, zip = ?, street = ?, phone = ?, fy_end = ?, former_names = ?,
      lat = ?, lon = ?, filing_count = (SELECT COUNT(*) FROM filings WHERE filings.cik = companies.cik), enriched_at = ?
    WHERE cik = ?
  `).run(
    sub.name,
    (sub.tickers ?? [])[0] ?? null,
    (sub.exchanges ?? [])[0] ?? null,
    sub.sic || null,
    sub.sicDescription || null,
    sub.category || null,
    sub.entityType || null,
    sub.stateOfIncorporationDescription || null,
    addr.city || null,
    addr.stateOrCountryDescription || null,
    addr.zipCode || null,
    addr.street1 || null,
    sub.phone || null,
    sub.fiscalYearEnd || null,
    JSON.stringify((sub.formerNames ?? []).map((f: any) => f.name)),
    coords?.[0] ?? null,
    coords?.[1] ?? null,
    new Date().toISOString(),
    cik,
  );

  await ingestFacts(cik);
  for (const f of form4) await ingestForm4(cik, f.acc, f.doc);
}

async function ingestFacts(cik: string) {
  const insert = db.query(`
    INSERT INTO facts (cik, metric, fy, fp, end_date, val) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(cik, metric, fy, fp) DO UPDATE SET val = excluded.val, end_date = excluded.end_date
  `);
  const seen = new Set<string>();
  for (const [metric, taxonomy, concept] of METRICS) {
    if (seen.has(metric)) continue;
    const data = await throttled(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${taxonomy}/${concept}.json`, "json");
    const units: any[] = data?.units?.USD ?? [];
    if (!units.length) continue;
    seen.add(metric);
    const annual = units.filter((u) => u.form?.startsWith("10-K") && u.fp === "FY" && u.fy);
    db.transaction(() => {
      for (const u of annual.slice(-12)) insert.run(cik, metric, u.fy, u.fp, u.end, u.val);
    })();
  }
}

async function ingestForm4(cik: string, acc: string, primaryDoc: string) {
  const nodash = acc.replace(/-/g, "");
  const file = primaryDoc.split("/").pop()!.replace(/\.html?$/, ".xml");
  const xml = (await throttled(`https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${nodash}/${file}`, "text")) as string | null;
  if (!xml || !xml.includes("<reportingOwner>")) return;
  const owner = blocks(xml, "reportingOwner")[0] ?? "";
  const personCik = pad(tag(owner, "rptOwnerCik"));
  const personName = tag(owner, "rptOwnerName");
  if (!personCik || !personName) return;
  const period = tag(xml, "periodOfReport");
  db.query(`
    INSERT INTO people (person_cik, name, city, state, last_seen) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(person_cik) DO UPDATE SET name = excluded.name, last_seen = MAX(COALESCE(people.last_seen, ''), excluded.last_seen)
  `).run(personCik, personName, tag(owner, "rptOwnerCity") || null, tag(owner, "rptOwnerState") || null, period);
  db.query(`
    INSERT INTO roles (person_cik, cik, officer_title, is_director, is_officer, is_ten_pct, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(person_cik, cik) DO UPDATE SET
      officer_title = COALESCE(NULLIF(excluded.officer_title, ''), roles.officer_title),
      is_director = MAX(roles.is_director, excluded.is_director),
      is_officer = MAX(roles.is_officer, excluded.is_officer),
      is_ten_pct = MAX(roles.is_ten_pct, excluded.is_ten_pct),
      last_seen = MAX(COALESCE(roles.last_seen, ''), excluded.last_seen)
  `).run(
    personCik,
    cik,
    tag(owner, "officerTitle") || null,
    tag(owner, "isDirector") === "true" || tag(owner, "isDirector") === "1" ? 1 : 0,
    tag(owner, "isOfficer") === "true" || tag(owner, "isOfficer") === "1" ? 1 : 0,
    tag(owner, "isTenPercentOwner") === "true" || tag(owner, "isTenPercentOwner") === "1" ? 1 : 0,
    period,
  );

  const insert = db.query(`
    INSERT INTO transactions (id, acc, cik, person_cik, tx_date, code, security, shares, price, direction, derivative)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `);
  const rows: any[][] = [];
  for (const [table, isDeriv] of [["nonDerivativeTransaction", 0], ["derivativeTransaction", 1]] as const) {
    blocks(xml, table).forEach((t, i) => {
      const amounts = tag(t, "transactionAmounts");
      rows.push([
        `${acc}:${table}:${i}`,
        acc,
        cik,
        personCik,
        tag(tag(t, "transactionDate"), "value") || period,
        tag(tag(t, "transactionCoding"), "transactionCode"),
        tag(tag(t, "securityTitle"), "value"),
        num(tag(tag(amounts, "transactionShares"), "value")),
        num(tag(tag(amounts, "transactionPricePerShare"), "value")),
        tag(tag(amounts, "transactionAcquiredDisposedCode"), "value"),
        isDeriv,
      ]);
    });
  }
  db.transaction(() => rows.forEach((r) => insert.run(...(r as [string, string, string, string, string, string, string, number, number, string, number]))))();
}

async function ingestInstitution(instCik: string, fallbackName: string) {
  const sub = await throttled(`https://data.sec.gov/submissions/CIK${instCik}.json`, "json");
  const recent = sub?.filings?.recent;
  let target: { acc: string; date: string } | null = null;
  for (let i = 0; recent && i < recent.form.length; i++) {
    if (recent.form[i] === "13F-HR") {
      target = { acc: recent.accessionNumber[i], date: recent.reportDate[i] || recent.filingDate[i] };
      break;
    }
  }
  db.query(`
    INSERT INTO institutions (inst_cik, name, quarter, total_value, positions) VALUES (?, ?, ?, 0, 0)
    ON CONFLICT(inst_cik) DO UPDATE SET name = excluded.name
  `).run(instCik, sub?.name ?? fallbackName, target?.date ?? null);
  if (!target) return;

  const nodash = target.acc.replace(/-/g, "");
  const dir = await throttled(`https://www.sec.gov/Archives/edgar/data/${Number(instCik)}/${nodash}/index.json`, "json");
  const infoFile = (dir?.directory?.item ?? []).map((i: any) => i.name).find((n: string) => n.endsWith(".xml") && n !== "primary_doc.xml");
  if (!infoFile) return;
  const xml = (await throttled(`https://www.sec.gov/Archives/edgar/data/${Number(instCik)}/${nodash}/${infoFile}`, "text")) as string;

  const byName = new Map<string, string>();
  const byPrefix = new Map<string, string | null>();
  for (const c of db.query<{ cik: string; name: string }, []>("SELECT cik, name FROM companies").all()) {
    const key = normName(c.name);
    if (!key) continue;
    if (!byName.has(key)) byName.set(key, c.cik);
    const prefix = key.replace(/ /g, "").slice(0, 6);
    if (prefix.length === 6) byPrefix.set(prefix, byPrefix.has(prefix) && byPrefix.get(prefix) !== c.cik ? null : c.cik);
  }
  // 13F issuer names are abbreviated ("ALLY FINL INC"), so fall back to an unambiguous six-character prefix match.
  const resolve = (issuer: string): string | undefined => {
    const key = normName(issuer);
    const exact = byName.get(key);
    if (exact) return exact;
    return byPrefix.get(key.replace(/ /g, "").slice(0, 6)) ?? undefined;
  };

  const insert = db.query(`
    INSERT INTO holdings (inst_cik, cik, quarter, value, shares) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(inst_cik, cik, quarter) DO UPDATE SET value = holdings.value + excluded.value, shares = holdings.shares + excluded.shares
  `);
  const infos = xml.split(/<\/?[A-Za-z0-9_.-]*:?infoTable>/).filter((s) => s.includes("nameOfIssuer"));
  let matched = 0;
  let total = 0;
  db.transaction(() => {
    for (const info of infos) {
      const clean = info.replace(/<\/?[a-zA-Z0-9]+:/g, "<");
      const issuer = tag(clean, "nameOfIssuer");
      const value = num(tag(clean, "value")) ?? 0;
      const shares = num(tag(tag(clean, "shrsOrPrnAmt"), "sshPrnamt")) ?? 0;
      total += value;
      const cik = resolve(issuer);
      if (!cik) continue;
      matched++;
      insert.run(instCik, cik, target!.date, value, shares);
    }
  })();
  // 13F values are reported in whole dollars for periods after 2022; older filings used thousands.
  db.query("UPDATE institutions SET total_value = ?, positions = ? WHERE inst_cik = ?").run(total, matched, instCik);
  console.error(`13F ${instCik}: ${matched}/${infos.length} holdings matched to ontology`);
}

let next: Record<string, unknown> | null = null;

if (iteration > MAX_ITERATIONS) {
  console.error("iteration cap reached; stopping cycle");
  setState(db, "phase", "done");
} else if (phase === "seed") {
  await seed();
  next = { phase: "enrich" };
} else if (phase === "enrich") {
  const stale = new Date(Date.now() - 7 * 864e5).toISOString();
  const batch = db
    .query<{ cik: string }, [number, string, number]>(
      `SELECT cik FROM companies WHERE rank <= ? AND (enriched_at IS NULL OR enriched_at < ?) ORDER BY rank LIMIT ?`,
    )
    .all(ENRICH_TARGET, stale, COMPANIES_PER_RUN);
  if (!batch.length) {
    setState(db, "phase", "institutions");
    next = { phase: "institutions" };
  } else {
    for (const row of batch) await enrichCompany(row.cik);
    console.error(`enriched ${batch.length} companies (iteration ${iteration})`);
    next = { phase: "enrich", enriched: batch.length };
  }
} else if (phase === "institutions") {
  const doneList = new Set(JSON.parse(getState(db, "institutions_done", "[]")) as string[]);
  const pending = INSTITUTIONS.filter(([cik]) => !doneList.has(cik)).slice(0, INSTITUTIONS_PER_RUN);
  if (!pending.length) {
    setState(db, "phase", "done");
  } else {
    for (const [cik, name] of pending) {
      await ingestInstitution(cik, name);
      doneList.add(cik);
    }
    setState(db, "institutions_done", JSON.stringify([...doneList]));
    next = { phase: "institutions", processed: pending.length };
  }
}

if (getState(db, "phase", "seed") === "done") {
  setState(db, "phase", "enrich");
  setState(db, "iteration", "0");
  setState(db, "institutions_done", "[]");
  setState(db, "last_completed", new Date().toISOString());
  const counts = db
    .query<{ companies: number; filings: number; people: number; tx: number }, []>(
      `SELECT (SELECT COUNT(*) FROM companies) AS companies, (SELECT COUNT(*) FROM filings) AS filings,
              (SELECT COUNT(*) FROM people) AS people, (SELECT COUNT(*) FROM transactions) AS tx`,
    )
    .get()!;
  console.error(`ingest cycle complete: ${JSON.stringify(counts)}`);
  next = null;
}

db.close();
if (next) process.stdout.write(JSON.stringify(next));
