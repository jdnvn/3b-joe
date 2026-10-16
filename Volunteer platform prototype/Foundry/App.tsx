import React from "react";
import { query, act, fmtMoney, fmtNum, fmtDate, TX_CODES, TYPE_COLORS, type Dict } from "./api";
import { Panel, Stat, Button, Input, Table, Pill, Spinner, TypeBadge, ErrorNote, FacetList } from "./ui";
import { BarRows, StackedTimeChart, Scatter } from "./charts";
import { GraphView } from "./graph";
import { MapView } from "./map";
import { ObjectView } from "./objectview";

const VIEWS = [
  { id: "home", label: "Command" },
  { id: "explorer", label: "Object explorer" },
  { id: "graph", label: "Link analysis" },
  { id: "map", label: "Map" },
  { id: "timeline", label: "Timeline" },
  { id: "dashboard", label: "Analytics" },
  { id: "cases", label: "Investigations" },
  { id: "documents", label: "Document search" },
  { id: "ontology", label: "Ontology" },
  { id: "audit", label: "Audit" },
];

type Filters = {
  q: string;
  sic: string[];
  state: string[];
  exchange: string[];
  tag: string;
  watchlist: boolean;
  caseId: string;
};

const EMPTY: Filters = { q: "", sic: [], state: [], exchange: [], tag: "", watchlist: false, caseId: "" };

function readUrl(): { view: string; filters: Filters; object: { type: string; id: string } | null; seeds: string[] } {
  const sp = new URLSearchParams(window.location.search);
  return {
    view: sp.get("v") ?? "home",
    filters: {
      q: sp.get("q") ?? "",
      sic: sp.getAll("sic"),
      state: sp.getAll("state"),
      exchange: sp.getAll("exchange"),
      tag: sp.get("tag") ?? "",
      watchlist: sp.get("watch") === "1",
      caseId: sp.get("case") ?? "",
    },
    object: sp.get("oid") ? { type: sp.get("otype") ?? "company", id: sp.get("oid")! } : null,
    seeds: sp.getAll("seed"),
  };
}

