declare global { interface Window { __ROUTE_PATH__?: string } }

import { useEffect, useMemo, useState } from "react";

const api = (route: string, params = "") =>
  (window.__ROUTE_PATH__ ?? "/spending").replace(/\/spending$/, route) + params;

type Summary = {
  since: string;
  totals: { spent: number; transactions: number };
  byCategory: { category: string; spent: number; count: number }[];
  byMonth: { month: string; spent: number; inflow: number }[];
  topMerchants: { merchant: string; spent: number; count: number }[];
};
type Budget = { category: string; monthly_limit: number; spent: number };
type Recurring = {
  merchant: string;
  cadence: string;
  average_amount: number;
  occurrences: number;
  last_charged: string;
  estimated_monthly: number;
};
type Txn = {
  id: string;
  date: string;
  merchant: string;
  name: string;
  amount: number;
  category: string;
  pending: number;
};

const COLORS = [
  "#0ea5e9", "#f97316", "#10b981", "#8b5cf6", "#ef4444",
  "#eab308", "#14b8a6", "#ec4899", "#64748b", "#84cc16",
];
const fmt = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pretty = (c: string) =>
  c.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());

export default function App() {
  const [months, setMonths] = useState(6);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [insights, setInsights] = useState<string[] | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [s, b, r] = await Promise.all([
          fetch(api("/finance-api", `?resource=summary&months=${months}`)).then((r) => r.json()),
          fetch(api("/finance-api", "?resource=budgets")).then((r) => r.json()),
          fetch(api("/finance-api", "?resource=recurring&months=6")).then((r) => r.json()),
        ]);
        setSummary(s);
        setBudgets(b.budgets);
        setRecurring(r.recurring);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [months]);

  useEffect(() => {
    const q = selectedCategory ? `&category=${encodeURIComponent(selectedCategory)}` : "";
    fetch(api("/finance-api", `?resource=transactions&months=${months}${q}`))
      .then((r) => r.json())
      .then((d) => setTxns(d.transactions))
      .catch(() => {});
  }, [months, selectedCategory]);

  const loadInsights = async () => {
    setInsightsLoading(true);
    try {
      const d = await fetch(api("/insights-api")).then((r) => r.json());
      setInsights(d.insights);
    } catch (e) {
      setInsights(["Failed to load insights: " + e]);
    } finally {
      setInsightsLoading(false);
    }
  };

  const saveBudget = async (category: string, monthly_limit: number) => {
    await fetch(api("/finance-api", "?resource=budgets"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, monthly_limit }),
    });
    const b = await fetch(api("/finance-api", "?resource=budgets")).then((r) => r.json());
    setBudgets(b.budgets);
  };

  const maxMonth = useMemo(
    () => Math.max(1, ...(summary?.byMonth.map((m) => m.spent) ?? [])),
    [summary],
  );
  const totalCat = useMemo(
    () => (summary?.byCategory ?? []).reduce((a, c) => a + c.spent, 0) || 1,
    [summary],
  );

  if (error)
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center text-red-600">{error}</div>
    );
  if (!summary)
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center text-slate-500">
        Loading…
      </div>
    );

  const noData = summary.totals.transactions === 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <title>Spending dashboard</title>
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div>
          <h1 className="text-lg font-semibold">Spending dashboard</h1>
          <p className="text-xs text-slate-500">
            {fmt(summary.totals.spent ?? 0)} spent · {summary.totals.transactions} transactions
            since {summary.since}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="text-sm border border-slate-300 rounded-md px-2 py-1.5 bg-white"
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          >
            {[3, 6, 12, 24].map((m) => (
              <option key={m} value={m}>
                Last {m} months
              </option>
            ))}
          </select>
          <a
            href={api("/connect-bank")}
            className="text-sm bg-slate-900 text-white rounded-md px-3 py-1.5 hover:bg-slate-700"
          >
            Connect bank
          </a>
        </div>
      </header>

      {noData ? (
        <div className="max-w-lg mx-auto mt-24 bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h2 className="font-semibold text-lg mb-2">No transactions yet</h2>
          <p className="text-sm text-slate-500 mb-4">
            Connect a bank or credit card through Plaid. Transactions sync automatically every
            morning at 6:00.
          </p>
          <a
            href={api("/connect-bank")}
            className="inline-block bg-slate-900 text-white rounded-md px-4 py-2 text-sm"
          >
            Connect an account
          </a>
        </div>
      ) : (
        <main className="max-w-6xl mx-auto p-6 grid gap-6 lg:grid-cols-2">
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-semibold mb-4">Monthly spending</h2>
            <div className="flex items-end gap-2 h-44">
              {summary.byMonth.map((m) => (
                <div key={m.month} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-[10px] text-slate-500">{fmt(m.spent)}</span>
                  <div
                    className="w-full rounded-t bg-sky-500 transition-all"
                    style={{ height: `${(m.spent / maxMonth) * 100}%` }}
                    title={`${m.month}: ${fmt(m.spent)} out, ${fmt(m.inflow)} in`}
                  />
                  <span className="text-[10px] text-slate-400">{m.month.slice(2)}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-semibold mb-4">Where your money goes</h2>
            <div className="space-y-2">
              {summary.byCategory.slice(0, 10).map((c, i) => (
                <button
                  key={c.category}
                  onClick={() =>
                    setSelectedCategory(selectedCategory === c.category ? null : c.category)
                  }
                  className={`w-full text-left group ${selectedCategory === c.category ? "opacity-100" : selectedCategory ? "opacity-50" : ""}`}
                >
                  <div className="flex justify-between text-xs mb-0.5">
                    <span className="font-medium">{pretty(c.category)}</span>
                    <span className="text-slate-500">
                      {fmt(c.spent)} · {Math.round((c.spent / totalCat) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded bg-slate-100">
                    <div
                      className="h-2 rounded"
                      style={{
                        width: `${(c.spent / totalCat) * 100}%`,
                        background: COLORS[i % COLORS.length],
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-semibold mb-4">Budgets this month</h2>
            <div className="space-y-3">
              {budgets.map((b) => {
                const pct = Math.min(100, (b.spent / b.monthly_limit) * 100);
                const over = b.spent > b.monthly_limit;
                return (
                  <div key={b.category}>
                    <div className="flex justify-between text-xs mb-0.5">
                      <span className="font-medium">{pretty(b.category)}</span>
                      <span className={over ? "text-red-600 font-semibold" : "text-slate-500"}>
                        {fmt(b.spent)} / {fmt(b.monthly_limit)}
                        {over && " — over budget"}
                      </span>
                    </div>
                    <div className="h-2 rounded bg-slate-100">
                      <div
                        className={`h-2 rounded ${over ? "bg-red-500" : pct > 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {budgets.length === 0 && (
                <p className="text-sm text-slate-500">No budgets yet. Add one below.</p>
              )}
              <BudgetForm categories={summary.byCategory.map((c) => c.category)} onSave={saveBudget} />
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-semibold mb-4">Recurring & subscriptions</h2>
            {recurring.length === 0 ? (
              <p className="text-sm text-slate-500">No recurring charges detected yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="pb-2">Merchant</th>
                    <th className="pb-2">Cadence</th>
                    <th className="pb-2 text-right">Avg</th>
                    <th className="pb-2 text-right">Est. monthly</th>
                  </tr>
                </thead>
                <tbody>
                  {recurring.map((r) => (
                    <tr key={r.merchant} className="border-t border-slate-100">
                      <td className="py-1.5">{r.merchant}</td>
                      <td className="py-1.5 text-slate-500">{r.cadence}</td>
                      <td className="py-1.5 text-right">{fmt(r.average_amount)}</td>
                      <td className="py-1.5 text-right font-medium">{fmt(r.estimated_monthly)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">AI insights</h2>
              <button
                onClick={loadInsights}
                disabled={insightsLoading}
                className="text-sm bg-slate-900 text-white rounded-md px-3 py-1.5 disabled:opacity-50"
              >
                {insightsLoading ? "Analyzing…" : insights ? "Refresh" : "Analyze my spending"}
              </button>
            </div>
            {insights ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {insights.map((s, i) => (
                  <li key={i} className="text-sm bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {s}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">
                Get AI-generated insights on your last 3 months of spending.
              </p>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
            <h2 className="font-semibold mb-4">
              Transactions{selectedCategory ? ` — ${pretty(selectedCategory)}` : ""}
              {selectedCategory && (
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="ml-2 text-xs text-sky-600"
                >
                  clear filter
                </button>
              )}
            </h2>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-left text-xs text-slate-400">
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Merchant</th>
                    <th className="pb-2">Category</th>
                    <th className="pb-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {txns.map((t) => (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="py-1.5 text-slate-500 whitespace-nowrap">{t.date}</td>
                      <td className="py-1.5">
                        {t.merchant}
                        {t.pending ? <span className="ml-1 text-[10px] text-amber-600">pending</span> : null}
                      </td>
                      <td className="py-1.5 text-slate-500">{pretty(t.category)}</td>
                      <td
                        className={`py-1.5 text-right ${t.amount < 0 ? "text-emerald-600" : ""}`}
                      >
                        {t.amount < 0 ? "+" : ""}
                        {fmt(Math.abs(t.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}

function BudgetForm({
  categories,
  onSave,
}: {
  categories: string[];
  onSave: (category: string, limit: number) => Promise<void>;
}) {
  const [category, setCategory] = useState(categories[0] ?? "");
  const [limit, setLimit] = useState("");
  return (
    <form
      className="flex gap-2 pt-2 border-t border-slate-100"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!category || !limit) return;
        await onSave(category, Number(limit));
        setLimit("");
      }}
    >
      <select
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="text-xs border border-slate-300 rounded-md px-2 py-1.5 bg-white flex-1"
      >
        {categories.map((c) => (
          <option key={c} value={c}>
            {pretty(c)}
          </option>
        ))}
      </select>
      <input
        type="number"
        min="1"
        placeholder="Monthly limit"
        value={limit}
        onChange={(e) => setLimit(e.target.value)}
        className="text-xs border border-slate-300 rounded-md px-2 py-1.5 w-28"
      />
      <button className="text-xs bg-slate-900 text-white rounded-md px-3">Set</button>
    </form>
  );
}