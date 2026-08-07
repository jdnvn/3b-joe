export type Variant = {
  id: string;
  label: string;
  available: boolean;
  price_cents: number;
  color_name: string;
  color_hex: string;
  ink_hex: string;
};

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price_cents: number;
  accent: string;
  garment: string;
  print_design: string;
  print_digest: string;
  variants: Variant[];
};

export type Catalogue = { products: Product[]; freeShippingThreshold: number };

export type OrderItem = {
  product_name: string;
  variant_label: string;
  quantity: number;
  unit_amount: number;
};

export type Order = {
  session_id: string;
  amount_total: number;
  currency: string;
  status: string;
  items: OrderItem[];
};

export const CART_KEY = "mono-supply-cart";

export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

function branchId() {
  return new URLSearchParams(window.location.search).get("branch");
}

export function branchQuery() {
  const branch = branchId();
  return branch ? `?branch=${encodeURIComponent(branch)}` : "";
}

export function withBranch(path: string, params: Record<string, string> = {}) {
  const branch = branchId();
  const search = new URLSearchParams(params);
  if (branch) search.set("branch", branch);
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export function readCart(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([key, value]) => {
        const count = Number(value);
        return Number.isInteger(count) && count > 0
          ? [[key, Math.min(count, 10)] as [string, number]]
          : [];
      }),
    );
  } catch {
    return {};
  }
}
