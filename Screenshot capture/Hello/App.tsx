import { useState } from "react";

const PALETTES: { name: string; from: string; to: string; accent: string }[] = [
  { name: "Sunset", from: "#ff7e5f", to: "#feb47b", accent: "#b8412e" },
  { name: "Ocean", from: "#2193b0", to: "#6dd5ed", accent: "#0b5563" },
  { name: "Grape", from: "#7b2ff7", to: "#f107a3", accent: "#4a0d8f" },
  { name: "Forest", from: "#11998e", to: "#38ef7d", accent: "#0a5d4f" },
  { name: "Mono", from: "#232526", to: "#414345", accent: "#000000" },
];

export default function App() {
  const [palette, setPalette] = useState(PALETTES[2]);
  const [angle, setAngle] = useState(135);
  const [count, setCount] = useState(0);

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6 transition-all duration-500"
      style={{ background: `linear-gradient(${angle}deg, ${palette.from}, ${palette.to})` }}
    >
      <div className="bg-white/95 backdrop-blur rounded-3xl shadow-2xl px-8 py-10 w-full max-w-md">
        <h1 className="text-3xl font-black tracking-tight text-gray-900">Gradient Playground</h1>
        <p className="mt-1 text-gray-500">Pick a palette, tilt the angle, poke the counter.</p>

        <div className="mt-6 grid grid-cols-5 gap-2">
          {PALETTES.map((p) => (
            <button
              key={p.name}
              onClick={() => setPalette(p)}
              aria-label={p.name}
              className={`h-12 rounded-xl ring-2 transition ${
                palette.name === p.name ? "ring-gray-900 scale-105" : "ring-transparent"
              }`}
              style={{ background: `linear-gradient(135deg, ${p.from}, ${p.to})` }}
            />
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold text-gray-700">{palette.name}</p>

        <div className="mt-6">
          <label className="text-sm font-medium text-gray-700">Angle: {angle}°</label>
          <input
            type="range"
            min={0}
            max={360}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            className="w-full mt-1 accent-gray-900"
          />
        </div>

        <div className="mt-8 flex items-center justify-between">
          <button
            onClick={() => setCount((c) => c - 1)}
            className="h-10 w-10 rounded-full bg-gray-100 text-xl font-bold text-gray-700 hover:bg-gray-200"
          >
            −
          </button>
          <span
            className="text-4xl font-black tabular-nums"
            style={{ color: palette.accent }}
          >
            {count}
          </span>
          <button
            onClick={() => setCount((c) => c + 1)}
            className="h-10 w-10 rounded-full text-xl font-bold text-white"
            style={{ background: palette.accent }}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
