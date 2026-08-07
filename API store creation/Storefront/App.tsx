import { useCallback, useEffect, useMemo, useState } from "react";
import Cart, { type CartLine } from "./Cart";
import Confirmation from "./Confirmation";
import ProductCard from "./ProductCard";
import {
  CART_KEY,
  money,
  readCart,
  withBranch,
  type Catalogue,
  type Product,
  type Variant,
} from "./store";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("status") === "success") {
    return <Confirmation sessionId={params.get("session_id")} />;
  }
  return <Shop cancelled={params.get("status") === "cancelled"} />;
}

function Mark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4 9.5h16M4 14.5h16" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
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
    let abandoned = false;
    fetch(withBranch("/store-data"))
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Catalogue>;
      })
      .then((payload) => {
        if (!abandoned) setCatalogue(payload);
      })
      .catch(() => {
        if (!abandoned) setLoadError(true);
      });
    return () => {
      abandoned = true;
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
    const map = new Map<string, { product: Product; variant: Variant }>();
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

  const subtotal = lines.reduce((sum, line) => sum + line.variant.price_cents * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  const addToCart = (variantId: string) => {
    const entry = index.get(variantId);
    if (!entry) return;
    persist({ ...cart, [variantId]: Math.min((cart[variantId] ?? 0) + 1, 10) });
    setFlash(`${entry.product.name} · ${entry.variant.label}`);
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
      <title>Monospace Supply Co. — developer tees, printed to order</title>

      <header className="sticky top-0 z-30 border-b border-rule bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-8 py-5">
          <a href={withBranch("/store")} className="flex items-center gap-2.5">
            <Mark />
            <span className="text-[15px] font-medium">monospace</span>
          </a>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="font-mono text-[11px] text-muted transition hover:text-ink"
          >
            cart · {count}
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-8 pt-24 pb-16">
        <h1 className="max-w-2xl text-5xl leading-[1.05] font-medium tracking-[-0.03em] sm:text-6xl">
          Merch for people who ship
        </h1>
      </section>

      {cancelled && (
        <div className="border-y border-rule bg-card">
          <p className="mx-auto max-w-6xl px-8 py-3.5 font-mono text-[11px] text-muted">
            Checkout cancelled — nothing was charged, your cart is still here.
          </p>
        </div>
      )}

      <div className="border-y border-rule">
        <nav className="mx-auto flex max-w-6xl gap-7 px-8 py-4 font-mono text-[12px]">
          <span>all</span>
          <span className="text-muted">tees</span>
          <span className="text-muted">printed to order</span>
        </nav>
      </div>

      <main className="mx-auto max-w-6xl px-8 pt-16 pb-24">
        {loadError && (
          <p className="bg-card p-8 text-[14px] leading-relaxed">
            The catalogue could not be loaded. Reload the page — if it keeps failing, the store
            database may not be seeded yet.
          </p>
        )}

        {!catalogue && !loadError && (
          <div className="grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <div key={key} className="aspect-square animate-pulse bg-card" />
            ))}
          </div>
        )}

        {catalogue && (
          <div className="grid gap-x-8 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {catalogue.products.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={addToCart} />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto grid max-w-6xl gap-8 px-8 py-14 font-mono text-[11px] leading-relaxed text-muted sm:grid-cols-3">
          <div>
            <p className="text-ink">monospace supply co.</p>
          </div>
          <div>
            <p>Standard shipping {money(600)}</p>
            <p>Express {money(1600)}</p>
            <p>Free over {money(catalogue?.freeShippingThreshold ?? 7500)}</p>
          </div>
          <div>
            <p>Printed to order, 2–5 days</p>
            <p>Ships to 11 countries</p>
            <p>hello@monospace.supply</p>
          </div>
        </div>
      </footer>

      {flash && (
        <div className="animate-in fade-in slide-in-from-bottom-2 fixed bottom-8 left-1/2 z-40 -translate-x-1/2 border border-rule bg-card px-5 py-3 font-mono text-[11px]">
          added · {flash}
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
