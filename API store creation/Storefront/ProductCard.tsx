import { useState } from "react";
import Motif from "./Motif";
import { money, type Product } from "./store";

export default function ProductCard({
  product,
  onAdd,
}: {
  product: Product;
  onAdd: (variantId: string) => void;
}) {
  const available = product.variants.filter((variant) => variant.stock > 0);
  const [selected, setSelected] = useState(available[0]?.id ?? "");
  const soldOut = available.length === 0;

  return (
    <article className="hard flex flex-col border-2 border-ink bg-paper">
      <div className="relative aspect-4/3 overflow-hidden border-b-2 border-ink bg-white">
        <Motif motif={product.motif} accent={product.accent} />
        <div className="absolute inset-x-0 bottom-0 p-4">
          <span className="bg-ink px-2 py-1 font-mono text-[10px] tracking-[0.18em] uppercase text-paper">
            {product.tagline}
          </span>
        </div>
        {soldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-paper/85">
            <span className="border-2 border-ink px-4 py-2 font-display text-lg">SOLD OUT</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-display text-xl leading-tight uppercase">{product.name}</h3>
          <span className="font-display text-xl whitespace-nowrap">{money(product.price_cents)}</span>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-ink/70">{product.description}</p>

        <div className="mt-5 flex flex-wrap gap-2">
          {product.variants.map((variant) => {
            const disabled = variant.stock === 0;
            const active = variant.id === selected;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={disabled}
                onClick={() => setSelected(variant.id)}
                className={`border-2 border-ink px-3 py-1 font-mono text-[11px] tracking-[0.14em] uppercase transition ${
                  active ? "bg-ink text-paper" : "bg-paper hover:bg-ink/10"
                } ${disabled ? "cursor-not-allowed opacity-30 line-through" : ""}`}
              >
                {variant.label}
                {!disabled && variant.stock <= 5 && (
                  <span className={active ? "ml-2 text-white" : "ml-2 text-volt"}>{variant.stock}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1" />

        <button
          type="button"
          disabled={soldOut || !selected}
          onClick={() => onAdd(selected)}
          className="hard-sm mt-6 border-2 border-ink bg-volt px-4 py-3 font-display text-sm tracking-wide text-paper uppercase transition hover:bg-ink disabled:cursor-not-allowed disabled:bg-ink/20 disabled:text-ink/40 disabled:shadow-none"
        >
          {soldOut ? "Out of stock" : "Add to cart"}
        </button>
      </div>
    </article>
  );
}
