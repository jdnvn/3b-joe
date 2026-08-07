import Shirt from "./Shirt";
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
        className="flex-1 cursor-default bg-ink/20"
      />
      <aside className="animate-in slide-in-from-right flex w-full max-w-md flex-col border-l border-rule bg-paper duration-200">
        <header className="flex items-center justify-between border-b border-rule px-8 py-5">
          <h2 className="text-[15px] font-medium">Cart</h2>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] text-muted transition hover:text-ink"
          >
            close
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-8">
          {lines.length === 0 ? (
            <p className="py-20 text-center font-mono text-[12px] text-muted">
              Nothing in here yet.
            </p>
          ) : (
            lines.map(({ product, variant, quantity }) => (
              <div key={variant.id} className="flex gap-4 border-b border-rule py-6">
                <div className="relative h-20 w-20 shrink-0 bg-card">
                  <Shirt
                    product={product}
                    color={variant.color_hex}
                    colorName={variant.color_name}
                    ink={variant.ink_hex}
                    compact
                  />
                </div>
                <div className="flex-1">
                  <p className="text-[14px] font-medium">{product.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    {variant.color_name} · {variant.label} · {money(variant.price_cents)}
                  </p>
                  <div className="mt-3 flex items-center gap-4">
                    <div className="flex items-center border border-rule font-mono text-[12px]">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => onQuantity(variant.id, quantity - 1)}
                        className="px-2.5 py-1 text-muted transition hover:text-ink"
                      >
                        −
                      </button>
                      <span className="w-7 text-center">{quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={quantity >= 10}
                        onClick={() => onQuantity(variant.id, quantity + 1)}
                        className="px-2.5 py-1 text-muted transition hover:text-ink disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuantity(variant.id, 0)}
                      className="font-mono text-[11px] text-muted underline underline-offset-4 transition hover:text-ink"
                    >
                      remove
                    </button>
                  </div>
                </div>
                <span className="font-mono text-[12px]">
                  {money(variant.price_cents * quantity)}
                </span>
              </div>
            ))
          )}
        </div>

        <footer className="border-t border-rule px-8 py-6">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-[11px] text-muted">Subtotal</span>
            <span className="text-[20px] font-medium">{money(subtotal)}</span>
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            {subtotal === 0
              ? "Shipping calculated at checkout"
              : remaining > 0
                ? `${money(remaining)} more for free standard shipping`
                : "Free standard shipping unlocked"}
          </p>
          {error && (
            <p className="mt-4 font-mono text-[11px] leading-relaxed text-accent">{error}</p>
          )}
          <button
            type="button"
            disabled={lines.length === 0 || pending}
            onClick={onCheckout}
            className="mt-6 w-full bg-ink py-3.5 font-mono text-[12px] text-paper transition hover:bg-accent disabled:bg-rule disabled:text-muted"
          >
            {pending ? "opening checkout…" : "checkout"}
          </button>
        </footer>
      </aside>
    </div>
  );
}
