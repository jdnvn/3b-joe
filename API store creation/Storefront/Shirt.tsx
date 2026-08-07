import { type Product } from "./store";

type Model = { url: string; top: number; width: number };

const MODELS: Model[] = [
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onman/front/05_bc3001_onman_front_basewhitebg.png?v=1753256383", top: 41.8, width: 42 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onwoman_2/front/05_bc3001_onwoman_front_base_whitebg.png?v=1753256383", top: 41.3, width: 39 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onman_2/front/05_bc3001_onman_front_base_whitebg.png?v=1753256383", top: 41.6, width: 41 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onwoman_3/front/05_bc3001_onwoman_front_base_whitebg.png?v=1753256383", top: 42, width: 39 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onman_3/front/05_bc3001_onman_3_front_base_whitebg.png?v=1753256383", top: 41.3, width: 41 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onwoman_4/front/05_bc3001_onwoman_front_base_whitebg.png?v=1753256383", top: 41.6, width: 39 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/mens4/front/05_bc3001_onman_4_front_base_whitebg.png?v=1753256383", top: 41.8, width: 41 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/womens5/front/05_BC3001_onwoman_front_base_whitebg.png?v=1753346787", top: 41.6, width: 39 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/mens_5/front/05_BC3001_man_front_base_whitebg.png?v=1753256383", top: 41.6, width: 41 },
  { url: "https://files.cdn.printful.com/m/57-bc3001/medium/onwoman_lifestyle_3/front/05_bc3001_onwoman_5_front_base.png?v=1753256383", top: 42.6, width: 38 },
];

const PRODUCT_ORDER = [
  "tee-forget-code-exists",
  "tee-read-the-code",
  "tee-dont-read-the-code",
  "tee-just-use-postgres",
  "tee-rewrite-rust",
  "tee-hello-world",
  "tee-meat-proxy",
  "tee-skip-permissions",
  "tee-agent-wrangler",
  "tee-agent-follow-up",
];

function modelFor(productId: string) {
  const index = PRODUCT_ORDER.indexOf(productId);
  return MODELS[index >= 0 ? index % MODELS.length : 0];
}

export default function Shirt({
  product,
  color,
  colorName,
  ink,
  compact = false,
}: {
  product: Product;
  color?: string;
  colorName?: string;
  ink?: string;
  compact?: boolean;
}) {
  const model = modelFor(product.id);
  const garment = color ?? product.accent;
  const phrase = product.name.toLowerCase();
  const fontSize = Math.min(1.7, (model.width * 0.62) / (phrase.length * 0.6));

  return (
    <div
      role="img"
      aria-label={`${phrase} printed on a ${colorName ?? "coloured"} t-shirt, worn by a model`}
      className="absolute inset-0 overflow-hidden bg-white"
    >
      <img
        src={model.url}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        style={{ backgroundColor: garment }}
        draggable={false}
      />
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        style={{
          opacity: 0.95,
        }}
      >
        <text
          x="50"
          y={model.top}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={ink ?? "#fffdf8"}
          fontFamily="'JetBrains Mono', 'Geist Mono', ui-monospace, monospace"
          fontWeight={800}
          fontSize={fontSize}
          letterSpacing="-0.02"
          transform={`rotate(-0.4 50 ${model.top})`}
        >
          {phrase}
        </text>
      </svg>
    </div>
  );
}