export default function App() {
  const initial = React.useMemo(readUrl, []);
  const [view, setView] = React.useState(initial.view);
  const [filters, setFilters] = React.useState<Filters>(initial.filters);
  const [object, setObject] = React.useState(initial.object);
  const [seeds, setSeeds] = React.useState<string[]>(initial.seeds);
  const [cases, setCases] = React.useState<Dict[]>([]);
  const [refreshToken, setRefreshToken] = React.useState(0);

  const reload = React.useCallback(() => setRefreshToken((t) => t + 1), []);

  React.useEffect(() => {
    query<Dict>("cases").then((d) => setCases(d.cases ?? [])).catch(() => setCases([]));
  }, [refreshToken]);

  React.useEffect(() => {
    const sp = new URLSearchParams();
    sp.set("v", view);
    if (filters.q) sp.set("q", filters.q);
    filters.sic.forEach((s) => sp.append("sic", s));
    filters.state.forEach((s) => sp.append("state", s));
    filters.exchange.forEach((s) => sp.append("exchange", s));
    if (filters.tag) sp.set("tag", filters.tag);
    if (filters.watchlist) sp.set("watch", "1");
    if (filters.caseId) sp.set("case", filters.caseId);
    if (object) {
      sp.set("otype", object.type);
      sp.set("oid", object.id);
    }
    seeds.forEach((s) => sp.append("seed", s));
    window.history.replaceState(null, "", `${window.location.pathname}?${sp}`);
    document.title = `${VIEWS.find((v) => v.id === view)?.label ?? "Foundry"} · EDGAR Ontology`;
  }, [view, filters, object, seeds]);

  const toggle = (key: "sic" | "state" | "exchange") => (value: string) =>
    setFilters((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));

  const filterParams = {
    q: filters.q,
    sic: filters.sic,
    state: filters.state,
    exchange: filters.exchange,
    tag: filters.tag,
    watchlist: filters.watchlist ? "1" : "",
    caseId: filters.caseId,
  };

  const activeCount = filters.sic.length + filters.state.length + filters.exchange.length + (filters.q ? 1 : 0) + (filters.tag ? 1 : 0) + (filters.watchlist ? 1 : 0) + (filters.caseId ? 1 : 0);

  const openObject = (type: string, id: string) => setObject({ type, id });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-sm tracking-[0.3em] text-cyan-400">FOUNDRY/EDGAR</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">public-data intelligence platform</span>
          </div>
          <nav className="flex flex-1 flex-wrap gap-1">
            {VIEWS.map((v) => (
              <Button key={v.id} active={view === v.id} tone="ghost" onClick={() => setView(v.id)}>
                {v.label}
              </Button>
            ))}
          </nav>
          {activeCount > 0 && (
            <div className="flex items-center gap-2">
              <Pill tone="cyan">{activeCount} filters active</Pill>
              <Button tone="ghost" onClick={() => setFilters(EMPTY)}>
                Reset
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="p-4">
        {view === "home" && <Home filterParams={filterParams} refreshToken={refreshToken} onOpenObject={openObject} setView={setView} />}
        {view === "explorer" && (
          <Explorer filters={filters} setFilters={setFilters} filterParams={filterParams} toggle={toggle} onOpenObject={openObject} setSeeds={setSeeds} setView={setView} cases={cases} reload={reload} refreshToken={refreshToken} />
        )}
        {view === "graph" && <GraphView seeds={seeds} setSeeds={setSeeds} onOpenObject={openObject} cases={cases} reloadCases={reload} />}
        {view === "map" && <MapPane filterParams={filterParams} stateFilter={filters.state} onToggleState={toggle("state")} onOpenObject={openObject} />}
        {view === "timeline" && <Timeline onOpenObject={openObject} />}
        {view === "dashboard" && <Dashboard filterParams={filterParams} filters={filters} toggle={toggle} onOpenObject={openObject} />}
        {view === "cases" && <Cases cases={cases} reload={reload} onOpenObject={openObject} setFilters={setFilters} setView={setView} />}
        {view === "documents" && <Documents onOpenObject={openObject} />}
        {view === "ontology" && <Ontology refreshToken={refreshToken} />}
        {view === "audit" && <Audit refreshToken={refreshToken} />}
      </main>

      {object && (
        <ObjectView
          type={object.type}
          id={object.id}
          cases={cases}
          onClose={() => setObject(null)}
          onOpenObject={openObject}
          onSeed={(key) => {
            setSeeds((s) => (s.includes(key) ? s : [...s, key]));
            setView("graph");
            setObject(null);
          }}
          reload={reload}
        />
      )}
    </div>
  );
}

function useQuery<T = Dict>(op: string, params: Dict, deps: unknown[]) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    let live = true;
    setLoading(true);
    query<T>(op, params)
      .then((d) => live && (setData(d), setError("")))
      .catch((e) => live && setError(String(e.message ?? e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, deps);
  return { data, error, loading };
}

function Home({ filterParams, refreshToken, onOpenObject, setView }: { filterParams: Dict; refreshToken: number; onOpenObject: (t: string, i: string) => void; setView: (v: string) => void }) {
  const { data, error, loading } = useQuery("overview", filterParams, [JSON.stringify(filterParams), refreshToken]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Loading command view" />;
  const ont = data.ontology as Dict;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        {ont.objectTypes.map((t: Dict) => (
          <button key={t.id} type="button" onClick={() => setView("explorer")} className="text-left">
            <Stat label={t.plural} value={fmtNum(t.count)} sub={t.id === "company" ? `${fmtNum(data.metrics.enrichedCompanies)} fully enriched` : undefined} />
          </button>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Latest filings" hint="Newest documents across the ontology" className="lg:col-span-2">
          <Table
            rows={data.recentFilings}
            onRow={(r: Dict) => onOpenObject("filing", r.acc)}
            columns={[
              { key: "date", label: "Filed", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.filing_date)}</span> },
              { key: "form", label: "Form", render: (r: Dict) => <Pill tone="cyan">{r.form}</Pill> },
              { key: "company", label: "Filer", render: (r: Dict) => r.name },
              { key: "desc", label: "Description", render: (r: Dict) => <span className="text-slate-500">{r.doc_desc}</span> },
            ]}
          />
        </Panel>
        <Panel title="Pipeline" hint="Ingest state and upstream sources">
          <div className="space-y-2 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Phase</span>
              <Pill tone="cyan">{ont.pipeline.phase}</Pill>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Last full cycle</span>
              <span className="font-mono">{ont.pipeline.lastCompleted ? new Date(ont.pipeline.lastCompleted).toLocaleString() : "in progress"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Geocoded HQs</span>
              <span className="font-mono">{fmtNum(data.metrics.geocoded)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Watchlist</span>
              <span className="font-mono">{fmtNum(data.metrics.watchlist)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Open investigations</span>
              <span className="font-mono">{fmtNum(data.metrics.openCases)}</span>
            </div>
            <ul className="mt-2 space-y-1 border-t border-slate-800 pt-2">
              {ont.pipeline.sources.map((s: Dict) => (
                <li key={s.name} className="truncate font-mono text-[10px] text-slate-500">
                  {s.name}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Insider activity" hint="Most recent Form 4 transactions">
          <Table
            rows={data.recentTransactions}
            onRow={(r: Dict) => onOpenObject("person", r.person_cik)}
            columns={[
              { key: "date", label: "Date", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.tx_date)}</span> },
              { key: "person", label: "Person", render: (r: Dict) => r.person },
              { key: "company", label: "Issuer", render: (r: Dict) => <span className="text-slate-400">{r.company}</span> },
              { key: "code", label: "Action", render: (r: Dict) => <Pill tone={r.direction === "A" ? "emerald" : "rose"}>{TX_CODES[r.code] ?? r.code}</Pill> },
              { key: "value", label: "Value", align: "right", render: (r: Dict) => fmtMoney(Number(r.shares || 0) * Number(r.price || 0)) },
            ]}
          />
        </Panel>
        <div className="space-y-3">
          <Panel title="Sector concentration">
            <BarRows data={data.topSectors.map((s: Dict) => ({ label: s.value, value: s.count }))} format={fmtNum} />
          </Panel>
          <Panel title="Investigations" right={<Button tone="ghost" onClick={() => setView("cases")}>Open</Button>}>
            <ul className="space-y-1">
              {data.cases.map((c: Dict) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1 text-[12px]">
                  <span className="truncate">{c.title}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Pill tone={c.priority === "high" ? "rose" : "slate"}>{c.priority}</Pill>
                    <span className="font-mono text-[10px] text-slate-500">{c.objects} obj</span>
                  </span>
                </li>
              ))}
              {!data.cases.length && <li className="text-[12px] text-slate-500">No investigations yet.</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Explorer({
  filters,
  setFilters,
  filterParams,
  toggle,
  onOpenObject,
  setSeeds,
  setView,
  cases,
  reload,
  refreshToken,
}: {
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  filterParams: Dict;
  toggle: (key: "sic" | "state" | "exchange") => (value: string) => void;
  onOpenObject: (t: string, i: string) => void;
  setSeeds: React.Dispatch<React.SetStateAction<string[]>>;
  setView: (v: string) => void;
  cases: Dict[];
  reload: () => void;
  refreshToken: number;
}) {
  const [type, setType] = React.useState("company");
  const [sort, setSort] = React.useState("rank");
  const [term, setTerm] = React.useState(filters.q);
  const [selection, setSelection] = React.useState<string[]>([]);
  const [saveName, setSaveName] = React.useState("");
  const [explorations, setExplorations] = React.useState<Dict[]>([]);

  React.useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => ({ ...f, q: term })), 300);
    return () => clearTimeout(timer);
  }, [term]);

  React.useEffect(() => {
    query<Dict>("explorations").then((d) => setExplorations(d.explorations ?? [])).catch(() => setExplorations([]));
  }, [refreshToken]);

  const params = { ...filterParams, type, sort, limit: 200 };
  const { data, error, loading } = useQuery("search", params, [JSON.stringify(params), refreshToken]);
  const rows: Dict[] = data?.rows ?? [];
  const idKey = type === "company" ? "cik" : type === "person" ? "person_cik" : type === "filing" ? "acc" : type === "institution" ? "inst_cik" : "id";

  const columns: Record<string, any[]> = {
    company: [
      { key: "name", label: "Company", render: (r: Dict) => <span className="text-slate-100">{r.name}</span> },
      { key: "ticker", label: "Ticker", render: (r: Dict) => <span className="font-mono text-[12px] text-cyan-300">{r.ticker ?? "—"}</span> },
      { key: "sic", label: "Industry", render: (r: Dict) => <span className="text-slate-400">{r.sic_desc ?? "—"}</span> },
      { key: "hq", label: "HQ", render: (r: Dict) => [r.city, r.state].filter(Boolean).join(", ") || "—" },
      { key: "rev", label: "Revenue", align: "right", render: (r: Dict) => fmtMoney(r.revenue) },
      { key: "assets", label: "Assets", align: "right", render: (r: Dict) => fmtMoney(r.assets) },
      { key: "filings", label: "Filings", align: "right", render: (r: Dict) => fmtNum(r.filing_count) },
      { key: "ins", label: "Insiders", align: "right", render: (r: Dict) => fmtNum(r.insider_count) },
      { key: "watch", label: "", align: "right", render: (r: Dict) => (r.watched ? <Pill tone="cyan">watch</Pill> : null) },
    ],
    person: [
      { key: "name", label: "Person", render: (r: Dict) => <span className="text-slate-100">{r.name}</span> },
      { key: "issuers", label: "Issuers", render: (r: Dict) => <span className="text-slate-400">{r.companies ?? "—"}</span> },
      { key: "titles", label: "Titles", render: (r: Dict) => <span className="text-slate-400">{r.titles ?? "—"}</span> },
      { key: "loc", label: "Location", render: (r: Dict) => [r.city, r.state].filter(Boolean).join(", ") || "—" },
      { key: "tx", label: "Trades", align: "right", render: (r: Dict) => fmtNum(r.tx_count) },
      { key: "seen", label: "Last seen", align: "right", render: (r: Dict) => fmtDate(r.last_seen) },
    ],
    filing: [
      { key: "date", label: "Filed", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.filing_date)}</span> },
      { key: "form", label: "Form", render: (r: Dict) => <Pill tone="cyan">{r.form}</Pill> },
      { key: "company", label: "Filer", render: (r: Dict) => r.name },
      { key: "desc", label: "Description", render: (r: Dict) => <span className="text-slate-400">{r.doc_desc}</span> },
    ],
    institution: [
      { key: "name", label: "Manager", render: (r: Dict) => r.name },
      { key: "q", label: "Quarter", render: (r: Dict) => fmtDate(r.quarter) },
      { key: "pos", label: "Matched positions", align: "right", render: (r: Dict) => fmtNum(r.matched_positions) },
      { key: "val", label: "Matched value", align: "right", render: (r: Dict) => fmtMoney(r.matched_value) },
    ],
    transaction: [
      { key: "date", label: "Date", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.tx_date)}</span> },
      { key: "person", label: "Person", render: (r: Dict) => r.person ?? "—" },
      { key: "company", label: "Issuer", render: (r: Dict) => <span className="text-slate-400">{r.company}</span> },
      { key: "code", label: "Action", render: (r: Dict) => <Pill tone={r.direction === "A" ? "emerald" : "rose"}>{TX_CODES[r.code] ?? r.code}</Pill> },
      { key: "shares", label: "Shares", align: "right", render: (r: Dict) => fmtNum(r.shares) },
      { key: "value", label: "Value", align: "right", render: (r: Dict) => fmtMoney(Number(r.shares || 0) * Number(r.price || 0)) },
    ],
  };

  const bulk = async (fn: (id: string) => Promise<unknown>) => {
    await Promise.all(selection.map(fn));
    setSelection([]);
    reload();
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-3">
        <Panel title="Object type">
          <div className="flex flex-wrap gap-1">
            {["company", "person", "filing", "transaction", "institution"].map((t) => (
              <Button key={t} active={type === t} onClick={() => (setType(t), setSelection([]))}>
                {t}
              </Button>
            ))}
          </div>
        </Panel>
        <Panel title="Search">
          <Input value={term} placeholder={type === "company" ? "Name, ticker, CIK, city" : "Free text"} onChange={(e) => setTerm(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1">
            <Button active={filters.watchlist} onClick={() => setFilters((f) => ({ ...f, watchlist: !f.watchlist }))}>
              Watchlist only
            </Button>
            {filters.tag && (
              <Button active onClick={() => setFilters((f) => ({ ...f, tag: "" }))}>
                tag: {filters.tag} ✕
              </Button>
            )}
            {filters.caseId && (
              <Button active onClick={() => setFilters((f) => ({ ...f, caseId: "" }))}>
                case filter ✕
              </Button>
            )}
          </div>
        </Panel>
        {type === "company" && data?.facets && (
          <div className="rounded border border-slate-800 bg-slate-900/40">
            <div className="border-b border-slate-800 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">Filters</div>
            <FacetList title="Industry (SIC)" items={data.facets.sic ?? []} selected={filters.sic} onToggle={toggle("sic")} />
            <FacetList title="HQ state" items={data.facets.state ?? []} selected={filters.state} onToggle={toggle("state")} />
            <FacetList title="Exchange" items={data.facets.exchange ?? []} selected={filters.exchange} onToggle={toggle("exchange")} max={5} />
            <FacetList title="Filer category" items={data.facets.category ?? []} selected={[]} onToggle={() => {}} max={4} />
          </div>
        )}
        {type === "filing" && data?.facets?.form && (
          <Panel title="Form">
            <BarRows data={data.facets.form.slice(0, 12).map((f: Dict) => ({ label: f.value, value: f.count }))} format={fmtNum} />
          </Panel>
        )}
        <Panel title="Saved explorations">
          <div className="flex gap-2">
            <Input value={saveName} placeholder="Name this exploration" onChange={(e) => setSaveName(e.target.value)} />
            <Button
              tone="primary"
              disabled={!saveName.trim()}
              onClick={async () => {
                await act("exploration.save", { name: saveName, query: { type, sort, ...filters } });
                setSaveName("");
                reload();
              }}
            >
              Save
            </Button>
          </div>
          <ul className="mt-2 space-y-1">
            {explorations.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-1 rounded border border-slate-800 px-2 py-1">
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-[12px] text-slate-300 hover:text-cyan-200"
                  onClick={() => {
                    const saved = JSON.parse(e.query || "{}");
                    setType(saved.type ?? "company");
                    setSort(saved.sort ?? "rank");
                    setTerm(saved.q ?? "");
                    setFilters({ ...EMPTY, q: saved.q ?? "", sic: saved.sic ?? [], state: saved.state ?? [], exchange: saved.exchange ?? [], tag: saved.tag ?? "", watchlist: !!saved.watchlist, caseId: saved.caseId ?? "" });
                  }}
                >
                  {e.name}
                </button>
                <button type="button" className="font-mono text-[10px] text-slate-500 hover:text-rose-300" onClick={async () => (await act("exploration.delete", { id: e.id }), reload())}>
                  ✕
                </button>
              </li>
            ))}
            {!explorations.length && <li className="text-[12px] text-slate-500">Nothing saved yet.</li>}
          </ul>
        </Panel>
      </aside>

      <div className="space-y-3">
        <Panel
          title={`Object set · ${type}`}
          hint={loading ? "Querying…" : `${fmtNum(data?.total ?? 0)} matching objects · showing ${rows.length}`}
          right={
            type === "company" ? (
              <div className="flex flex-wrap gap-1">
                {[
                  ["rank", "Size rank"],
                  ["revenue", "Revenue"],
                  ["filings", "Filings"],
                  ["insiders", "Insiders"],
                  ["recent", "Latest filing"],
                  ["name", "Name"],
                ].map(([id, label]) => (
                  <Button key={id} active={sort === id} onClick={() => setSort(id)}>
                    {label}
                  </Button>
                ))}
              </div>
            ) : null
          }
        >
          {error && <ErrorNote error={error} />}
          {selection.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded border border-cyan-900 bg-cyan-950/30 px-2 py-1.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-200">{selection.length} selected</span>
              <Button onClick={() => bulk((id) => act("watch", { objectType: type, objectId: id }))}>Watch</Button>
              <Button
                onClick={() => {
                  const tag = window.prompt("Tag to apply to the selected objects");
                  if (tag) bulk((id) => act("tag", { objectType: type, objectId: id, tag }));
                }}
              >
                Tag
              </Button>
              {cases.length > 0 && (
                <select
                  className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  defaultValue=""
                  onChange={(e) => {
                    const caseId = e.target.value;
                    e.target.value = "";
                    if (caseId) bulk((id) => act("case.addObject", { caseId, objectType: type, objectId: id, role: "object set" }));
                  }}
                >
                  <option value="">Add to investigation…</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              )}
              {(type === "company" || type === "person") && (
                <Button
                  tone="primary"
                  onClick={() => {
                    setSeeds((s) => Array.from(new Set([...s, ...selection.map((id) => `${type}:${id}`)])));
                    setView("graph");
                  }}
                >
                  Send to link analysis
                </Button>
              )}
              <Button tone="ghost" onClick={() => setSelection([])}>
                Clear
              </Button>
            </div>
          )}
          {loading && !rows.length ? (
            <Spinner label="Querying ontology" />
          ) : (
            <Table
              rows={rows}
              selected={(r: Dict) => selection.includes(String(r[idKey]))}
              onRow={(r: Dict) => onOpenObject(type, String(r[idKey]))}
              columns={[
                {
                  key: "sel",
                  label: "",
                  width: "28px",
                  render: (r: Dict) => (
                    <input
                      type="checkbox"
                      checked={selection.includes(String(r[idKey]))}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const id = String(r[idKey]);
                        setSelection((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)));
                      }}
                      className="h-3 w-3 accent-cyan-500"
                    />
                  ),
                },
                ...columns[type],
              ]}
            />
          )}
        </Panel>
        {type === "company" && rows.length > 0 && (
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Revenue leaders in this object set">
              <BarRows
                data={rows
                  .filter((r) => Number(r.revenue) > 0)
                  .slice(0, 10)
                  .sort((a, b) => Number(b.revenue) - Number(a.revenue))
                  .map((r) => ({ label: r.ticker || r.name, value: Number(r.revenue) }))}
                format={fmtMoney}
              />
            </Panel>
            <Panel title="Revenue vs filing volume" hint="Click a point to open the company">
              <Scatter
                points={rows
                  .filter((r) => Number(r.revenue) > 0)
                  .slice(0, 120)
                  .map((r) => ({ id: String(r.cik), label: r.ticker || r.name, x: Number(r.filing_count), y: Number(r.revenue) }))}
                xLabel="filings on record"
                yLabel="revenue"
                format={(v) => fmtMoney(v)}
                onSelect={(id) => onOpenObject("company", id)}
              />
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}

function MapPane({ filterParams, stateFilter, onToggleState, onOpenObject }: { filterParams: Dict; stateFilter: string[]; onToggleState: (v: string) => void; onOpenObject: (t: string, i: string) => void }) {
  const { data, error, loading } = useQuery("map", filterParams, [JSON.stringify(filterParams)]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Loading geospatial layer" />;
  return <MapView points={data.points} byState={data.byState} stateFilter={stateFilter} onToggleState={onToggleState} onOpenObject={onOpenObject} />;
}

function Timeline({ onOpenObject }: { onOpenObject: (t: string, i: string) => void }) {
  const [from, setFrom] = React.useState("2023-01-01");
  const [to, setTo] = React.useState(new Date().toISOString().slice(0, 10));
  const { data, error, loading } = useQuery("timeline", { from, to }, [from, to]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Building timeline" />;

  const months = [...new Set((data.filingsByMonth as Dict[]).map((r) => r.month))].sort();
  const forms = [...new Set((data.filingsByMonth as Dict[]).map((r) => r.form))]
    .map((form) => ({ form, total: (data.filingsByMonth as Dict[]).filter((r) => r.form === form).reduce((s, r) => s + r.count, 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6)
    .map((f) => f.form);
  const palette = ["#22d3ee", "#a78bfa", "#34d399", "#f59e0b", "#fb7185", "#e879f9"];
  const colors = Object.fromEntries(forms.map((f, i) => [f, palette[i % palette.length]]));
  const series = months.map((m) => {
    const row: Dict = { label: m };
    for (const f of forms) row[f] = (data.filingsByMonth as Dict[]).find((r) => r.month === m && r.form === f)?.count ?? 0;
    return row;
  });

  return (
    <div className="space-y-3">
      <Panel
        title="Event timeline"
        hint="Filing volume by month, split by form type"
        right={
          <div className="flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-36" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-36" />
          </div>
        }
      >
        <StackedTimeChart data={series as any} keys={forms} colors={colors} format={fmtNum} height={200} />
        <div className="mt-2 flex flex-wrap gap-3">
          {forms.map((f) => (
            <span key={f} className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <span className="h-1.5 w-3 rounded-sm" style={{ background: colors[f] }} />
              {f}
            </span>
          ))}
        </div>
      </Panel>
      <Panel title="Event feed" hint="Filings and insider transactions in the selected window">
        <Table
          rows={data.events}
          onRow={(r: Dict) => (r.kind === "filing" ? onOpenObject("filing", r.id) : onOpenObject("company", r.cik))}
          columns={[
            { key: "date", label: "Date", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.date)}</span> },
            { key: "kind", label: "Event", render: (r: Dict) => <TypeBadge type={r.kind === "filing" ? "filing" : "transaction"} /> },
            { key: "label", label: "Detail", render: (r: Dict) => r.label },
            { key: "company", label: "Company", render: (r: Dict) => <span className="text-slate-400">{r.company}</span> },
            { key: "value", label: "Value", align: "right", render: (r: Dict) => (r.value ? fmtMoney(r.value) : "—") },
          ]}
        />
      </Panel>
    </div>
  );
}

function Dashboard({ filterParams, filters, toggle, onOpenObject }: { filterParams: Dict; filters: Filters; toggle: (k: "sic" | "state" | "exchange") => (v: string) => void; onOpenObject: (t: string, i: string) => void }) {
  const { data, error, loading } = useQuery("dashboard", filterParams, [JSON.stringify(filterParams)]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Aggregating" />;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Companies in scope" value={fmtNum(data.totals.companies)} />
        <Stat label="Aggregate revenue" value={fmtMoney(data.totals.revenue)} sub="latest reported fiscal year" />
        <Stat label="Aggregate assets" value={fmtMoney(data.totals.assets)} />
        <Stat label="Insider trades" value={fmtNum(data.totals.transactions)} />
        <Stat label="Net insider flow" value={fmtMoney(data.totals.netInsiderFlow)} sub="acquired minus disposed" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Companies by industry" hint="Click a bar to cross-filter every view">
          <BarRows data={(data.bySector as Dict[]).map((r) => ({ label: r.label, value: r.count }))} selected={filters.sic} onSelect={toggle("sic")} format={fmtNum} />
        </Panel>
        <Panel title="Revenue by industry">
          <BarRows data={(data.revenueBySector as Dict[]).map((r) => ({ label: r.label, value: Number(r.value) }))} selected={filters.sic} onSelect={toggle("sic")} format={fmtMoney} color="#34d399" />
        </Panel>
        <Panel title="Companies by HQ state">
          <BarRows data={(data.byState as Dict[]).map((r) => ({ label: r.label, value: r.count }))} selected={filters.state} onSelect={toggle("state")} format={fmtNum} color="#a78bfa" />
        </Panel>
        <Panel title="Insider flow by transaction code" hint="Value of shares traded, by Form 4 code">
          <BarRows data={(data.insiderFlow as Dict[]).map((r) => ({ label: TX_CODES[r.label] ?? r.label, value: Number(r.value) }))} format={fmtMoney} color="#fb7185" />
        </Panel>
        <Panel title="R&D intensity" hint="R&D spend against revenue — click a point to open the company">
          <Scatter
            points={(data.rdIntensity as Dict[]).map((r) => ({ id: r.cik, label: r.ticker || r.name, x: Number(r.revenue), y: Number(r.rd) }))}
            xLabel="revenue"
            yLabel="R&D expense"
            format={fmtMoney}
            onSelect={(id) => onOpenObject("company", id)}
          />
        </Panel>
        <Panel title="Institutional ownership" hint="13F managers holding companies in scope">
          <BarRows data={(data.ownership as Dict[]).map((r) => ({ label: r.institution, value: Number(r.value) }))} format={fmtMoney} color="#e879f9" />
        </Panel>
        <Panel title="Filing mix" hint="Form types filed by companies in scope">
          <BarRows data={(data.filingMix as Dict[]).map((r) => ({ label: r.label, value: r.count }))} format={fmtNum} color="#38bdf8" />
        </Panel>
        <Panel title="Largest companies in scope">
          <BarRows data={(data.topCompanies as Dict[]).map((r) => ({ label: r.ticker || r.name, value: Number(r.revenue) }))} format={fmtMoney} />
        </Panel>
      </div>
    </div>
  );
}

function Cases({
  cases,
  reload,
  onOpenObject,
  setFilters,
  setView,
}: {
  cases: Dict[];
  reload: () => void;
  onOpenObject: (t: string, i: string) => void;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  setView: (v: string) => void;
}) {
  const [activeId, setActiveId] = React.useState<string | null>(cases[0]?.id ?? null);
  const [title, setTitle] = React.useState("");
  const [detail, setDetail] = React.useState<Dict | null>(null);
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    if (!activeId && cases.length) setActiveId(cases[0].id);
  }, [cases]);

  const loadDetail = React.useCallback(() => {
    if (!activeId) return setDetail(null);
    query<Dict>("case", { id: activeId }).then(setDetail).catch(() => setDetail(null));
  }, [activeId]);

  React.useEffect(loadDetail, [loadDetail, cases]);

  return (
    <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
      <div className="space-y-3">
        <Panel title="New investigation">
          <div className="flex gap-2">
            <Input value={title} placeholder="Investigation title" onChange={(e) => setTitle(e.target.value)} />
            <Button
              tone="primary"
              disabled={!title.trim()}
              onClick={async () => {
                const res = await act("case.create", { title });
                setTitle("");
                setActiveId(String(res.id));
                reload();
              }}
            >
              Open
            </Button>
          </div>
        </Panel>
        <Panel title="Investigations" hint={`${cases.length} total`}>
          <ul className="space-y-1">
            {cases.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`w-full rounded border px-2 py-1.5 text-left ${activeId === c.id ? "border-cyan-700 bg-cyan-950/40" : "border-slate-800 hover:bg-slate-800/50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] text-slate-100">{c.title}</span>
                    <Pill tone={c.status === "closed" ? "slate" : c.priority === "high" ? "rose" : "cyan"}>{c.status}</Pill>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {c.object_count} objects · {c.note_count} notes · {fmtDate(c.updated_at)}
                  </div>
                </button>
              </li>
            ))}
            {!cases.length && <li className="text-[12px] text-slate-500">No investigations yet.</li>}
          </ul>
        </Panel>
      </div>

      {!detail ? (
        <Panel title="Investigation">
          <p className="py-8 text-center text-sm text-slate-500">Select or create an investigation.</p>
        </Panel>
      ) : (
        <div className="space-y-3">
          <Panel
            title={detail.case.title}
            hint={`opened by ${detail.case.author} on ${fmtDate(detail.case.created_at)}`}
            right={
              <div className="flex flex-wrap gap-1">
                {["low", "medium", "high"].map((p) => (
                  <Button key={p} active={detail.case.priority === p} onClick={async () => (await act("case.update", { id: detail.case.id, priority: p }), reload(), loadDetail())}>
                    {p}
                  </Button>
                ))}
                <Button
                  tone={detail.case.status === "closed" ? "default" : "danger"}
                  onClick={async () => (await act("case.update", { id: detail.case.id, status: detail.case.status === "closed" ? "open" : "closed" }), reload(), loadDetail())}
                >
                  {detail.case.status === "closed" ? "Reopen" : "Close"}
                </Button>
                <Button
                  onClick={() => {
                    setFilters((f) => ({ ...f, caseId: detail.case.id }));
                    setView("explorer");
                  }}
                >
                  Filter explorer
                </Button>
              </div>
            }
          >
            <textarea
              defaultValue={detail.case.summary ?? ""}
              placeholder="Investigation summary"
              onBlur={async (e) => {
                if (e.target.value !== (detail.case.summary ?? "")) {
                  await act("case.update", { id: detail.case.id, summary: e.target.value });
                  loadDetail();
                }
              }}
              className="h-24 w-full rounded border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-sm text-slate-100 focus:border-cyan-600 focus:outline-none"
            />
          </Panel>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Linked objects" hint={`${detail.objects.length} in this case`}>
              <ul className="space-y-1">
                {detail.objects.map((o: Dict) => (
                  <li key={`${o.object_type}:${o.object_id}`} className="flex items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1">
                    <button type="button" onClick={() => onOpenObject(o.object_type, o.object_id)} className="min-w-0 flex-1 text-left">
                      <div className="truncate text-[13px] text-slate-200">{o.label ?? o.object_id}</div>
                      <div className="flex items-center gap-2">
                        <TypeBadge type={o.object_type} />
                        <span className="font-mono text-[10px] text-slate-500">{o.role}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="font-mono text-[10px] text-slate-500 hover:text-rose-300"
                      onClick={async () => (await act("case.removeObject", { caseId: detail.case.id, objectType: o.object_type, objectId: o.object_id }), reload(), loadDetail())}
                    >
                      remove
                    </button>
                  </li>
                ))}
                {!detail.objects.length && <li className="text-[12px] text-slate-500">Add objects from the explorer, object views or link charts.</li>}
              </ul>
            </Panel>
            <div className="space-y-3">
              <Panel title="Case notes">
                <div className="flex gap-2">
                  <Input value={note} placeholder="Record a finding" onChange={(e) => setNote(e.target.value)} />
                  <Button
                    tone="primary"
                    disabled={!note.trim()}
                    onClick={async () => {
                      await act("note.add", { objectType: "case", objectId: detail.case.id, body: note });
                      setNote("");
                      loadDetail();
                      reload();
                    }}
                  >
                    Add
                  </Button>
                </div>
                <ul className="mt-2 space-y-2">
                  {detail.notes.map((n: Dict) => (
                    <li key={n.id} className="rounded border border-slate-800 px-2 py-1.5">
                      <p className="text-[13px] text-slate-200">{n.body}</p>
                      <div className="font-mono text-[10px] text-slate-500">
                        {n.author} · {new Date(n.created_at).toLocaleString()}
                      </div>
                    </li>
                  ))}
                  {!detail.notes.length && <li className="text-[12px] text-slate-500">No notes recorded.</li>}
                </ul>
              </Panel>
              <Panel title="Case activity" hint="Every writeback touching this case">
                <ul className="space-y-1">
                  {detail.audit.map((a: Dict) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500">
                      <span className="text-slate-400">{a.action}</span>
                      <span className="truncate">{a.actor}</span>
                      <span>{new Date(a.ts).toLocaleString()}</span>
                    </li>
                  ))}
                  {!detail.audit.length && <li className="text-[12px] text-slate-500">No activity yet.</li>}
                </ul>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Documents({ onOpenObject }: { onOpenObject: (t: string, i: string) => void }) {
  const [term, setTerm] = React.useState("");
  const [submitted, setSubmitted] = React.useState("");
  const [forms, setForms] = React.useState<string[]>([]);
  const { data, error, loading } = useQuery("fulltext", { q: submitted, form: forms }, [submitted, forms.join("|")]);
  return (
    <div className="space-y-3">
      <Panel title="Document search" hint="Live full-text search across every EDGAR filing since 2001, joined back to the ontology">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(term.trim());
          }}
        >
          <div className="min-w-[260px] flex-1">
            <Input value={term} placeholder='e.g. "supply chain disruption"' onChange={(e) => setTerm(e.target.value)} />
          </div>
          {["8-K", "10-K", "10-Q", "DEF 14A", "SC 13D"].map((f) => (
            <Button key={f} active={forms.includes(f)} onClick={() => setForms(forms.includes(f) ? forms.filter((x) => x !== f) : [...forms, f])}>
              {f}
            </Button>
          ))}
          <Button tone="primary" onClick={() => setSubmitted(term.trim())}>
            Search
          </Button>
        </form>
      </Panel>
      {!submitted && <p className="px-1 text-sm text-slate-500">Enter a phrase to search filing text. Quotation marks match exact phrases.</p>}
      {submitted && error && <ErrorNote error={error} />}
      {submitted && loading && <Spinner label="Searching EDGAR" />}
      {submitted && data && (
        <Panel title="Matches" hint={`${fmtNum(data.total)} documents matched`}>
          <Table
            rows={data.hits}
            columns={[
              { key: "filed", label: "Filed", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.filed)}</span> },
              { key: "form", label: "Form", render: (r: Dict) => <Pill tone="cyan">{r.form}</Pill> },
              { key: "who", label: "Filer", render: (r: Dict) => <span className="text-slate-300">{r.display}</span> },
              {
                key: "onto",
                label: "In ontology",
                render: (r: Dict) =>
                  r.inOntology ? (
                    <button type="button" className="font-mono text-[11px] text-cyan-300 hover:underline" onClick={() => onOpenObject("company", r.cik)}>
                      open company
                    </button>
                  ) : (
                    <span className="font-mono text-[10px] text-slate-600">not ingested</span>
                  ),
              },
              {
                key: "src",
                label: "Document",
                align: "right",
                render: (r: Dict) =>
                  r.url ? (
                    <a href={r.url} target="_blank" rel="noreferrer" className="font-mono text-[11px] text-cyan-400 hover:underline">
                      EDGAR ↗
                    </a>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        </Panel>
      )}
    </div>
  );
}

function Ontology({ refreshToken }: { refreshToken: number }) {
  const { data, error, loading } = useQuery("ontology", {}, [refreshToken]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Loading ontology" />;
  return (
    <div className="space-y-3">
      <Panel title="Object types" hint="The semantic layer mapped from public SEC data">
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {(data.objectTypes as Dict[]).map((t) => (
            <div key={t.id} className="rounded border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center justify-between">
                <TypeBadge type={t.id} />
                <span className="font-mono text-sm text-slate-100">{fmtNum(t.count)}</span>
              </div>
              <h3 className="mt-1 text-sm text-slate-100">{t.title}</h3>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{t.description}</p>
              {(data.properties as Dict)[t.id] && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {(data.properties as Dict)[t.id].map((prop: string) => (
                    <span key={prop} className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {prop}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Link types" hint="Relations traversable in link analysis and path finding">
        <Table
          rows={data.linkTypes as Dict[]}
          columns={[
            { key: "from", label: "From", render: (r: Dict) => <TypeBadge type={r.from} /> },
            { key: "rel", label: "Relation", render: (r: Dict) => <span className="text-slate-200">{r.title}</span> },
            { key: "to", label: "To", render: (r: Dict) => <TypeBadge type={r.to} /> },
            { key: "inverse", label: "Inverse", render: (r: Dict) => <span className="text-slate-500">{r.inverse}</span> },
            { key: "src", label: "Derived from", render: (r: Dict) => <span className="text-slate-500">{r.source}</span> },
            { key: "count", label: "Links", align: "right", render: (r: Dict) => fmtNum(r.count) },
          ]}
        />
      </Panel>
      <Panel title="Data lineage" hint="Every property in this ontology traces to one of these public endpoints">
        <ul className="space-y-1">
          {(data.pipeline.sources as Dict[]).map((s) => (
            <li key={s.name} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1.5">
              <span className="text-[13px] text-slate-200">{s.name}</span>
              <span className="font-mono text-[11px] text-slate-500">{s.url}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Audit({ refreshToken }: { refreshToken: number }) {
  const { data, error, loading } = useQuery("audit", { limit: 300 }, [refreshToken]);
  if (error) return <ErrorNote error={error} />;
  if (loading || !data) return <Spinner label="Loading audit trail" />;
  return (
    <Panel title="Audit trail" hint="Every analyst writeback against the ontology, newest first">
      <Table
        rows={data.entries as Dict[]}
        empty="No writeback recorded yet"
        columns={[
          { key: "ts", label: "When", render: (r: Dict) => <span className="font-mono text-[12px]">{new Date(r.ts).toLocaleString()}</span> },
          { key: "actor", label: "Actor", render: (r: Dict) => r.actor },
          { key: "action", label: "Action", render: (r: Dict) => <Pill tone="cyan">{r.action}</Pill> },
          { key: "target", label: "Object", render: (r: Dict) => (r.object_type ? `${r.object_type}:${r.object_id}` : "—") },
          { key: "detail", label: "Detail", render: (r: Dict) => <span className="font-mono text-[11px] text-slate-500">{r.detail}</span> },
        ]}
      />
    </Panel>
  );
}
