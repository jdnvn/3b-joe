import { useCallback, useEffect, useState } from "react";

type Item = { product_name: string; variant_label: string; quantity: number; unit_amount: number };

type Order = {
  session_id: string;
  email: string | null;
  customer_name: string | null;
  address: Record<string, string | null> | null;
  amount_total: number;
  currency: string;
  status: string;
  tracking: string | null;
  created_at: string;
  fulfilled_at: string | null;
  items: Item[];
};

type Stock = { id: string; label: string; sku: string; stock: number; product: string };

type Snapshot = {
  totals: { revenue: number; paid: number; awaiting: number };
  stock: Stock[];
  orders: Order[];
};

const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

function endpoint() {
  const branch = new URLSearchParams(window.location.search).get("branch");
  return branch ? `/store-admin-api?branch=${encodeURIComponent(branch)}` : "/store-admin-api";
}

function formatAddress(address: Record<string, string | null> | null) {
  if (!address) return "No address on file";
  return [address.line1, address.line2, address.city, address.state, address.postal_code, address.country]
    .filter(Boolean)
    .join(", ");
}

function OrderRow({
  order,
  onFulfil,
  busy,
}: {
  order: Order;
  onFulfil: (sessionId: string, tracking: string) => void;
  busy: boolean;
}) {
  const [tracking, setTracking] = useState("");
  const awaiting = order.status === "paid";

  return (
    <div className="border-2 border-ink bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-display text-sm uppercase">
            {order.customer_name ?? "Name withheld"}
            <span
              className={`ml-3 border-2 border-ink px-2 py-0.5 align-middle font-mono text-[10px] tracking-[0.18em] ${
                awaiting ? "bg-volt text-paper" : "bg-paper text-ink/60"
              }`}
            >
              {awaiting ? "TO SHIP" : "SHIPPED"}
            </span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink/55">{order.email ?? "no email"}</p>
          <p className="mt-1 font-mono text-[11px] text-ink/45">{formatAddress(order.address)}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-lg">{money(order.amount_total)}</p>
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-ink/45">
            {new Date(order.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      <ul className="mt-4 border-t border-ink/15 pt-3">
        {order.items.map((item, index) => (
          <li key={index} className="flex justify-between py-1 font-mono text-[12px]">
            <span>
              {item.quantity} × {item.product_name}
              <span className="text-ink/45"> · {item.variant_label}</span>
            </span>
            <span>{money(item.unit_amount * item.quantity)}</span>
          </li>
        ))}
      </ul>

      {awaiting ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            value={tracking}
            onChange={(event) => setTracking(event.target.value)}
            placeholder="Tracking number (optional)"
            className="flex-1 border-2 border-ink bg-white px-3 py-2 font-mono text-[12px] outline-none focus:border-volt"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => onFulfil(order.session_id, tracking)}
            className="hard-sm border-2 border-ink bg-ink px-4 py-2 font-display text-[11px] tracking-wider text-paper uppercase hover:bg-volt disabled:opacity-40"
          >
            Mark shipped
          </button>
        </div>
      ) : (
        <p className="mt-4 font-mono text-[11px] text-ink/50">
          Shipped {order.fulfilled_at ? new Date(order.fulfilled_at).toLocaleDateString() : ""}
          {order.tracking ? ` · ${order.tracking}` : ""}
        </p>
      )}
    </div>
  );
}

function StockRow({
  row,
  onSave,
  busy,
}: {
  row: Stock;
  onSave: (variantId: string, stock: number) => void;
  busy: boolean;
}) {
  const [value, setValue] = useState(String(row.stock));
  useEffect(() => setValue(String(row.stock)), [row.stock]);
  const dirty = value !== String(row.stock);

  return (
    <tr className="border-b border-ink/10">
      <td className="py-2 pr-4 text-[13px]">{row.product}</td>
      <td className="py-2 pr-4 font-mono text-[11px] tracking-[0.14em] uppercase text-ink/55">
        {row.label}
      </td>
      <td className="py-2 pr-4 font-mono text-[10px] text-ink/35">{row.sku}</td>
      <td className="py-2 pr-2">
        <input
          value={value}
          inputMode="numeric"
          onChange={(event) => setValue(event.target.value.replace(/[^0-9]/g, ""))}
          className={`w-20 border-2 px-2 py-1 font-mono text-[12px] outline-none ${
            row.stock === 0 ? "border-volt bg-volt/10" : "border-ink bg-white"
          }`}
        />
      </td>
      <td className="py-2">
        <button
          type="button"
          disabled={!dirty || busy || value === ""}
          onClick={() => onSave(row.id, Number(value))}
          className="border-2 border-ink px-3 py-1 font-mono text-[10px] tracking-[0.16em] uppercase disabled:opacity-25 hover:bg-ink hover:text-paper"
        >
          Save
        </button>
      </td>
    </tr>
  );
}

