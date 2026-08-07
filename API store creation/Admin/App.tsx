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
  printful_order_id: string | null;
  printful_status: string | null;
  printful_error: string | null;
  printful_synced_at: string | null;
  items: Item[];
};

type CatalogueRow = {
  id: string;
  label: string;
  sku: string;
  available: number;
  price_cents: number;
  printful_variant_id: number | null;
  product: string;
};

type Snapshot = {
  totals: { revenue: number; paid: number; printing: number; failed: number };
  catalogue: CatalogueRow[];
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

function PrintfulBadge({ order }: { order: Order }) {
  const failed = !order.printful_order_id;
  const label = order.printful_order_id
    ? `PRINTFUL ${order.printful_status?.toUpperCase() ?? "SUBMITTED"}`
    : order.printful_status === "submitting"
      ? "RESUBMITTING"
      : "NOT AT PRINTER";

  return (
    <span
      className={`border-2 border-ink px-2 py-0.5 align-middle font-mono text-[10px] tracking-[0.18em] ${
        failed ? "bg-volt text-paper" : "bg-paper text-ink/60"
      }`}
    >
      {label}
    </span>
  );
}

function OrderCard({
  order,
  onAction,
  busy,
}: {
  order: Order;
  onAction: (payload: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const [tracking, setTracking] = useState("");
  const atPrinter = Boolean(order.printful_order_id);

  return (
    <div className="border-2 border-ink bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-display text-sm uppercase">
            {order.customer_name ?? "Name withheld"}
            <span className="ml-3">
              <PrintfulBadge order={order} />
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

      {atPrinter ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink/15 pt-3">
          <p className="font-mono text-[11px] text-ink/55">
            Printful order{" "}
            <a
              href={`https://www.printful.com/dashboard/order/${order.printful_order_id}`}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-volt"
            >
              #{order.printful_order_id}
            </a>
            {order.printful_synced_at
              ? ` · sent ${new Date(order.printful_synced_at).toLocaleString()}`
              : ""}
          </p>
          {order.status === "paid" ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={tracking}
                onChange={(event) => setTracking(event.target.value)}
                placeholder="Tracking number (optional)"
                className="border-2 border-ink bg-white px-3 py-1.5 font-mono text-[12px] outline-none focus:border-volt"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction({ action: "fulfil", sessionId: order.session_id, tracking })}
                className="border-2 border-ink px-3 py-1.5 font-mono text-[10px] tracking-[0.16em] uppercase hover:bg-ink hover:text-paper disabled:opacity-30"
              >
                Mark shipped
              </button>
            </div>
          ) : (
            <p className="font-mono text-[11px] text-ink/45">
              Shipped {order.fulfilled_at ? new Date(order.fulfilled_at).toLocaleDateString() : ""}
              {order.tracking ? ` · ${order.tracking}` : ""}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 border-t border-ink/15 pt-3">
          <p className="font-mono text-[11px] leading-relaxed text-volt">
            {order.printful_error ??
              "This paid order has not reached Printful. Nothing is being printed."}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction({ action: "resubmit", sessionId: order.session_id })}
            className="hard-sm mt-3 border-2 border-ink bg-ink px-4 py-2 font-display text-[11px] tracking-wider text-paper uppercase hover:bg-volt disabled:opacity-40"
          >
            Send to Printful again
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"orders" | "catalogue">("orders");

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
      if (payload.action === "resubmit") {
        // Fulfilment happens in a linked step, so the snapshot in this response predates it.
        setTimeout(() => void load(), 4000);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That action failed");
    } finally {
      setBusy(false);
    }
  };

  const needsAttention = data?.orders.filter((order) => !order.printful_order_id) ?? [];
  const printing = data?.orders.filter((order) => order.printful_order_id) ?? [];
  const off = data?.catalogue.filter((row) => !row.available).length ?? 0;

  return (
    <div className="min-h-screen">
      <title>Store admin — Monospace Supply Co.</title>

      <header className="border-b-2 border-ink bg-ink">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="font-display text-lg uppercase text-paper">Store admin</p>
            <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-paper/45">
              Monospace Supply Co. · fulfilled by Printful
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
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            ["Revenue", data ? money(data.totals.revenue) : "—"],
            ["Orders", data ? String(data.totals.paid) : "—"],
            ["At the printer", data ? String(data.totals.printing) : "—"],
            ["Not printed", data ? String(data.totals.failed) : "—"],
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
              [
                "orders",
                `Orders${needsAttention.length > 0 ? ` (${needsAttention.length} stuck)` : ""}`,
              ],
              ["catalogue", `Catalogue${off > 0 ? ` (${off} off)` : ""}`],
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
                webhook, and each one is sent straight to Printful for printing.
              </p>
            )}
            {needsAttention.length > 0 && (
              <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-volt">
                Needs attention
              </p>
            )}
            {needsAttention.map((order) => (
              <OrderCard key={order.session_id} order={order} busy={busy} onAction={act} />
            ))}
            {printing.length > 0 && (
              <>
                <p className="pt-4 font-mono text-[10px] tracking-[0.28em] uppercase text-ink/40">
                  With the printer
                </p>
                {printing.map((order) => (
                  <OrderCard key={order.session_id} order={order} busy={busy} onAction={act} />
                ))}
              </>
            )}
          </div>
        )}

        {tab === "catalogue" && (
          <div className="mt-8 border-2 border-ink bg-white p-5">
            <p className="mb-4 font-mono text-[11px] leading-relaxed text-ink/55">
              Nothing is held in stock — every shirt is printed when it is ordered. Switch a size off
              to stop selling it without touching the catalogue.
            </p>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b-2 border-ink">
                  {["Design", "Size", "SKU", "Printful variant", "Price", ""].map((heading) => (
                    <th
                      key={heading}
                      className="pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.catalogue ?? []).map((row) => (
                  <tr key={row.id} className="border-b border-ink/10">
                    <td className="py-2 pr-4 text-[13px]">{row.product}</td>
                    <td className="py-2 pr-4 font-mono text-[11px] tracking-[0.14em] uppercase text-ink/55">
                      {row.label}
                    </td>
                    <td className="py-2 pr-4 font-mono text-[10px] text-ink/35">{row.sku}</td>
                    <td className="py-2 pr-4 font-mono text-[11px] text-ink/55">
                      {row.printful_variant_id ?? "—"}
                    </td>
                    <td className="py-2 pr-4 font-mono text-[11px]">{money(row.price_cents)}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void act({
                            action: "availability",
                            variantId: row.id,
                            available: !row.available,
                          })
                        }
                        className={`border-2 border-ink px-3 py-1 font-mono text-[10px] tracking-[0.16em] uppercase disabled:opacity-25 ${
                          row.available ? "bg-paper hover:bg-ink hover:text-paper" : "bg-volt text-paper"
                        }`}
                      >
                        {row.available ? "On sale" : "Switched off"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
