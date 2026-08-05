import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type Color, colors } from "./colors";
import { useColorMode } from "./useColorMode";
import { playShuffle, playStepSound, stepSoundBank } from "./sounds";

const tickerTimings = [40, 50, 70, 90, 120];
const tickerFrameCount = 5;

function shuffleColors(): Color[] {
  const shuffled = [...colors].sort(() => Math.random() - 0.5);
  const count = Math.floor(Math.random() * 4) + 1;
  return shuffled.slice(0, count);
}

type Weight = 200 | 400 | 600 | 800 | 1000;

const colorfulPaletteOptions = (
  weights: Weight[],
  restrictedColors?: Color[]
) => {
  const colorList = restrictedColors ?? colors;
  return colorList.flatMap((c) => weights.map((w) => `var(--${c}-${w})`));
};

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

const multiplier = 1103515245;
const increment = 12345;
const modulus = 0x7fffffff;

function seededRandom(seed: number) {
  return () => {
    seed = (seed * multiplier + increment) & modulus;
    return seed / modulus;
  };
}

type Ball = {
  cx: number;
  cy: number;
  r: number;
  color: string;
  tickerColors: string[];
  key: string;
  soundIndex: number;
  row: number;
  col: number;
};

type Square = {
  x: number;
  y: number;
  size: number;
  color: string;
  rippleColor: string;
  tickerColors: string[];
  key: string;
  adjacentCells: [number, number][];
};

type Ripple = {
  row: number;
  col: number;
  time: number;
};

const mutingOpacity = 0.15;
const badgeLabel = "WORDS TO WORKFLOWS";
const scrambleChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// Keyboard layout mapped to sound bank indices
const keyMap: Record<string, number> = {};
const keyRows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
let keyIndex = 0;
for (const row of keyRows) {
  for (const char of row) {
    keyMap[char] = keyIndex % stepSoundBank.length;
    keyIndex++;
  }
}

