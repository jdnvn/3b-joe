import { useEffect, useState } from "react";
import { branchQuery, money, withBranch, type Order } from "./store";

export default function Confirmation({ sessionId }: { sessionId: string | null }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "pending">(
    sessionId ? "loading" : "pending",
  );

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      attempts += 1;
      try {
        const response = await fetch(withBranch("/store-data", { order: sessionId }));
        if (response.ok) {
          const payload = (await response.json()) as { order: Order };
          if (!cancelled) {
            setOrder(payload.order);
            setState("ready");
          }
          return;
        }
      } catch {
        // retried below — the webhook may not have landed yet
      }
      if (cancelled) return;
      if (attempts >= 6) {
        setState("pending");
        return;
      }
      timer = setTimeout(poll, 1500);
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId]);

  return (
    <div className="mx-auto max-w-2xl px-6 py-20">
      <title>Order confirmed — Monospace Supply Co.</title>
      <p className="font-mono text-[11px] tracking-[0.3em] uppercase text-volt">Payment received</p>
      <h1 className="mt-4 font-display text-5xl leading-none uppercase">Thank you</h1>
      <p className="mt-5 text-sm leading-relaxed text-ink/70">
        Your card has been charged and Stripe has emailed a receipt. We pack orders on weekday
        mornings — you'll hear from us again when yours ships.
      </p>

      <div className="hard mt-10 border-2 border-ink bg-white p-6">
        {state === "loading" && <p className="text-sm text-ink/50">Fetching your order…</p>}
        {state === "pending" && (
          <p className="text-sm leading-relaxed text-ink/60">
            The payment went through. This summary is still syncing from Stripe — the receipt in your
            inbox has the full details.
          </p>
        )}
        {state === "ready" && order && (
          <>
            <p className="font-mono text-[10px] tracking-[0.24em] uppercase text-ink/45">
              Order {order.session_id.slice(-12)}
            </p>
            <ul className="mt-4 divide-y divide-ink/10">
              {order.items.map((item, index) => (
                <li key={index} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-sm">
                    {item.product_name}
                    <span className="text-ink/45">
                      {" "}
                      · {item.variant_label} × {item.quantity}
                    </span>
                  </span>
                  <span className="font-display text-sm">
                    {money(item.unit_amount * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t-2 border-ink pt-4">
              <span className="font-mono text-[11px] tracking-[0.22em] uppercase text-ink/55">
                Total paid
              </span>
              <span className="font-display text-2xl">{money(order.amount_total)}</span>
            </div>
          </>
        )}
      </div>

      <a
        href={`/store${branchQuery()}`}
        className="hard-sm mt-10 inline-block border-2 border-ink bg-volt px-6 py-3 font-display text-xs tracking-widest text-paper uppercase hover:bg-ink"
      >
        Back to the shop
      </a>
    </div>
  );
}
