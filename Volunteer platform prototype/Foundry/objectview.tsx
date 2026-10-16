import React from "react";
import { query, act, fmtMoney, fmtNum, fmtDate, TX_CODES, type Dict } from "./api";
import { Panel, Button, Input, Table, Pill, Spinner, TypeBadge, ErrorNote, Stat } from "./ui";
import { LineChart, BarRows } from "./charts";

const TABS: Record<string, string[]> = {
  company: ["Overview", "Financials", "Filings", "People", "Insider trades", "Ownership", "Peers", "Analyst"],
  person: ["Overview", "Roles", "Insider trades", "Network", "Analyst"],
  institution: ["Overview", "Portfolio", "Analyst"],
  filing: ["Overview", "Analyst"],
};

export function ObjectView({
  type,
  id,
  onClose,
  onOpenObject,
  onSeed,
  cases,
  reload,
}: {
  type: string;
  id: string;
  onClose: () => void;
  onOpenObject: (type: string, id: string) => void;
  onSeed: (key: string) => void;
  cases: Dict[];
  reload: () => void;
}) {
  const [data, setData] = React.useState<Dict | null>(null);
  const [error, setError] = React.useState("");
  const [tab, setTab] = React.useState("Overview");
  const [note, setNote] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(() => {
    setData(null);
    query<Dict>("object", { type, id })
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, [type, id]);

  React.useEffect(() => {
    setTab("Overview");
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      load();
      reload();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const props = (data?.properties ?? {}) as Dict;
  const tabs = TABS[type] ?? ["Overview", "Analyst"];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-[1100px] flex-col border-l border-slate-800 bg-slate-950 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-4 py-3">
          <div className="min-w-0">
            <TypeBadge type={type} />
            <h2 className="truncate text-lg text-slate-50">{data?.title ?? "Loading…"}</h2>
            <p className="font-mono text-[11px] text-slate-500">
              {type} · {id}
              {props.ticker ? ` · ${props.ticker}` : ""}
              {props.exchange ? ` · ${props.exchange}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {(type === "company" || type === "person" || type === "institution") && (
              <>
                <Button
                  tone={props.watched ? "primary" : "default"}
                  disabled={busy}
                  onClick={() => run(() => act(props.watched ? "unwatch" : "watch", { objectType: type, objectId: id }))}
                >
                  {props.watched ? "Watching" : "Watch"}
                </Button>
                <Button onClick={() => onSeed(`${type}:${id}`)}>Add to graph</Button>
              </>
            )}
            <Button tone="ghost" onClick={onClose}>
              Close ✕
            </Button>
          </div>
        </header>

        <nav className="flex flex-wrap gap-1 border-b border-slate-800 px-4 py-2">
          {tabs.map((t) => (
            <Button key={t} active={tab === t} onClick={() => setTab(t)} tone="ghost">
              {t}
            </Button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-4">
          {error && <ErrorNote error={error} />}
          {!data && !error && <Spinner label="Loading object" />}
          {data && (
            <>
              {tab === "Overview" && <Overview data={data} type={type} onOpenObject={onOpenObject} />}
              {tab === "Financials" && (
                <Panel title="Reported annual facts" hint="XBRL company concept data from 10-K filings">
                  <FinancialChart financials={data.financials ?? []} />
                </Panel>
              )}
              {tab === "Filings" && (
                <div className="grid gap-3 lg:grid-cols-[1fr_260px]">
                  <Panel title="Filing history">
                    <Table
                      rows={data.filings ?? []}
                      onRow={(row: Dict) => onOpenObject("filing", row.acc)}
                      columns={[
                        { key: "date", label: "Filed", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.filing_date)}</span> },
                        { key: "form", label: "Form", render: (r: Dict) => <Pill tone="cyan">{r.form}</Pill> },
                        { key: "desc", label: "Description", render: (r: Dict) => <span className="text-slate-400">{r.doc_desc}</span> },
                        {
                          key: "src",
                          label: "Source",
                          align: "right",
                          render: (r: Dict) => (
                            <a href={r.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="font-mono text-[11px] text-cyan-400 hover:underline">
                              EDGAR ↗
                            </a>
                          ),
                        },
                      ]}
                    />
                  </Panel>
                  <Panel title="Form mix">
                    <BarRows data={(data.filingsByForm ?? []).slice(0, 14).map((f: Dict) => ({ label: f.form, value: f.count }))} format={fmtNum} />
                  </Panel>
                </div>
              )}
              {tab === "People" && (
                <Panel title="Officers, directors and 10% owners" hint="Derived from Form 3/4/5 reporting-owner relationships">
                  <Table
                    rows={data.insiders ?? []}
                    onRow={(row: Dict) => onOpenObject("person", row.person_cik)}
                    columns={[
                      { key: "name", label: "Person", render: (r: Dict) => <span className="text-slate-200">{r.name}</span> },
                      { key: "title", label: "Title", render: (r: Dict) => r.officer_title ?? "—" },
                      {
                        key: "role",
                        label: "Relationship",
                        render: (r: Dict) => (
                          <span className="flex gap-1">
                            {r.is_officer ? <Pill tone="cyan">officer</Pill> : null}
                            {r.is_director ? <Pill tone="amber">director</Pill> : null}
                            {r.is_ten_pct ? <Pill tone="emerald">10% owner</Pill> : null}
                          </span>
                        ),
                      },
                      { key: "tx", label: "Trades", align: "right", render: (r: Dict) => fmtNum(r.tx_count) },
                      { key: "seen", label: "Last seen", align: "right", render: (r: Dict) => fmtDate(r.last_seen) },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Insider trades" && <Transactions rows={data.transactions ?? []} onOpenObject={onOpenObject} showPerson={type === "company"} />}
              {tab === "Ownership" && (
                <Panel title="13F institutional holders" hint="Matched from institutional information tables in the ontology">
                  <Table
                    rows={data.holders ?? []}
                    onRow={(row: Dict) => onOpenObject("institution", row.inst_cik)}
                    empty="No 13F manager in the ontology reports a position"
                    columns={[
                      { key: "name", label: "Institution", render: (r: Dict) => r.name },
                      { key: "q", label: "Quarter", render: (r: Dict) => fmtDate(r.quarter) },
                      { key: "shares", label: "Shares", align: "right", render: (r: Dict) => fmtNum(r.shares) },
                      { key: "value", label: "Value", align: "right", render: (r: Dict) => fmtMoney(r.value) },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Peers" && (
                <Panel title="SIC peers" hint={`Companies sharing SIC ${props.sic ?? "—"}`}>
                  <Table
                    rows={data.peers ?? []}
                    onRow={(row: Dict) => onOpenObject("company", row.cik)}
                    columns={[
                      { key: "name", label: "Company", render: (r: Dict) => r.name },
                      { key: "ticker", label: "Ticker", render: (r: Dict) => r.ticker ?? "—" },
                      { key: "sic", label: "Industry", render: (r: Dict) => r.sic_desc ?? "—" },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Roles" && (
                <Panel title="Reported relationships">
                  <Table
                    rows={data.roles ?? []}
                    onRow={(row: Dict) => onOpenObject("company", row.cik)}
                    columns={[
                      { key: "name", label: "Issuer", render: (r: Dict) => r.name },
                      { key: "title", label: "Title", render: (r: Dict) => r.officer_title ?? "—" },
                      { key: "ind", label: "Industry", render: (r: Dict) => r.sic_desc ?? "—" },
                      { key: "seen", label: "Last seen", align: "right", render: (r: Dict) => fmtDate(r.last_seen) },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Network" && (
                <Panel title="Co-insiders" hint="People reporting at the same issuers">
                  <Table
                    rows={data.coInsiders ?? []}
                    onRow={(row: Dict) => onOpenObject("person", row.person_cik)}
                    columns={[
                      { key: "name", label: "Person", render: (r: Dict) => r.name },
                      { key: "via", label: "Connected via", render: (r: Dict) => r.via },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Portfolio" && (
                <Panel title="Reported positions" hint={`Quarter ending ${fmtDate(props.quarter)}`}>
                  <Table
                    rows={data.holdings ?? []}
                    onRow={(row: Dict) => onOpenObject("company", row.cik)}
                    columns={[
                      { key: "name", label: "Company", render: (r: Dict) => r.name },
                      { key: "ticker", label: "Ticker", render: (r: Dict) => r.ticker ?? "—" },
                      { key: "shares", label: "Shares", align: "right", render: (r: Dict) => fmtNum(r.shares) },
                      { key: "value", label: "Value", align: "right", render: (r: Dict) => fmtMoney(r.value) },
                    ]}
                  />
                </Panel>
              )}
              {tab === "Analyst" && (
                <div className="grid gap-3 lg:grid-cols-2">
                  <Panel title="Notes" hint="Written back to the ontology and audited">
                    <div className="flex gap-2">
                      <Input value={note} placeholder="Add an analyst note" onChange={(e) => setNote(e.target.value)} />
                      <Button
                        tone="primary"
                        disabled={!note.trim() || busy}
                        onClick={() =>
                          run(async () => {
                            await act("note.add", { objectType: type, objectId: id, body: note });
                            setNote("");
                          })
                        }
                      >
                        Save
                      </Button>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {(data.notes ?? []).map((n: Dict) => (
                        <li key={n.id} className="rounded border border-slate-800 px-2 py-1.5">
                          <p className="text-[13px] text-slate-200">{n.body}</p>
                          <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                            <span>
                              {n.author} · {new Date(n.created_at).toLocaleString()}
                            </span>
                            <button type="button" className="hover:text-rose-300" onClick={() => run(() => act("note.delete", { id: n.id }))}>
                              delete
                            </button>
                          </div>
                        </li>
                      ))}
                      {!(data.notes ?? []).length && <li className="text-[12px] text-slate-500">No notes yet.</li>}
                    </ul>
                  </Panel>
                  <div className="space-y-3">
                    <Panel title="Tags">
                      <div className="flex gap-2">
                        <Input value={tag} placeholder="risk, supply-chain, priority…" onChange={(e) => setTag(e.target.value)} />
                        <Button
                          tone="primary"
                          disabled={!tag.trim() || busy}
                          onClick={() =>
                            run(async () => {
                              await act("tag", { objectType: type, objectId: id, tag });
                              setTag("");
                            })
                          }
                        >
                          Tag
                        </Button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {(data.tags ?? []).map((t: Dict) => (
                          <button key={t.tag} type="button" onClick={() => run(() => act("untag", { objectType: type, objectId: id, tag: t.tag }))} title="Remove tag">
                            <Pill tone="amber">{t.tag} ✕</Pill>
                          </button>
                        ))}
                        {!(data.tags ?? []).length && <span className="text-[12px] text-slate-500">No tags.</span>}
                      </div>
                    </Panel>
                    <Panel title="Investigations">
                      <select
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[12px] text-slate-200"
                        defaultValue=""
                        onChange={(e) => {
                          const caseId = e.target.value;
                          e.target.value = "";
                          if (caseId) run(() => act("case.addObject", { caseId, objectType: type, objectId: id, role: "subject" }));
                        }}
                      >
                        <option value="">Add to an investigation…</option>
                        {cases.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                      <ul className="mt-3 space-y-1">
                        {(data.cases ?? []).map((c: Dict) => (
                          <li key={c.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1 text-[12px] text-slate-300">
                            <span className="truncate">{c.title}</span>
                            <Pill tone={c.status === "closed" ? "slate" : "rose"}>{c.status}</Pill>
                          </li>
                        ))}
                        {!(data.cases ?? []).length && <li className="text-[12px] text-slate-500">Not part of any investigation.</li>}
                      </ul>
                    </Panel>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Overview({ data, type, onOpenObject }: { data: Dict; type: string; onOpenObject: (type: string, id: string) => void }) {
  const props = data.properties as Dict;
  if (type === "company") {
    return (
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Latest revenue" value={fmtMoney(props.revenue)} />
          <Stat label="Total assets" value={fmtMoney(props.assets)} />
          <Stat label="Net income" value={fmtMoney(props.net_income)} />
          <Stat label="Filings" value={fmtNum(props.filing_count)} sub={`last ${fmtDate(props.last_filing)}`} />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="Properties">
            <PropertyGrid
              entries={[
                ["Legal name", props.name],
                ["CIK", props.cik],
                ["Ticker", props.ticker],
                ["Exchange", props.exchange],
                ["SIC", props.sic ? `${props.sic} — ${props.sic_desc}` : null],
                ["Filer category", props.category],
                ["Headquarters", [props.city, props.state].filter(Boolean).join(", ")],
                ["State of incorporation", props.state_inc],
                ["Coordinates", props.lat ? `${Number(props.lat).toFixed(3)}, ${Number(props.lon).toFixed(3)}` : null],
                ["Insiders tracked", fmtNum(props.insider_count)],
                ["13F holders", fmtNum(props.holder_count)],
                ["Former names", (data.formerNames ?? []).join(" · ")],
              ]}
            />
          </Panel>
          <div className="space-y-3">
            <Panel title="Revenue trend">
              <FinancialChart financials={(data.financials ?? []).filter((f: Dict) => f.metric === "Revenues" || f.metric === "NetIncomeLoss")} />
            </Panel>
            <Panel title="Recent filings">
              <ul className="space-y-1">
                {(data.filings ?? []).slice(0, 6).map((f: Dict) => (
                  <li key={f.acc}>
                    <button type="button" onClick={() => onOpenObject("filing", f.acc)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[12px] hover:bg-slate-800">
                      <span className="font-mono text-slate-500">{fmtDate(f.filing_date)}</span>
                      <Pill tone="cyan">{f.form}</Pill>
                      <span className="truncate text-slate-400">{f.doc_desc}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      </div>
    );
  }
  if (type === "person") {
    return (
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Properties">
          <PropertyGrid
            entries={[
              ["Name", props.name],
              ["Reporting owner CIK", props.person_cik],
              ["Location", [props.city, props.state].filter(Boolean).join(", ")],
              ["Last reported", fmtDate(props.last_seen)],
              ["Issuers", fmtNum((data.roles ?? []).length)],
              ["Trades recorded", fmtNum((data.transactions ?? []).length)],
            ]}
          />
        </Panel>
        <Panel title="Roles">
          <ul className="space-y-1">
            {(data.roles ?? []).map((r: Dict) => (
              <li key={r.cik}>
                <button type="button" onClick={() => onOpenObject("company", r.cik)} className="flex w-full items-center justify-between gap-2 rounded px-1 py-1 text-left text-[12px] hover:bg-slate-800">
                  <span className="truncate text-slate-200">{r.name}</span>
                  <span className="font-mono text-[10px] text-slate-500">{r.officer_title ?? (r.is_director ? "director" : "insider")}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    );
  }
  if (type === "institution") {
    return (
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Properties">
          <PropertyGrid
            entries={[
              ["Manager", props.name],
              ["CIK", props.inst_cik],
              ["Report quarter", fmtDate(props.quarter)],
              ["Reported portfolio value", fmtMoney(props.total_value)],
              ["Positions matched to ontology", fmtNum(props.positions)],
            ]}
          />
        </Panel>
        <Panel title="Top positions">
          <BarRows data={(data.holdings ?? []).slice(0, 10).map((h: Dict) => ({ label: h.ticker || h.name, value: Number(h.value) }))} format={fmtMoney} color="#34d399" />
        </Panel>
      </div>
    );
  }
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Properties">
        <PropertyGrid
          entries={[
            ["Accession", props.acc],
            ["Form", props.form],
            ["Filed", fmtDate(props.filing_date)],
            ["Period", fmtDate(props.report_date)],
            ["Description", props.doc_desc],
            ["Filer", props.company],
          ]}
        />
        <a href={props.url} target="_blank" rel="noreferrer" className="mt-3 inline-block font-mono text-[11px] uppercase tracking-wider text-cyan-400 hover:underline">
          Open source document on EDGAR ↗
        </a>
      </Panel>
      {(data.transactions ?? []).length > 0 && <Transactions rows={data.transactions} onOpenObject={onOpenObject} showPerson />}
    </div>
  );
}

function PropertyGrid({ entries }: { entries: Array<[string, unknown]> }) {
  return (
    <dl className="grid grid-cols-[minmax(0,140px)_1fr] gap-x-3 gap-y-1.5 text-[12px]">
      {entries
        .filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== "—")
        .map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{k}</dt>
            <dd className="break-words text-slate-200">{String(v)}</dd>
          </React.Fragment>
        ))}
    </dl>
  );
}

function FinancialChart({ financials }: { financials: Dict[] }) {
  const colors: Record<string, string> = {
    Revenues: "#22d3ee",
    NetIncomeLoss: "#34d399",
    Assets: "#a78bfa",
    Liabilities: "#fb7185",
    StockholdersEquity: "#f59e0b",
    ResearchAndDevelopment: "#e879f9",
  };
  const metrics = [...new Set(financials.map((f) => f.metric))];
  const series = metrics.map((m) => ({
    name: m,
    color: colors[m] ?? "#94a3b8",
    points: financials
      .filter((f) => f.metric === m)
      .map((f) => ({ x: Number(f.fy), y: Number(f.val) }))
      .sort((a, b) => a.x - b.x),
  }));
  return <LineChart series={series} format={fmtMoney} height={200} />;
}

function Transactions({ rows, onOpenObject, showPerson }: { rows: Dict[]; onOpenObject: (type: string, id: string) => void; showPerson?: boolean }) {
  const buys = rows.filter((r) => r.direction === "A").reduce((s, r) => s + Number(r.shares || 0) * Number(r.price || 0), 0);
  const sells = rows.filter((r) => r.direction === "D").reduce((s, r) => s + Number(r.shares || 0) * Number(r.price || 0), 0);
  return (
    <Panel title="Form 4 transactions" hint={`Acquired ${fmtMoney(buys)} · disposed ${fmtMoney(sells)}`}>
      <Table
        rows={rows}
        empty="No Form 4 transactions ingested"
        onRow={(r: Dict) => (showPerson && r.person_cik ? onOpenObject("person", r.person_cik) : r.cik ? onOpenObject("company", r.cik) : undefined)}
        columns={[
          { key: "date", label: "Date", render: (r: Dict) => <span className="font-mono text-[12px]">{fmtDate(r.tx_date)}</span> },
          ...(showPerson ? [{ key: "person", label: "Person", render: (r: Dict) => r.person ?? "—" }] : [{ key: "company", label: "Issuer", render: (r: Dict) => r.company ?? "—" }]),
          {
            key: "code",
            label: "Action",
            render: (r: Dict) => (
              <span title={TX_CODES[r.code] ?? r.code}>
                <Pill tone={r.direction === "A" ? "emerald" : "rose"}>{TX_CODES[r.code] ?? r.code}</Pill>
              </span>
            ),
          },
          { key: "sec", label: "Security", render: (r: Dict) => <span className="text-slate-400">{r.security}</span> },
          { key: "shares", label: "Shares", align: "right", render: (r: Dict) => fmtNum(r.shares) },
          { key: "price", label: "Price", align: "right", render: (r: Dict) => (Number(r.price) ? `$${Number(r.price).toFixed(2)}` : "—") },
          { key: "value", label: "Value", align: "right", render: (r: Dict) => fmtMoney(Number(r.shares || 0) * Number(r.price || 0)) },
        ]}
      />
    </Panel>
  );
}