export default function App() {
  useColorMode();
  const containerRef = useRef<SVGSVGElement>(null);
  const [containerSize, setContainerSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [seed, setSeed] = useState(() => Math.random().toString());
  const [restrictedColors, setRestrictedColors] = useState(() =>
    shuffleColors()
  );
  const desaturateId = useId();
  const [tickerFrame, setTickerFrame] = useState(0);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const [scrambleTick, setScrambleTick] = useState(0);
  const [explosionProgress, setExplosionProgress] = useState(0); // 0 = none, 0→1 = expanding, 1→0 = settling
  // Indices of non-space characters, shuffled for random reveal order
  const revealOrder = useRef<number[]>([]);
  if (revealOrder.current.length === 0) {
    revealOrder.current = badgeLabel
      .split("")
      .map((ch, i) => (ch !== " " ? i : -1))
      .filter((i) => i !== -1)
      .sort(() => Math.random() - 0.5);
  }

  // Trailing focal positions at 3 speeds — cells pick one based on noise
  const mouseTarget = useRef({ x: 0.5, y: 0.5 });
  const focalLayers = useRef([
    { x: 0.5, y: 0.5 }, // fast
    { x: 0.5, y: 0.5 }, // medium
    { x: 0.5, y: 0.5 }, // slow
  ]);
  const [focalSnapshot, setFocalSnapshot] = useState(focalLayers.current);
  const animating = useRef(false);

  useEffect(() => {
    if (tickerFrame >= tickerFrameCount) return;

    const delay = tickerTimings[tickerFrame] ?? 100;
    const timeout = setTimeout(() => {
      setTickerFrame((f) => f + 1);
    }, delay);

    return () => clearTimeout(timeout);
  }, [tickerFrame]);

  // Animation loop: lerp focal positions toward cursor, re-render when they move
  useEffect(() => {
    let raf = 0;
    const lerpRates = [0.08, 0.04, 0.02]; // fast, medium, slow

    const tick = () => {
      const layers = focalLayers.current;
      const target = mouseTarget.current;
      let moved = false;

      for (let i = 0; i < 3; i++) {
        const layer = layers[i]!;
        const rate = lerpRates[i]!;
        const nx = layer.x + (target.x - layer.x) * rate;
        const ny = layer.y + (target.y - layer.y) * rate;
        if (
          Math.abs(nx - layer.x) > 0.0001 ||
          Math.abs(ny - layer.y) > 0.0001
        ) {
          moved = true;
        }
        layers[i] = { x: nx, y: ny };
      }

      if (moved) {
        setFocalSnapshot([...layers]);
        raf = requestAnimationFrame(tick);
      } else {
        animating.current = false;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouseTarget.current = {
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
      };
      if (!animating.current) {
        animating.current = true;
        raf = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Keyboard: letter keys play sounds, space shuffles
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.key === " ") {
        e.preventDefault();
        playShuffle();
        setSeed(Math.random().toString());
        setRestrictedColors(shuffleColors());
        setTickerFrame(0);
        return;
      }

      const soundIndex = keyMap[e.key.toLowerCase()];
      if (soundIndex !== undefined) {
        playStepSound(stepSoundBank[soundIndex]!);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Full reveal: explode cluster + sound flourish
  const hasTriggeredExplosion = useRef(false);
  useEffect(() => {
    if (
      revealOrder.current.length === 0 ||
      revealedSet.size < revealOrder.current.length ||
      hasTriggeredExplosion.current
    )
      return;
    hasTriggeredExplosion.current = true;

    // Sound flourish: play several notes in quick succession
    const notes = [0, 4, 8, 12, 16, 20].map(
      (i) => stepSoundBank[i % stepSoundBank.length]!
    );
    for (let i = 0; i < notes.length; i++) {
      setTimeout(() => playStepSound(notes[i]!), i * 80);
    }

    // Animate explosion: ramp up to 1, hold, then settle back
    let frame = 0;
    const totalFrames = 90;
    const peakFrame = 20;
    const raf = () => {
      frame++;
      if (frame <= peakFrame) {
        setExplosionProgress(frame / peakFrame);
      } else {
        const decay = (frame - peakFrame) / (totalFrames - peakFrame);
        setExplosionProgress(Math.max(0, 1 - decay));
      }
      if (frame < totalFrames) {
        requestAnimationFrame(raf);
      } else {
        setExplosionProgress(0);
      }
    };
    requestAnimationFrame(raf);
  }, [revealedSet]);

  // Scramble ticker for unrevealed characters
  useEffect(() => {
    if (revealedSet.size >= revealOrder.current.length) return;
    const interval = setInterval(() => setScrambleTick((t) => t + 1), 60);
    return () => clearInterval(interval);
  }, [revealedSet]);

  // Advance ripples
  useEffect(() => {
    if (ripples.length === 0) return;

    const frame = requestAnimationFrame(() => {
      const now = performance.now();
      setRipples((prev) => prev.filter((r) => now - r.time < 1000));
    });
    return () => cancelAnimationFrame(frame);
  }, [ripples]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const clickedCells = useRef(new Set<string>());

  const handleCircleClick = useCallback((ball: Ball, isKey: boolean) => {
    playStepSound(stepSoundBank[ball.soundIndex]!);
    setRipples((prev) => [
      ...prev,
      { row: ball.row, col: ball.col, time: performance.now() },
    ]);
    if (!isKey || clickedCells.current.has(ball.key)) return;
    clickedCells.current.add(ball.key);
    setRevealedSet((prev) => {
      const next = new Set(prev);
      const order = revealOrder.current;
      for (const idx of order) {
        if (!next.has(idx)) {
          next.add(idx);
          break;
        }
      }
      return next;
    });
  }, []);

  if (!containerSize || containerSize.width === 0) {
    return (
      <div style={pageStyle}>
        <title>Circle mesh</title>
        <svg
          ref={containerRef}
          width="100%"
          height="100%"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        />
      </div>
    );
  }

  const random = seededRandom(hashString(seed));
  const targetCircleSize = 100;
  const weights: Weight[] = [400, 600, 800];

  const perRowCount = Math.max(
    1,
    Math.round(containerSize.width / targetCircleSize)
  );
  const totalRows = Math.ceil(
    perRowCount * (containerSize.height / containerSize.width)
  );
  const totalCount = totalRows * perRowCount;

  const limitedPalette = colorfulPaletteOptions(weights, restrictedColors)
    .sort(() => random() - 0.5)
    .slice(0, totalCount);

  for (const w of weights) {
    if (!limitedPalette.some((c) => c.endsWith(`-${w})`))) {
      const color =
        restrictedColors[Math.floor(random() * restrictedColors.length)]!;
      limitedPalette[Math.floor(random() * limitedPalette.length)] =
        `var(--${color}-${w})`;
    }
  }

  const getColor = () => {
    const index = Math.floor(random() * limitedPalette.length);
    return limitedPalette[index]!;
  };

  const getTickerColors = () => {
    const result: string[] = [];
    for (let i = 0; i < tickerFrameCount; i++) {
      result.push(getColor());
    }
    return result;
  };

  const getDisplayColor = (finalColor: string, tickerColors: string[]) => {
    if (tickerFrame >= tickerFrameCount) return finalColor;
    return tickerColors[tickerFrame] ?? finalColor;
  };

  const viewBoxWidth = perRowCount;
  const ballDiameter = 1;
  const radius = ballDiameter / 2;
  const viewBoxHeight = totalRows;

  // Precompute per-cell noise offsets
  const noiseGrid: number[][] = [];
  for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
    const row: number[] = [];
    for (let colIndex = 0; colIndex < perRowCount; colIndex++) {
      row.push((random() - 0.5) * 3);
    }
    noiseGrid.push(row);
  }

  // Pre-generate a soft [200, 400] ripple color per cell
  const ripplePalette = colorfulPaletteOptions([200, 400], restrictedColors);
  const rippleColorGrid: string[][] = [];
  for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
    const row: string[] = [];
    for (let colIndex = 0; colIndex < perRowCount; colIndex++) {
      row.push(ripplePalette[Math.floor(random() * ripplePalette.length)]!);
    }
    rippleColorGrid.push(row);
  }

  // Distance-based muting with trailing focal layers
  const maxDist = Math.sqrt((perRowCount / 2) ** 2 + (totalRows / 2) ** 2);
  const totalChars = revealOrder.current.length;
  const revealProgress = totalChars > 0 ? revealedSet.size / totalChars : 0;
  const baseThreshold = maxDist * (0.08 + 0.2 * revealProgress);
  const muteThreshold = baseThreshold + explosionProgress * maxDist;

  // Each cell picks a focal layer based on its noise value for staggered transitions
  const getFocalPos = (row: number, col: number) => {
    const noise = noiseGrid[row]?.[col] ?? 0;
    const layerIndex = ((Math.abs(noise) * 1000) | 0) % 3;
    const layer = focalSnapshot[layerIndex]!;
    return {
      focalCol: layer.x * perRowCount,
      focalRow: (1 - layer.y) * totalRows,
    };
  };

  const now = performance.now();
  const isInRipple = (row: number, col: number) => {
    const noise = noiseGrid[row]?.[col] ?? 0;
    for (const ripple of ripples) {
      const elapsed = now - ripple.time;
      const rippleRadius = (elapsed / 1000) * 15;
      const dx = col - ripple.col;
      const dy = row - ripple.row;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inBand = dist < rippleRadius && dist > rippleRadius - 1.5;
      // Sparse + funky: use noise, distance, and angle to scatter
      const angle = Math.atan2(dy, dx);
      const funk = Math.sin(angle * 5 + dist * 2.3 + noise * 4);
      if (inBand && funk > 0.3) {
        return true;
      }
    }
    return false;
  };

  // "muted" = fully muted, "ripple" = in ripple zone (semi-muted), "colored" = in cluster
  type CellState = "muted" | "ripple" | "colored";
  const getCellState = (row: number, col: number): CellState => {
    const { focalCol, focalRow } = getFocalPos(row, col);
    const dx = col - focalCol;
    const dy = row - focalRow;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const noise = noiseGrid[row]?.[col] ?? 0;
    const muted = dist + noise > muteThreshold;

    if (!muted) return "colored";
    if (isInRipple(row, col)) return "ripple";
    return "muted";
  };

  // Build balls and squares with stable colors
  const balls: Ball[][] = [];
  const squares: Square[] = [];
  const squareVisuals = new Map<
    string,
    { color: string; tickerColors: string[]; rippleColor: string }
  >();

  const getSquareVisuals = (gridRow: number, gridCol: number) => {
    const key = `${gridRow}-${gridCol}`;
    if (!squareVisuals.has(key)) {
      squareVisuals.set(key, {
        color: getColor(),
        tickerColors: getTickerColors(),
        rippleColor:
          ripplePalette[Math.floor(random() * ripplePalette.length)]!,
      });
    }
    return squareVisuals.get(key)!;
  };

  for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
    const y = viewBoxHeight - (rowIndex + 0.5) * ballDiameter;
    const rowBalls: Ball[] = [];

    for (let colIndex = 0; colIndex < perRowCount; colIndex++) {
      const x = (colIndex + 0.5) * ballDiameter;
      const color = getColor();
      const tickerColors = getTickerColors();
      const hasTicker = random() < 0.5;
      const soundIndex =
        Math.floor(random() * stepSoundBank.length) % stepSoundBank.length;

      rowBalls.push({
        cx: x,
        cy: y,
        r: radius,
        color,
        tickerColors: hasTicker ? tickerColors : [],
        key: `${rowIndex}-${colIndex}`,
        soundIndex,
        row: rowIndex,
        col: colIndex,
      });
    }

    balls.push(rowBalls);
  }

  for (let rowIndex = 0; rowIndex < totalRows; rowIndex++) {
    for (let colIndex = 0; colIndex < perRowCount; colIndex++) {
      const ball = balls[rowIndex]![colIndex]!;
      const overlap = 0.01;

      const tl = getSquareVisuals(rowIndex + 1, colIndex);
      squares.push({
        x: ball.cx - radius - overlap,
        y: ball.cy - radius - overlap,
        size: radius + overlap * 2,
        color: tl.color,
        rippleColor: tl.rippleColor,
        tickerColors: tl.tickerColors,
        key: `${rowIndex}-${colIndex}-tl`,
        adjacentCells: [
          [rowIndex, colIndex],
          [rowIndex, colIndex - 1],
          [rowIndex + 1, colIndex],
          [rowIndex + 1, colIndex - 1],
        ],
      });

      const tr = getSquareVisuals(rowIndex + 1, colIndex + 1);
      squares.push({
        x: ball.cx - overlap,
        y: ball.cy - radius - overlap,
        size: radius + overlap * 2,
        color: tr.color,
        rippleColor: tr.rippleColor,
        tickerColors: tr.tickerColors,
        key: `${rowIndex}-${colIndex}-tr`,
        adjacentCells: [
          [rowIndex, colIndex],
          [rowIndex, colIndex + 1],
          [rowIndex + 1, colIndex],
          [rowIndex + 1, colIndex + 1],
        ],
      });

      const bl = getSquareVisuals(rowIndex, colIndex);
      squares.push({
        x: ball.cx - radius - overlap,
        y: ball.cy - overlap,
        size: radius + overlap * 2,
        color: bl.color,
        rippleColor: bl.rippleColor,
        tickerColors: bl.tickerColors,
        key: `${rowIndex}-${colIndex}-bl`,
        adjacentCells: [
          [rowIndex, colIndex],
          [rowIndex, colIndex - 1],
          [rowIndex - 1, colIndex],
          [rowIndex - 1, colIndex - 1],
        ],
      });

      const br = getSquareVisuals(rowIndex, colIndex + 1);
      squares.push({
        x: ball.cx - overlap,
        y: ball.cy - overlap,
        size: radius + overlap * 2,
        color: br.color,
        rippleColor: br.rippleColor,
        tickerColors: br.tickerColors,
        key: `${rowIndex}-${colIndex}-br`,
        adjacentCells: [
          [rowIndex, colIndex],
          [rowIndex, colIndex + 1],
          [rowIndex - 1, colIndex],
          [rowIndex - 1, colIndex + 1],
        ],
      });
    }
  }

  const getSquareState = (square: Square): CellState => {
    let hasRipple = false;
    for (const [r, c] of square.adjacentCells) {
      const state = getCellState(r, c);
      if (state === "muted") return "muted";
      if (state === "ripple") hasRipple = true;
    }
    return hasRipple ? "ripple" : "colored";
  };

  const flatBalls = balls.flat();

  // Assign key circles: pick from cells near center so they're likely in the cluster.
  const keyCellSet = new Set<string>();
  {
    const cx = viewBoxWidth / 2;
    const cy = viewBoxHeight / 2;
    const sorted = [...flatBalls].sort((a, b) => {
      const da = (a.cx - cx) ** 2 + (a.cy - cy) ** 2;
      const db = (b.cx - cx) ** 2 + (b.cy - cy) ** 2;
      return da - db;
    });
    // Take the inner ~40% of cells, then shuffle and pick from those
    const inner = sorted.slice(0, Math.ceil(sorted.length * 0.4));
    inner.sort(() => random() - 0.5);
    const needed = revealOrder.current.length;
    for (const ball of inner) {
      if (keyCellSet.size >= needed) break;
      keyCellSet.add(ball.key);
    }
  }

  // Radar ping: key circles light up when a ripple wave passes over them
  const isRadarPinged = (ball: Ball): boolean => {
    if (!keyCellSet.has(ball.key)) return false;
    if (clickedCells.current.has(ball.key)) return false;
    for (const ripple of ripples) {
      const elapsed = now - ripple.time;
      const rippleRadius = (elapsed / 1000) * 15;
      const dx = ball.col - ripple.col;
      const dy = ball.row - ripple.row;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < rippleRadius && dist > rippleRadius - 2) {
        return true;
      }
    }
    return false;
  };

  const badgeColor = "var(--surface-primary)";

  return (
    <div style={pageStyle}>
      <title>Circle mesh</title>
      <svg
        ref={containerRef}
        width="100%"
        height="100%"
        viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMax slice"
      >
        <defs>
          <filter id={desaturateId} colorInterpolationFilters="sRGB">
            <feColorMatrix
              in="SourceGraphic"
              type="saturate"
              values="0"
              result="gray"
            />
            <feFlood
              floodColor="var(--surface-primary)"
              floodOpacity="1"
              result="tint"
            />
            <feComposite
              in="gray"
              in2="tint"
              operator="arithmetic"
              k1="0"
              k2={mutingOpacity}
              k3={1 - mutingOpacity}
              k4="0"
              result="mixed"
            />
            <feComposite in="mixed" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>

        {/* Muted squares */}
        <g filter={`url(#${desaturateId})`}>
          {squares
            .filter((s) => getSquareState(s) === "muted")
            .map((square) => (
              <rect
                key={square.key}
                x={square.x}
                y={square.y}
                width={square.size}
                height={square.size}
                fill={getDisplayColor(square.color, square.tickerColors)}
              />
            ))}
        </g>

        {/* Ripple squares */}
        {squares
          .filter((s) => getSquareState(s) === "ripple")
          .map((square) => (
            <rect
              key={square.key}
              x={square.x}
              y={square.y}
              width={square.size}
              height={square.size}
              fill={square.rippleColor}
            />
          ))}

        {/* Colored squares */}
        {squares
          .filter((s) => getSquareState(s) === "colored")
          .map((square) => (
            <rect
              key={square.key}
              x={square.x}
              y={square.y}
              width={square.size}
              height={square.size}
              fill={getDisplayColor(square.color, square.tickerColors)}
            />
          ))}

        {/* Muted circles */}
        <g filter={`url(#${desaturateId})`}>
          {flatBalls
            .filter((b) => getCellState(b.row, b.col) === "muted")
            .map((ball) => (
              <circle
                key={ball.key}
                cx={ball.cx}
                cy={ball.cy}
                r={ball.r}
                fill={getDisplayColor(ball.color, ball.tickerColors)}
              />
            ))}
        </g>

        {/* Ripple circles */}
        {flatBalls
          .filter((b) => getCellState(b.row, b.col) === "ripple")
          .map((ball) => (
            <circle
              key={ball.key}
              cx={ball.cx}
              cy={ball.cy}
              r={ball.r}
              fill={rippleColorGrid[ball.row]?.[ball.col] ?? ball.color}
            />
          ))}

        {/* Colored circles — clickable */}
        {flatBalls
          .filter((b) => getCellState(b.row, b.col) === "colored")
          .map((ball) => {
            const isKey = keyCellSet.has(ball.key);
            return (
              <circle
                key={ball.key}
                cx={ball.cx}
                cy={ball.cy}
                r={ball.r}
                fill={getDisplayColor(ball.color, ball.tickerColors)}
                style={{ cursor: "pointer" }}
                onClick={() => handleCircleClick(ball, isKey)}
              />
            );
          })}

        {/* Radar-pinged key circles — rendered on top of everything */}
        {flatBalls
          .filter((b) => isRadarPinged(b))
          .map((ball) => (
            <circle
              key={`ping-${ball.key}`}
              cx={ball.cx}
              cy={ball.cy}
              r={ball.r}
              fill="var(--text-primary)"
              style={{ cursor: "pointer" }}
              onClick={() => handleCircleClick(ball, true)}
            />
          ))}
      </svg>
      {/* Badge */}
      <div style={badgeContainerStyle}>
        <div style={{ ...badgeStyle, background: badgeColor }}>
          <div style={badgeContentStyle}>
            <svg
              viewBox="0 0 16 16"
              width={24}
              height={24}
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M5.89913 0C4.00551 0 2.33122 1.22874 1.76451 3.03433L0.205994 7.99999L1.76451 12.9656C2.33122 14.7712 4.00551 16 5.89913 16H10.0973C11.9909 16 13.6652 14.7712 14.2319 12.9656L15.7904 7.99999L14.2319 3.03433C13.6652 1.22874 11.9909 0 10.0973 0H5.89913ZM10.0973 1.24817C11.4451 1.24817 12.6368 2.12273 13.0402 3.40788L13.4223 4.62531C12.6536 3.99076 11.6802 3.63361 10.6628 3.63353L5.32221 3.63339C4.31167 3.63347 3.34454 3.98584 2.5783 4.6124L2.95635 3.40788C3.35971 2.12273 4.55139 1.24817 5.89918 1.24817H10.0973ZM2.86659 6.09929L1.89617 7.37593H14.0888L13.1184 6.09944C12.5353 5.33231 11.6267 4.88177 10.6627 4.88169H5.29313C4.33997 4.89076 3.44385 5.33991 2.86659 6.09929ZM14.0868 8.62411L13.1183 9.89943C12.5352 10.6674 11.626 11.1185 10.6612 11.1184L5.32365 11.1183C4.35891 11.1183 3.44971 10.6673 2.86653 9.89929L1.89821 8.62411H14.0868ZM2.95627 12.5921C3.35963 13.8772 4.55133 14.7519 5.89911 14.7519H10.0972C11.445 14.7519 12.6367 13.8772 13.0401 12.5921L13.4225 11.3738C12.6534 12.0091 11.6793 12.3667 10.6611 12.3666L5.32374 12.3664C4.31237 12.3665 3.34445 12.0137 2.57783 11.3863L2.95627 12.5921Z"
                fill="var(--text-primary)"
              />
            </svg>
            <span style={badgeTextStyle}>
              {badgeLabel.split("").map((char, i) => {
                if (char === " ") return " ";
                if (revealedSet.has(i)) return char;
                return scrambleChars[
                  (scrambleTick + i * 7) % scrambleChars.length
                ];
              })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const pageStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  width: "100vw",
  height: "100vh",
  overflow: "hidden",
  background: "var(--surface-primary)",
};

const badgeContainerStyle: React.CSSProperties = {
  position: "absolute",
  bottom: 32,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 1,
  pointerEvents: "none",
  userSelect: "none",
};

const badgeStyle: React.CSSProperties = {
  position: "relative",
  padding: "12px 16px 12px 12px",
  borderRadius: 16,
  outline: "0.5px solid var(--border-alpha)",
  boxShadow: "var(--elevation-low)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const badgeContentStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
};

const badgeTextStyle: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontWeight: 450,
  fontSize: 11,
  lineHeight: "20px",
  letterSpacing: 0,
  color: "var(--text-primary)",
};
