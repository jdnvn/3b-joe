import { useMemo, useState } from "react";
import Shirt from "./Shirt";
import { money, type Product } from "./store";

export default function ProductCard({
  product,
  onAdd,
}: {
  product: Product;
  onAdd: (variantId: string) => void;
}) {
  const colors = useMemo(
    () =>
      Array.from(
        new Map(
          product.variants.map((variant) => [
            variant.color_name,
            { name: variant.color_name, hex: variant.color_hex, ink: variant.ink_hex },
          ]),
        ).values(),
      ),
    [product.variants],
  );
  const initialColor =
    colors.find((color) => color.hex.toLowerCase() === product.accent.toLowerCase())?.name ??
    colors[0]?.name ??
    "";
  const [color, setColor] = useState(initialColor);
  const [size, setSize] = useState("S");

  const chosen = product.variants.find(
    (variant) => variant.color_name === color && variant.label === size,
  );
  const selectedColor = colors.find((option) => option.name === color) ?? colors[0];
  const unavailable = !chosen?.available;

  return (
    <article className="reveal group flex flex-col">
      <div className="relative aspect-square overflow-hidden bg-card transition-all duration-300 ease-out group-hover:z-10 group-hover:scale-[1.055] group-hover:shadow-[0_18px_50px_rgba(20,19,15,0.14)]">
        <Shirt
          product={product}
          color={selectedColor?.hex}
          colorName={selectedColor?.name}
          ink={selectedColor?.ink}
        />
        <span className="absolute right-3 bottom-3 translate-y-1 font-mono text-[10px] text-muted opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          preview
        </span>
      </div>

      <h3 className="mt-6 text-[15px] leading-snug font-medium">{product.name}</h3>
      <p className="mt-1 text-[13px] text-muted">{product.tagline}</p>
      <p className="mt-3 text-[12px] leading-relaxed text-ink/65">{product.description}</p>

      <div className="mt-5">
        <p className="font-mono text-[10px] text-muted">color · {color}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {colors.map((option) => {
            const active = option.name === color;
            return (
              <button
                key={option.name}
                type="button"
                aria-label={option.name}
                title={option.name}
                onClick={() => setColor(option.name)}
                className={`h-5 w-5 rounded-full border transition hover:scale-110 ${
                  active ? "border-ink ring-2 ring-ink/15 ring-offset-2 ring-offset-paper" : "border-rule"
                }`}
                style={{ backgroundColor: option.hex }}
              />
            );
          })}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-1.5">
        {["S", "M", "L", "XL", "2XL"].map((label) => {
          const variant = product.variants.find(
            (candidate) => candidate.color_name === color && candidate.label === label,
          );
          const active = label === size;
          return (
            <button
              key={label}
              type="button"
              disabled={!variant?.available}
              onClick={() => setSize(label)}
              className={`min-w-9 border px-2 py-1 font-mono text-[10px] transition ${
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-rule text-muted hover:border-ink hover:text-ink"
              } ${variant?.available ? "" : "cursor-not-allowed line-through opacity-40"}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-rule pt-4 font-mono text-[11px] whitespace-nowrap">
        <span>{money(chosen?.price_cents ?? product.price_cents)}</span>
        <button
          type="button"
          disabled={unavailable || !chosen}
          onClick={() => chosen && onAdd(chosen.id)}
          className="text-accent underline decoration-accent/30 underline-offset-4 transition hover:decoration-accent disabled:text-muted disabled:no-underline"
        >
          {unavailable ? "unavailable" : "add to cart"}
        </button>
      </div>
    </article>
  );
}
