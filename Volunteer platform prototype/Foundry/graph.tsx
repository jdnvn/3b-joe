import React from "react";
import { query, act, TYPE_COLORS, fmtMoney, type Dict } from "./api";
import { Button, Input, Panel, Pill, Spinner, TypeBadge, ErrorNote } from "./ui";

type GNode = { id: string; type: string; label: string; sub?: string | null; metric?: number | null };
type GEdge = { from: string; to: string; type: string; label: string; weight?: number };
type Sim = GNode & { x: number; y: number; vx: number; vy: number; pinned?: boolean };

const LINK_OPTIONS = [
  { id: "employs", label: "Officer / director" },
  { id: "holds", label: "13F ownership" },
  { id: "peer", label: "SIC peer" },
  { id: "filed", label: "Filings" },
];

export function GraphView({
  seeds,
  setSeeds,
  onOpenObject,
  cases,
  reloadCases,
}: {
  seeds: string[];
  setSeeds: (s: string[]) => void;
  onOpenObject: (type: string, id: string) => void;
  cases: Dict[];
  reloadCases: () => void;
}) {
  const [links, setLinks] = React.useState<string[]>(["employs", "holds", "peer"]);
  const [depth, setDepth] = React.useState(1);
  const [graph, setGraph] = React.useState<{ nodes: GNode[]; edges: GEdge[] }>({ nodes: [], edges: [] });
  const [sim, setSim] = React.useState<Sim[]>([]);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [pathFrom, setPathFrom] = React.useState<string>("");
  const [pathResult, setPathResult] = React.useState<Dict | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [candidates, setCandidates] = React.useState<Dict[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const simRef = React.useRef<Sim[]>([]);
  const edgesRef = React.useRef<GEdge[]>([]);
  const dragRef = React.useRef<{ id: string; dx: number; dy: number } | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);

  React.useEffect(() => {
    if (!seeds.length) {
      setGraph({ nodes: [], edges: [] });
      return;
    }
    setLoading(true);
    query<{ nodes: GNode[]; edges: GEdge[] }>("graph", { seed: seeds, depth, link: links })
      .then((g) => {
        setGraph(g);
        setError("");
      })
      .catch((e) => setError(String(e.message ?? e)))
      .finally(() => setLoading(false));
  }, [seeds.join("|"), depth, links.join("|")]);

  React.useEffect(() => {
    const existing = new Map(simRef.current.map((n) => [n.id, n]));
    const next: Sim[] = graph.nodes.map((n, i) => {
      const prev = existing.get(n.id);
      const angle = (i / Math.max(1, graph.nodes.length)) * Math.PI * 2;
      return prev ? { ...prev, ...n } : { ...n, x: 400 + Math.cos(angle) * 160 + Math.random() * 20, y: 280 + Math.sin(angle) * 140 + Math.random() * 20, vx: 0, vy: 0 };
    });
    simRef.current = next;
    edgesRef.current = graph.edges;
    setSim(next);
  }, [graph]);

  React.useEffect(() => {
    let frame = 0;
    let alpha = 1;
    const tick = () => {
      const nodes = simRef.current;
      const edges = edgesRef.current;
      if (nodes.length) {
        const index = new Map(nodes.map((n) => [n.id, n]));
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let d2 = dx * dx + dy * dy;
            if (d2 < 1) {
              dx = Math.random();
              dy = Math.random();
              d2 = 1;
            }
            const force = (2600 * alpha) / d2;
            const d = Math.sqrt(d2);
            a.vx -= (dx / d) * force;
            a.vy -= (dy / d) * force;
            b.vx += (dx / d) * force;
            b.vy += (dy / d) * force;
          }
        }
        for (const e of edges) {
          const a = index.get(e.from);
          const b = index.get(e.to);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const target = e.type === "peer" ? 150 : 110;
          const force = ((d - target) / d) * 0.06 * alpha;
          a.vx += dx * force;
          a.vy += dy * force;
          b.vx -= dx * force;
          b.vy -= dy * force;
        }
        for (const n of nodes) {
          n.vx += (400 - n.x) * 0.004 * alpha;
          n.vy += (280 - n.y) * 0.004 * alpha;
          if (dragRef.current?.id === n.id) {
            n.vx = 0;
            n.vy = 0;
            continue;
          }
          n.vx *= 0.82;
          n.vy *= 0.82;
          n.x = Math.max(30, Math.min(770, n.x + n.vx));
          n.y = Math.max(24, Math.min(536, n.y + n.vy));
        }
        alpha = Math.max(0.15, alpha * 0.995);
        setSim([...nodes]);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const toPoint = (evt: React.MouseEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return { x: ((evt.clientX - rect.left) / rect.width) * 800, y: ((evt.clientY - rect.top) / rect.height) * 560 };
  };

  const runSearch = async (term: string) => {
    setSearchTerm(term);
    if (term.trim().length < 2) {
      setCandidates([]);
      return;
    }
    const [companies, people] = await Promise.all([
      query<Dict>("search", { type: "company", q: term, limit: 6 }),
      query<Dict>("search", { type: "person", q: term, limit: 6 }),
    ]);
    setCandidates([
      ...companies.rows.map((r: Dict) => ({ key: `company:${r.cik}`, label: r.name, type: "company" })),
      ...people.rows.map((r: Dict) => ({ key: `person:${r.person_cik}`, label: r.name, type: "person" })),
    ]);
  };

  const selectedNode = sim.find((n) => n.id === selected);
  const neighbours = selected ? graph.edges.filter((e) => e.from === selected || e.to === selected) : [];
  const nodeIndex = new Map(sim.map((n) => [n.id, n]));
  const pathEdgeKeys = new Set((pathResult?.edges ?? []).map((e: GEdge) => `${e.from}|${e.to}`));

  return (
    <div className="grid gap-3 lg:grid-cols-[280px_1fr_260px]">
      <div className="space-y-3">
        <Panel title="Seeds" hint="Add objects to expand from">
          <Input value={searchTerm} placeholder="Search companies or people" onChange={(e) => runSearch(e.target.value)} />
          {candidates.length > 0 && (
            <ul className="mt-2 space-y-1">
              {candidates.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!seeds.includes(c.key)) setSeeds([...seeds, c.key]);
                      setSearchTerm("");
                      setCandidates([]);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[12px] text-slate-300 hover:bg-slate-800"
                  >
                    <span className="truncate">{c.label}</span>
                    <TypeBadge type={c.type} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-3 space-y-1">
            {seeds.map((s) => (
              <li key={s} className="flex items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1">
                <span className="truncate text-[12px] text-slate-300">{nodeIndex.get(s)?.label ?? s}</span>
                <Button tone="ghost" onClick={() => setSeeds(seeds.filter((x) => x !== s))}>
                  ×
                </Button>
              </li>
            ))}
            {!seeds.length && <li className="text-[12px] text-slate-500">No seeds yet — search above or send a selection from Object Explorer.</li>}
          </ul>
        </Panel>

        <Panel title="Link types">
          <div className="flex flex-wrap gap-1">
            {LINK_OPTIONS.map((l) => (
              <Button key={l.id} active={links.includes(l.id)} onClick={() => setLinks(links.includes(l.id) ? links.filter((x) => x !== l.id) : [...links, l.id])}>
                {l.label}
              </Button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Depth</span>
            {[1, 2, 3].map((d) => (
              <Button key={d} active={depth === d} onClick={() => setDepth(d)}>
                {d}
              </Button>
            ))}
          </div>
        </Panel>

        <Panel title="Path finding" hint="Shortest chain of relationships">
          <div className="space-y-2">
            <Button onClick={() => setPathFrom(selected ?? "")} disabled={!selected}>
              Set A from selection
            </Button>
            <div className="font-mono text-[11px] text-slate-400">A: {pathFrom ? (nodeIndex.get(pathFrom)?.label ?? pathFrom) : "—"}</div>
            <div className="font-mono text-[11px] text-slate-400">B: {selected ? (selectedNode?.label ?? selected) : "—"}</div>
            <Button
              tone="primary"
              disabled={!pathFrom || !selected || pathFrom === selected}
              onClick={async () => {
                const res = await query<Dict>("path", { from: pathFrom, to: selected });
                setPathResult(res);
                if (res.found) setSeeds(Array.from(new Set([...seeds, pathFrom, selected!])));
              }}
            >
              Find path
            </Button>
            {pathResult && (
              <div className="text-[12px] text-slate-400">
                {pathResult.found ? (
                  <ol className="space-y-0.5">
                    {pathResult.path.map((n: Dict, i: number) => (
                      <li key={n.id} className="truncate">
                        <span className="font-mono text-[10px] text-slate-600">{i + 1}.</span> {n.label}
                      </li>
                    ))}
                  </ol>
                ) : (
                  "No connection found within the ontology."
                )}
              </div>
            )}
          </div>
        </Panel>
      </div>

      <Panel
        title="Link analysis"
        hint={`${graph.nodes.length} objects · ${graph.edges.length} links`}
        right={
          <div className="flex gap-1">
            <Button onClick={() => setSeeds([])} disabled={!seeds.length}>
              Clear
            </Button>
          </div>
        }
      >
        {error && <ErrorNote error={error} />}
        {loading && <Spinner label="Expanding" />}
        <svg
          ref={svgRef}
          viewBox="0 0 800 560"
          className="h-[560px] w-full rounded bg-[radial-gradient(circle_at_50%_40%,#0b1220,#020617)]"
          onMouseMove={(e) => {
            const drag = dragRef.current;
            if (!drag) return;
            const p = toPoint(e);
            const node = simRef.current.find((n) => n.id === drag.id);
            if (node) {
              node.x = p.x - drag.dx;
              node.y = p.y - drag.dy;
            }
          }}
          onMouseUp={() => (dragRef.current = null)}
          onMouseLeave={() => (dragRef.current = null)}
        >
          {graph.edges.map((e, i) => {
            const a = nodeIndex.get(e.from);
            const b = nodeIndex.get(e.to);
            if (!a || !b) return null;
            const onPath = pathEdgeKeys.has(`${e.from}|${e.to}`) || pathEdgeKeys.has(`${e.to}|${e.from}`);
            const active = selected === e.from || selected === e.to;
            return (
              <g key={i}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={onPath ? "#fbbf24" : active ? "#38bdf8" : "#1e293b"}
                  strokeWidth={onPath ? 2 : active ? 1.4 : 0.8}
                  strokeDasharray={e.type === "peer" ? "3 3" : undefined}
                />
                {active && (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 3} fontSize={8} fill="#64748b" textAnchor="middle" fontFamily="ui-monospace">
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}
          {sim.map((n) => {
            const color = TYPE_COLORS[n.type] ?? "#94a3b8";
            const r = n.type === "company" ? 9 : n.type === "person" ? 6.5 : 7.5;
            const isSeed = seeds.includes(n.id);
            return (
              <g
                key={n.id}
                onMouseDown={(e) => {
                  const p = toPoint(e);
                  dragRef.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y };
                  setSelected(n.id);
                }}
                onDoubleClick={() => {
                  const [type, id] = [n.id.slice(0, n.id.indexOf(":")), n.id.slice(n.id.indexOf(":") + 1)];
                  if (!seeds.includes(n.id)) setSeeds([...seeds, n.id]);
                  onOpenObject(type, id);
                }}
                className="cursor-pointer"
              >
                <circle cx={n.x} cy={n.y} r={r + (selected === n.id ? 6 : isSeed ? 3 : 0)} fill={color} opacity={0.18} />
                <circle cx={n.x} cy={n.y} r={r} fill={color} stroke={selected === n.id ? "#f8fafc" : isSeed ? "#e2e8f0" : "#020617"} strokeWidth={selected === n.id ? 1.6 : 1} />
                <text x={n.x + r + 4} y={n.y + 3} fontSize={9} fill="#cbd5e1" fontFamily="ui-monospace">
                  {n.label.length > 26 ? `${n.label.slice(0, 26)}…` : n.label}
                </text>
              </g>
            );
          })}
          {!sim.length && !loading && (
            <text x={400} y={280} fontSize={12} fill="#475569" textAnchor="middle" fontFamily="ui-monospace">
              Add a seed object to build a link chart
            </text>
          )}
        </svg>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-slate-500">Drag to reposition · click to select · double-click to open the object view</p>
      </Panel>

      <Panel title="Selection">
        {!selectedNode && <p className="text-[12px] text-slate-500">Select a node to inspect its links and act on it.</p>}
        {selectedNode && (
          <div className="space-y-3">
            <div>
              <TypeBadge type={selectedNode.type} />
              <h3 className="mt-1 text-sm text-slate-100">{selectedNode.label}</h3>
              {selectedNode.sub && <p className="text-[12px] text-slate-500">{selectedNode.sub}</p>}
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                tone="primary"
                onClick={() => {
                  const [type, id] = [selectedNode.id.slice(0, selectedNode.id.indexOf(":")), selectedNode.id.slice(selectedNode.id.indexOf(":") + 1)];
                  onOpenObject(type, id);
                }}
              >
                Open object
              </Button>
              <Button onClick={() => !seeds.includes(selectedNode.id) && setSeeds([...seeds, selectedNode.id])}>Expand</Button>
            </div>
            {cases.length > 0 && (
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Add to investigation</span>
                <select
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[12px] text-slate-200"
                  defaultValue=""
                  onChange={async (e) => {
                    if (!e.target.value) return;
                    const [type, id] = [selectedNode.id.slice(0, selectedNode.id.indexOf(":")), selectedNode.id.slice(selectedNode.id.indexOf(":") + 1)];
                    await act("case.addObject", { caseId: e.target.value, objectType: type, objectId: id, role: "link chart" });
                    e.target.value = "";
                    reloadCases();
                  }}
                >
                  <option value="">Select case…</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div>
              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">Links ({neighbours.length})</div>
              <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                {neighbours.map((e, i) => {
                  const otherId = e.from === selectedNode.id ? e.to : e.from;
                  const other = nodeIndex.get(otherId);
                  return (
                    <li key={i} className="flex items-center justify-between gap-2 rounded border border-slate-800 px-2 py-1">
                      <button type="button" onClick={() => setSelected(otherId)} className="min-w-0 flex-1 truncate text-left text-[12px] text-slate-300 hover:text-cyan-200">
                        {other?.label ?? otherId}
                      </button>
                      <Pill>{e.type === "holds" && e.weight ? fmtMoney(e.weight) : e.label}</Pill>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
