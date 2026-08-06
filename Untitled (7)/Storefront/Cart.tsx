import Motif from "./Motif";
import { money, type Product, type Variant } from "./store";

export type CartLine = { product: Product; variant: Variant; quantity: number };

export default function Cart({
  open,
  onClose,
  lines,
  subtotal,
  freeShippingThreshold,
  onQuantity,
  onCheckout,
  pending,
  error,
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  subtotal: number;
  freeShippingThreshold: number;
  onQuantity: (variantId: string, quantity: number) => void;
  onCheckout: () => void;
  pending: boolean;
  error: string | null;
}) {
  if (!open) return null;
  const remaining = freeShippingThreshold - subtotal;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close cart"
        onClick={onClose}
        className="flex-1 cursor-default bg-ink/40 backdrop-blur-[2px]"
      />
      <aside className="animate-in slide-in-from-right flex w-full max-w-md flex-col border-l-2 border-ink bg-paper duration-200">
        <header className="flex items-center justify-between border-b-2 border-ink px-6 py-5">
          <h2 className="font-display text-xl uppercase">Your cart</h2>
          <button
            type="button"
            onClick={onClose}
            className="border-2 border-ink px-3 py-1 font-mono text-[11px] uppercase hover:bg-ink hover:text-paper"
          >
            Close
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6">
          {lines.length === 0 ? (
            <p className="py-16 text-center text-sm text-ink/45">Nothing in here yet.</p>
          ) : (
            lines.map(({ product, variant, quantity }) => (
              <div key={variant.id} className="flex gap-4 border-b border-ink/15 py-5">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden border-2 border-ink bg-white">
                  <Motif motif={product.motif} accent={product.accent} />
                </div>
                <div className="flex-1">
                  <p className="font-display text-sm uppercase">{product.name}</p>
                  <p className="mt-1 font-mono text-[11px] tracking-[0.16em] uppercase text-ink/50">
                    {variant.label} · {money(product.price_cents)}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex items-center border-2 border-ink">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => onQuantity(variant.id, quantity - 1)}
                        className="px-2 py-0.5 hover:bg-ink hover:text-paper"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-mono text-xs">{quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={quantity >= Math.min(10, variant.stock)}
                        onClick={() => onQuantity(variant.id, quantity + 1)}
                        className="px-2 py-0.5 hover:bg-ink hover:text-paper disabled:opacity-25"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuantity(variant.id, 0)}
                      className="font-mono text-[10px] tracking-[0.2em] uppercase text-ink/45 underline underline-offset-4 hover:text-volt"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <span className="font-display text-sm">{money(product.price_cents * quantity)}</span>
              </div>
            ))
          )}
        </div>

        <footer className="border-t-2 border-ink px-6 py-5">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-[11px] tracking-[0.22em] uppercase text-ink/55">Subtotal</span>
            <span className="font-display text-2xl">{money(subtotal)}</span>
          </div>
          <p className="mt-2 font-mono text-[10px] leading-relaxed tracking-[0.14em] uppercase text-ink/45">
            {subtotal === 0
              ? "Shipping calculated at checkout"
              : remaining > 0
                ? `${money(remaining)} more for free standard shipping`
                : "Free standard shipping unlocked"}
          </p>
          {error && <p className="mt-3 font-mono text-[11px] leading-relaxed text-volt">{error}</p>}
          <button
            type="button"
            disabled={lines.length === 0 || pending}
            onClick={onCheckout}
            className="hard-sm mt-4 w-full border-2 border-ink bg-ink px-4 py-4 font-display text-sm tracking-wide text-paper uppercase transition hover:bg-volt disabled:cursor-not-allowed disabled:bg-ink/20 disabled:text-ink/40 disabled:shadow-none"
          >
            {pending ? "Opening Stripe…" : "Checkout"}
          </button>
          <p className="mt-3 text-center font-mono text-[10px] tracking-[0.14em] uppercase text-ink/40">
            Card details handled by Stripe
          </p>
        </footer>
      </aside>
    </div>
  );
}
