const base = (typeof window !== "undefined" && (window as any).__ROUTE_PATH__) || "";

export type Dict = Record<string, any>;

export async function query<T = Dict>(op: string, params: Dict = {}): Promise<T> {
  const sp = new URLSearchParams();
  sp.set("op", op);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((item) => item !== "" && sp.append(k, String(item)));
    else sp.set(k, String(v));
  }
  const res = await fetch(`${base}/api?${sp}`, { headers: { Accept: "application/json" } });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error((data as Dict).error ?? `HTTP ${res.status}`);
  return data as T;
}

export async function act(action: string, payload: Dict = {}): Promise<Dict> {
  const res = await fetch(`${base}/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error((data as Dict).error ?? `HTTP ${res.status}`);
  return data as Dict;
}

export const fmtMoney = (v: number | null | undefined) => {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
};

export const fmtNum = (v: number | null | undefined) => {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(v);
};

export const fmtDate = (v: string | null | undefined) => (v ? v.slice(0, 10) : "—");

export const TX_CODES: Record<string, string> = {
  P: "Open-market purchase",
  S: "Open-market sale",
  A: "Grant or award",
  D: "Disposition to issuer",
  F: "Tax withholding",
  M: "Option exercise",
  G: "Gift",
  C: "Conversion",
  X: "Option exercise",
  J: "Other",
};

export const TYPE_COLORS: Record<string, string> = {
  company: "#22d3ee",
  person: "#f59e0b",
  filing: "#a78bfa",
  institution: "#34d399",
  transaction: "#fb7185",
  case: "#e879f9",
};
