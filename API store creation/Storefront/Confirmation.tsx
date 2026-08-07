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
    <div className="mx-auto max-w-2xl px-8 py-24">
      <title>Order confirmed — Monospace Supply Co.</title>

      <p className="font-mono text-[11px] text-muted">order confirmed</p>
      <h1 className="mt-5 text-5xl leading-[1.05] font-medium tracking-[-0.03em]">thank you</h1>
      <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted">
        Your shirt goes to the printer straight away — it is made to order, then posted directly to
        you.
      </p>

      <div className="mt-14 border-t border-rule pt-8">
        {state === "loading" && (
          <p className="font-mono text-[12px] text-muted">Fetching your order…</p>
        )}
        {state === "pending" && (
          <p className="text-[14px] leading-relaxed text-muted">
            Your order is confirmed. The item summary is still syncing — your receipt has the full
            details.
          </p>
        )}
        {state === "ready" && order && (
          <>
            <p className="font-mono text-[11px] text-muted">Order {order.session_id.slice(-12)}</p>
            <ul className="mt-6">
              {order.items.map((item, index) => (
                <li
                  key={index}
                  className="flex items-baseline justify-between gap-4 border-b border-rule py-4"
                >
                  <span className="text-[14px]">
                    {item.product_name}
                    <span className="text-muted">
                      {" "}
                      · {item.variant_label} × {item.quantity}
                    </span>
                  </span>
                  <span className="font-mono text-[12px]">
                    {money(item.unit_amount * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex items-baseline justify-between">
              <span className="font-mono text-[11px] text-muted">Total paid</span>
              <span className="text-[20px] font-medium">{money(order.amount_total)}</span>
            </div>
          </>
        )}
      </div>

      <a
        href={`/store${branchQuery()}`}
        className="mt-12 inline-block font-mono text-[12px] text-accent underline decoration-accent/30 underline-offset-4 transition hover:decoration-accent"
      >
        back to the shop
      </a>
    </div>
  );
}