export default function App() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"orders" | "stock">("orders");

  const load = useCallback(async () => {
    try {
      const response = await fetch(endpoint());
      if (!response.ok) throw new Error(`Admin API returned ${response.status}`);
      setData((await response.json()) as Snapshot);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the dashboard");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(endpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as Snapshot & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "That action failed");
      setData(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That action failed");
    } finally {
      setBusy(false);
    }
  };

  const awaiting = data?.orders.filter((order) => order.status === "paid") ?? [];
  const shipped = data?.orders.filter((order) => order.status !== "paid") ?? [];
  const lowStock = data?.stock.filter((row) => row.stock <= 5).length ?? 0;

  return (
    <div className="min-h-screen">
      <title>Store admin — Monospace Supply Co.</title>

      <header className="border-b-2 border-ink bg-ink">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="font-display text-lg uppercase text-paper">Store admin</p>
            <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-paper/45">
              Monospace Supply Co.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="border-2 border-paper px-4 py-2 font-mono text-[11px] tracking-[0.2em] uppercase text-paper hover:bg-paper hover:text-ink"
          >
            Refresh
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ["Revenue", data ? money(data.totals.revenue) : "—"],
            ["Orders", data ? String(data.totals.paid) : "—"],
            ["Awaiting shipment", data ? String(data.totals.awaiting) : "—"],
          ].map(([label, value]) => (
            <div key={label} className="hard border-2 border-ink bg-white p-5">
              <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-ink/45">{label}</p>
              <p className="mt-2 font-display text-3xl">{value}</p>
            </div>
          ))}
        </div>

        {error && (
          <p className="mt-6 border-2 border-volt bg-volt/10 p-4 font-mono text-[12px]">{error}</p>
        )}

        <div className="mt-10 flex gap-2 border-b-2 border-ink">
          {(
            [
              ["orders", `Orders (${awaiting.length} to ship)`],
              ["stock", `Stock${lowStock > 0 ? ` (${lowStock} low)` : ""}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`-mb-0.5 border-2 border-b-0 border-ink px-4 py-2 font-mono text-[11px] tracking-[0.18em] uppercase ${
                tab === key ? "bg-ink text-paper" : "bg-paper hover:bg-ink/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "orders" && (
          <div className="mt-8 space-y-5">
            {!data && <p className="text-sm text-ink/45">Loading orders…</p>}
            {data && data.orders.length === 0 && (
              <p className="border-2 border-ink bg-white p-6 text-sm leading-relaxed">
                No orders yet. Paid orders appear here automatically once Stripe delivers the
                <code className="mx-1 font-mono text-[12px]">checkout.session.completed</code>
                webhook.
              </p>
            )}
            {awaiting.map((order) => (
              <OrderRow
                key={order.session_id}
                order={order}
                busy={busy}
                onFulfil={(sessionId, tracking) => void act({ action: "fulfil", sessionId, tracking })}
              />
            ))}
            {shipped.length > 0 && (
              <>
                <p className="pt-4 font-mono text-[10px] tracking-[0.28em] uppercase text-ink/40">
                  Shipped
                </p>
                {shipped.map((order) => (
                  <OrderRow key={order.session_id} order={order} busy={busy} onFulfil={() => {}} />
                ))}
              </>
            )}
          </div>
        )}

        {tab === "stock" && (
          <div className="mt-8 border-2 border-ink bg-white p-5">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b-2 border-ink">
                  <th className="pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45">
                    Product
                  </th>
                  <th className="pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45">
                    Variant
                  </th>
                  <th className="pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45">
                    SKU
                  </th>
                  <th className="pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45">
                    On hand
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(data?.stock ?? []).map((row) => (
                  <StockRow
                    key={row.id}
                    row={row}
                    busy={busy}
                    onSave={(variantId, stock) => void act({ action: "restock", variantId, stock })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
