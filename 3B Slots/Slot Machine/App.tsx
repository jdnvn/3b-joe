import { useState, useRef, useEffect, useCallback } from "react"

// Symbols: 3, B, 🐝 are the hero symbols; others are fillers
const SYMBOLS = [
  { display: "3", type: "hero" },
  { display: "B", type: "hero" },
  { display: "🐝", type: "hero" },
  { display: "⬡", type: "filler" },
  { display: "✦", type: "filler" },
  { display: "◈", type: "filler" },
]

const REEL_COUNT = 3
const VISIBLE_ITEMS = 3
const ITEM_HEIGHT = 120
const SPIN_DURATION = 2000

function getRandomIndex() {
  // Weight hero symbols higher
  const r = Math.random()
  if (r < 0.2) return 0 // "3"
  if (r < 0.4) return 1 // "B"
  if (r < 0.6) return 2 // "🐝"
  return 3 + Math.floor(Math.random() * 3) // fillers
}

function SymbolDisplay({ symbol }: { symbol: typeof SYMBOLS[number] }) {
  if (symbol.display === "3") {
    return (
      <span
        className="font-black text-7xl select-none"
        style={{
          color: "#f59e0b",
          textShadow: "2px 3px 0px #b45309",
          WebkitTextStroke: "1.5px #b45309",
        }}
      >
        3
      </span>
    )
  }
  if (symbol.display === "B") {
    return (
      <span
        className="font-black text-7xl select-none"
        style={{
          color: "#1e1e1e",
          textShadow: "2px 3px 0px #555",
        }}
      >
        B
      </span>
    )
  }
  if (symbol.display === "🐝") {
    return <span className="text-6xl select-none">🐝</span>
  }
  // Fillers — subtle decorative symbols
  return (
    <span className="text-5xl select-none text-amber-300/70 dark:text-amber-700/70">
      {symbol.display}
    </span>
  )
}

