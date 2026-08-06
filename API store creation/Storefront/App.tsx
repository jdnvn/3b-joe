import { useCallback, useEffect, useMemo, useState } from "react";
import Cart, { type CartLine } from "./Cart";
import Confirmation from "./Confirmation";
import ProductCard from "./ProductCard";
import { CART_KEY, money, readCart, withBranch, type Catalogue, type Product } from "./store";

const TICKER = [
  "Free standard shipping over $75",
  "Ships worldwide from the UK",
  "Screen printed, never transferred",
  "Returns open for 30 days",
];

export default function App() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("status") === "success") {
    return <Confirmation sessionId={params.get("session_id")} />;
  }
  return <Shop cancelled={params.get("status") === "cancelled"} />;
}

function Shop({ cancelled }: { cancelled: boolean }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => setCart(readCart()), []);

  useEffect(() => {
    let cancelled = false;
    fetch(withBranch("/store-data"))
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Catalogue>;
      })
      .then((payload) => {
        if (!cancelled) setCatalogue(payload);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(timer);
  }, [flash]);

  const persist = useCallback((next: Record<string, number>) => {
    setCart(next);
    localStorage.setItem(CART_KEY, JSON.stringify(next));
  }, []);

  const index = useMemo(() => {
    const map = new Map<string, { product: Product; variant: { id: string; label: string; stock: number } }>();
    for (const product of catalogue?.products ?? []) {
      for (const variant of product.variants) map.set(variant.id, { product, variant });
    }
    return map;
  }, [catalogue]);

  const lines: CartLine[] = useMemo(
    () =>
      Object.entries(cart).flatMap(([variantId, quantity]) => {
        const entry = index.get(variantId);
        return entry ? [{ ...entry, quantity }] : [];
      }),
    [cart, index],
  );

  const subtotal = lines.reduce((sum, line) => sum + line.product.price_cents * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  const addToCart = (variantId: string) => {
    const entry = index.get(variantId);
    if (!entry) return;
    const ceiling = Math.min(10, entry.variant.stock);
    const next = { ...cart, [variantId]: Math.min((cart[variantId] ?? 0) + 1, ceiling) };
    persist(next);
    setFlash(`${entry.product.name} · ${entry.variant.label} added`);
  };

  const setQuantity = (variantId: string, quantity: number) => {
    const next = { ...cart };
    if (quantity <= 0) delete next[variantId];
    else next[variantId] = quantity;
    persist(next);
  };

  const checkout = async () => {
    setPending(true);
    setCheckoutError(null);
    try {
      const response = await fetch(withBranch("/store-checkout"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((line) => ({ variantId: line.variant.id, quantity: line.quantity })),
        }),
      });
      const payload = (await response.json()) as {
        url?: string;
        error?: string;
        unavailable?: { variantId: string; reason: string }[];
      };
      if (!response.ok || !payload.url) {
        const detail = payload.unavailable
          ?.map((item) => `${index.get(item.variantId)?.product.name ?? item.variantId}: ${item.reason}`)
          .join("; ");
        throw new Error(detail || payload.error || "Checkout is unavailable right now");
      }
      window.location.href = payload.url;
    } catch (cause) {
      setCheckoutError(cause instanceof Error ? cause.message : "Checkout is unavailable right now");
      setPending(false);
    }
  };

  return (
    <div className="min-h-screen">
      <title>Monospace Supply Co. — merch for people who ship</title>

      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <a href={withBranch("/store")} className="font-display text-lg leading-none uppercase">
            Monospace
            <span className="block text-[10px] tracking-[0.34em] text-ink/50">Supply Co.</span>
          </a>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="hard-sm border-2 border-ink bg-paper px-4 py-2 font-mono text-[11px] tracking-[0.2em] uppercase transition hover:bg-ink hover:text-paper"
          >
            Cart
            <span className="ml-2 inline-block min-w-5 border-l-2 border-current pl-2">{count}</span>
          </button>
        </div>
      </header>

      <div className="overflow-hidden border-b-2 border-ink bg-ink py-2">
        <div className="marquee flex w-max gap-10 pr-10">
          {[...TICKER, ...TICKER, ...TICKER, ...TICKER].map((item, position) => (
            <span
              key={position}
              className="font-mono text-[10px] tracking-[0.3em] whitespace-nowrap text-paper uppercase"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      <section className="border-b-2 border-ink">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-[1.4fr_1fr] md:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.3em] uppercase text-volt">
              Est. 2026 · Small batch
            </p>
            <h1 className="mt-5 font-display text-6xl leading-[0.86] uppercase sm:text-7xl lg:text-8xl">
              Merch for
              <br />
              people who
              <br />
              <span className="text-volt">ship</span>
            </h1>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-ink/70">
            Six things, made properly, printed in one ink. No seasonal drops, no logos the size of a
            dinner plate. When a size runs out it says so, because the stock count on this page is the
            real one.
          </p>
        </div>
      </section>

      {cancelled && (
        <div className="border-b-2 border-ink bg-volt/10">
          <p className="mx-auto max-w-6xl px-6 py-4 font-mono text-[11px] tracking-[0.2em] uppercase">
            Checkout cancelled — nothing was charged. Your cart is still here.
          </p>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-6 py-14">
        <div className="mb-8 flex items-baseline justify-between border-b-2 border-ink pb-3">
          <h2 className="font-display text-2xl uppercase">The whole range</h2>
          <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-ink/45">
            {catalogue ? `${catalogue.products.length} items` : "Loading"}
          </span>
        </div>

        {loadError && (
          <p className="border-2 border-ink bg-white p-6 text-sm">
            The catalogue could not be loaded. Reload the page — if it keeps failing, the store
            database may not be seeded yet.
          </p>
        )}

        {!catalogue && !loadError && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <div key={key} className="h-96 animate-pulse border-2 border-ink/20 bg-white/60" />
            ))}
          </div>
        )}

        {catalogue && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {catalogue.products.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={addToCart} />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t-2 border-ink bg-ink">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 text-paper sm:grid-cols-3">
          <div>
            <p className="font-display text-lg uppercase">Monospace Supply Co.</p>
            <p className="mt-3 font-mono text-[10px] leading-relaxed tracking-[0.18em] uppercase text-paper/50">
              Payments by Stripe. Card details never touch this site.
            </p>
          </div>
          <div className="font-mono text-[10px] leading-relaxed tracking-[0.18em] uppercase text-paper/60">
            <p>Standard shipping {money(600)}</p>
            <p>Express {money(1600)}</p>
            <p>Free over {money(catalogue?.freeShippingThreshold ?? 7500)}</p>
          </div>
          <div className="font-mono text-[10px] leading-relaxed tracking-[0.18em] uppercase text-paper/60">
            <p>30 day returns, unworn</p>
            <p>Ships to 11 countries</p>
            <p>hello@monospace.supply</p>
          </div>
        </div>
      </footer>

      {flash && (
        <div className="animate-in slide-in-from-bottom-2 fixed bottom-6 left-1/2 z-40 -translate-x-1/2 border-2 border-ink bg-volt px-5 py-3 font-mono text-[11px] tracking-[0.18em] text-paper uppercase shadow-[4px_4px_0_#0c0c0c]">
          {flash}
        </div>
      )}

      <Cart
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lines={lines}
        subtotal={subtotal}
        freeShippingThreshold={catalogue?.freeShippingThreshold ?? 7500}
        onQuantity={setQuantity}
        onCheckout={checkout}
        pending={pending}
        error={checkoutError}
      />
    </div>
  );
}
