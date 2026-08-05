import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "./shadcn";
import { getPlayerId, getApiUrl, fetchJson } from "./utils";

const SHIPS = [
  { name: "Carrier", size: 5 },
  { name: "Battleship", size: 4 },
  { name: "Cruiser", size: 3 },
  { name: "Submarine", size: 3 },
  { name: "Destroyer", size: 2 },
];

export default function Battleship({ gameId, initialData }: { gameId: string; initialData: any }) {
  const playerId = getPlayerId();
  const [gameData, setGameData] = useState<any>(initialData);
  const [phase, setPhase] = useState<"setup" | "play" | "done">("setup");
  const [placedShips, setPlacedShips] = useState<{ cells: number[][] }[]>([]);
  const [currentShip, setCurrentShip] = useState(0);
  const [horizontal, setHorizontal] = useState(true);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");
  const pollRef = useRef<number>();

  const fetchGame = useCallback(async () => {
    const data = await fetchJson(getApiUrl({ game: gameId }));
   if (!data) return;
    
    setGameData(data);
    if (data.ships?.[playerId]) setPhase(data.phase === "play" ? "play" : data.status === "win" ? "done" : "play");
    else setPhase("setup");
    if (data.status === "win") {
      setPhase("done");
      setStatus(data.winner === playerId ? "You win!" : "You lost!");
    }
  }, [gameId, playerId]);

  useEffect(() => {
    fetchGame();
    pollRef.current = window.setInterval(fetchGame, 2000);
    return () => clearInterval(pollRef.current);
  }, [fetchGame]);

  const placeShip = (row: number, col: number) => {
    if (currentShip >= SHIPS.length) return;
    const ship = SHIPS[currentShip];
    const cells: number[][] = [];
    for (let i = 0; i < ship.size; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      if (r >= 10 || c >= 10) return; // out of bounds
      // Check overlap
      if (placedShips.some(s => s.cells.some(([sr, sc]) => sr === r && sc === c))) return;
      cells.push([r, c]);
    }
    setPlacedShips([...placedShips, { cells }]);
    setCurrentShip(currentShip + 1);
  };

  const submitSetup = async () => {
    await fetch(getApiUrl({ game: gameId, action: "setup" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, ships: placedShips }),
    });
    fetchGame();
  };

  const shoot = async (row: number, col: number) => {
    if (!gameData || gameData.turn !== playerId || gameData.status !== "active") return;
    const myShots = gameData.shots?.[playerId] || [];
    if (myShots.some((s: any) => s.row === row && s.col === col)) return;
    await fetch(getApiUrl({ game: gameId, action: "shoot" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId, row, col }),
    });
    fetchGame();
  };

  if (!gameData) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  // Setup phase
  if (phase === "setup" && !gameData.ships?.[playerId]) {
    const shipCells = new Set(placedShips.flatMap(s => s.cells.map(([r, c]) => `${r},${c}`)));
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
        <div className="flex items-center gap-4">
          <p className="text-sm font-medium text-foreground">
            {currentShip < SHIPS.length ? `Place: ${SHIPS[currentShip].name} (${SHIPS[currentShip].size})` : "All ships placed!"}
          </p>
          <Button variant="outline" size="sm" onClick={() => setHorizontal(!horizontal)}>
            {horizontal ? "Horizontal" : "Vertical"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            {copied ? "Copied!" : "Share link"}
          </Button>
        </div>
        <div className="grid grid-cols-10 gap-0.5">
          {Array(10).fill(null).map((_, r) =>
            Array(10).fill(null).map((_, c) => (
              <div
                key={`${r}-${c}`}
                onClick={() => placeShip(r, c)}
                className={`w-8 h-8 sm:w-9 sm:h-9 border border-blue-300 cursor-pointer ${shipCells.has(`${r},${c}`) ? "bg-gray-500" : "bg-blue-100 hover:bg-blue-200"}`}
              />
            ))
          )}
        </div>
        {currentShip >= SHIPS.length && <Button onClick={submitSetup}>Ready!</Button>}
      </div>
    );
  }

  // Waiting for opponent setup
  if (gameData.phase === "setup") {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
        <p className="text-muted-foreground">Waiting for opponent to place ships...</p>
        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? "Copied!" : "Share link"}
        </Button>
      </div>
    );
  }

  // Play phase
  const myShots = gameData.shots?.[playerId] || [];
  const opponentShots = gameData.shots?.[Object.keys(gameData.ships).find(id => id !== playerId) || ""] || [];
  const isMyTurn = gameData.turn === playerId && gameData.status === "active";
  const myShipCells = new Set((gameData.ships?.[playerId] || []).flatMap((s: any) => s.cells.map(([r, c]: number[]) => `${r},${c}`)));

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
      <div className={`text-sm font-medium px-3 py-1 rounded ${isMyTurn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
        {status || (isMyTurn ? "Your turn — fire!" : "Waiting for opponent...")}
      </div>
      <div className="flex gap-6 flex-wrap justify-center">
        <div>
          <p className="text-xs text-muted-foreground mb-1 text-center">Opponent's waters</p>
          <div className="grid grid-cols-10 gap-0.5">
            {Array(10).fill(null).map((_, r) =>
              Array(10).fill(null).map((_, c) => {
                const shot = myShots.find((s: any) => s.row === r && s.col === c);
                return (
                  <div
                    key={`${r}-${c}`}
                    onClick={() => shoot(r, c)}
                    className={`w-7 h-7 sm:w-8 sm:h-8 border border-blue-300 cursor-pointer flex items-center justify-center text-xs font-bold
                      ${shot ? (shot.hit ? "bg-red-400" : "bg-gray-300") : "bg-blue-100 hover:bg-blue-200"}`}
                  >
                    {shot && (shot.hit ? "✕" : "•")}
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-1 text-center">Your waters</p>
          <div className="grid grid-cols-10 gap-0.5">
            {Array(10).fill(null).map((_, r) =>
              Array(10).fill(null).map((_, c) => {
                const isShip = myShipCells.has(`${r},${c}`);
                const hit = opponentShots.find((s: any) => s.row === r && s.col === c);
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`w-7 h-7 sm:w-8 sm:h-8 border border-blue-300 flex items-center justify-center text-xs font-bold
                      ${hit ? (hit.hit ? "bg-red-400" : "bg-gray-300") : isShip ? "bg-gray-500" : "bg-blue-100"}`}
                  >
                    {hit && (hit.hit ? "✕" : "•")}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