function Reel({
  spinning,
  finalIndex,
  delay,
}: {
  spinning: boolean
  finalIndex: number
  delay: number
}) {
  const reelRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<typeof SYMBOLS>([])
  const [offset, setOffset] = useState(0)
  const animRef = useRef<number>(0)
  const startTime = useRef(0)

  useEffect(() => {
    const strip: typeof SYMBOLS = []
    for (let i = 0; i < 60; i++) {
      strip.push(SYMBOLS[i % SYMBOLS.length])
    }
    setItems(strip)
  }, [])

  useEffect(() => {
    if (!spinning) return
    const totalDistance = (40 + finalIndex) * ITEM_HEIGHT
    const duration = SPIN_DURATION + delay
    startTime.current = performance.now()
    const animate = (now: number) => {
      const elapsed = now - startTime.current
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setOffset(eased * totalDistance)
      if (progress < 1) animRef.current = requestAnimationFrame(animate)
    }
    animRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animRef.current)
  }, [spinning, finalIndex, delay])

  const visibleItems = items.length > 0 ? items : SYMBOLS.slice(0, 5)

  return (
    <div
      className="relative overflow-hidden rounded-xl border-2 border-amber-200 dark:border-amber-800 bg-gradient-to-b from-zinc-50 via-white to-zinc-50 dark:from-zinc-800 dark:via-zinc-900 dark:to-zinc-800"
      style={{ width: 120, height: ITEM_HEIGHT * VISIBLE_ITEMS }}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none z-10" />
      <div
        ref={reelRef}
        className="absolute left-0 right-0"
        style={{ top: -offset % (SYMBOLS.length * ITEM_HEIGHT) }}
      >
        {visibleItems.map((sym, i) => (
          <div key={i} className="flex items-center justify-center" style={{ height: ITEM_HEIGHT }}>
            <SymbolDisplay symbol={sym} />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between">
        <div className="h-px bg-amber-200/60 dark:bg-amber-700/40" style={{ marginTop: ITEM_HEIGHT }} />
        <div className="h-px bg-amber-200/60 dark:bg-amber-700/40" style={{ marginBottom: ITEM_HEIGHT }} />
      </div>
      <div
        className="absolute left-0 right-0 border-y-2 border-amber-400/50 bg-amber-400/5 pointer-events-none z-20"
        style={{ top: ITEM_HEIGHT, height: ITEM_HEIGHT }}
      />
    </div>
  )
}

function checkResult(indices: number[]): { message: string; isWin: boolean; isMega: boolean } {
  const syms = indices.map((i) => SYMBOLS[i].display)

  // 3 B 🐝 in order = MEGA JACKPOT
  if (syms[0] === "3" && syms[1] === "B" && syms[2] === "🐝") {
    return { message: "3 B 🐝 — MEGA JACKPOT!", isWin: true, isMega: true }
  }
  // B B B = JACKPOT
  if (syms.every((s) => s === "B")) {
    return { message: "B B B — JACKPOT!", isWin: true, isMega: true }
  }
  // 3 3 3
  if (syms.every((s) => s === "3")) {
    return { message: "3 3 3 — TRIPLE THREE!", isWin: true, isMega: true }
  }
  // 🐝🐝🐝
  if (syms.every((s) => s === "🐝")) {
    return { message: "🐝🐝🐝 — BEE SWARM!", isWin: true, isMega: true }
  }
  // Any triple
  if (syms.every((s) => s === syms[0])) {
    return { message: "Triple match!", isWin: true, isMega: false }
  }
  // Two hero symbols
  const heroCount = indices.filter((i) => SYMBOLS[i].type === "hero").length
  if (heroCount === 3) {
    return { message: "All heroes! Nice spin 🔥", isWin: true, isMega: false }
  }
  if (heroCount === 2) {
    return { message: "So close...", isWin: false, isMega: false }
  }
  return { message: "Spin again!", isWin: false, isMega: false }
}

export default function App() {
  const [spinning, setSpinning] = useState(false)
  const [reelResults, setReelResults] = useState([0, 1, 2]) // start showing 3 B 🐝
  const [result, setResult] = useState<{ message: string; isWin: boolean; isMega: boolean } | null>(null)
  const [wins, setWins] = useState(0)
  const [spins, setSpins] = useState(0)

  const spin = useCallback(() => {
    if (spinning) return
    setSpinning(true)
    setResult(null)

    const results = Array.from({ length: REEL_COUNT }, () => getRandomIndex())
    setReelResults(results)

    setTimeout(() => {
      setSpinning(false)
      setSpins((s) => s + 1)
      const res = checkResult(results)
      setResult(res)
      if (res.isWin) setWins((w) => w + 1)
    }, SPIN_DURATION + 600)
  }, [spinning])

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      {/* Logo */}
      <div className="mb-8 text-center">
        <div className="flex items-baseline justify-center gap-1">
          <span
            className="text-6xl font-black select-none"
            style={{ color: "#f59e0b", textShadow: "2px 3px 0px #b45309" }}
          >
            3
          </span>
          <span
            className="text-6xl font-black select-none"
            style={{ color: "#1e1e1e", textShadow: "2px 3px 0px #555" }}
          >
            B
          </span>
          <span className="text-4xl select-none ml-1">🐝</span>
        </div>
        <p className="text-muted-foreground text-xs font-semibold tracking-[0.35em] uppercase mt-1">
          S L O T S
        </p>
      </div>

      {/* Machine body */}
      <div className="bg-gradient-to-b from-zinc-100 via-zinc-50 to-zinc-100 dark:from-zinc-700 dark:via-zinc-800 dark:to-zinc-700 rounded-2xl p-6 shadow-2xl border border-zinc-200 dark:border-zinc-600">
        {/* Top accent bar */}
        <div className="flex items-center justify-center gap-1.5 mb-4">
          {Array.from({ length: 11 }).map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: i % 2 === 0 ? "#f59e0b" : "#1e1e1e",
                opacity: 0.6,
              }}
            />
          ))}
        </div>

        {/* Reels */}
        <div className="flex gap-3">
          {reelResults.map((res, i) => (
            <Reel key={i} spinning={spinning} finalIndex={res} delay={i * 200} />
          ))}
        </div>

        {/* Message */}
        <div className="h-12 flex items-center justify-center mt-4">
          {result && (
            <p
              className={`font-bold transition-opacity text-center ${
                result.isMega
                  ? "text-amber-500 text-xl animate-pulse"
                  : result.isWin
                  ? "text-green-500 text-lg"
                  : "text-muted-foreground text-base"
              }`}
            >
              {result.message}
            </p>
          )}
        </div>

        {/* Bottom accent bar */}
        <div className="flex items-center justify-center gap-1.5 mb-4">
          {Array.from({ length: 11 }).map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: i % 2 === 0 ? "#1e1e1e" : "#f59e0b",
                opacity: 0.6,
              }}
            />
          ))}
        </div>

        {/* Spin button */}
        <div className="flex justify-center">
          <button
            onClick={spin}
            disabled={spinning}
            className={`
              px-14 py-3.5 rounded-full font-bold text-lg tracking-wider uppercase
              transition-all duration-200 select-none
              ${spinning
                ? "bg-zinc-200 dark:bg-zinc-600 text-zinc-400 dark:text-zinc-500 cursor-not-allowed"
                : "bg-gradient-to-b from-amber-400 to-amber-500 text-white border-2 border-amber-500 shadow-lg hover:shadow-xl hover:from-amber-300 hover:to-amber-400 active:scale-95"
              }
            `}
          >
            {spinning ? "Spinning..." : "SPIN"}
          </button>
        </div>
      </div>

      {/* Pay table hint */}
      <div className="mt-6 text-center space-y-1">
        <div className="flex gap-6 justify-center text-sm text-muted-foreground">
          <span>Spins: <strong className="text-foreground">{spins}</strong></span>
          <span>Wins: <strong className="text-amber-500">{wins}</strong></span>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          <span className="font-semibold">3 B 🐝</span> in order = Mega Jackpot
        </p>
      </div>
    </div>
  )
}
