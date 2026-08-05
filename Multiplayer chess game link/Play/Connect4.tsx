import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "./shadcn";
import { getPlayerId, getApiUrl, fetchJson } from "./utils";

export default function Connect4({ gameId, initialData }: { gameId: string; initialData: any }) {
  const playerId = getPlayerId();
  const [gameData, setGameData] = useState<any>(initialData);
  const [playerColor, setPlayerColor] = useState<"r" | "y" | null>(null);
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<number>();
  const claimingRef = useRef(false);
  const pendingMoveRef = useRef(false);

  const updateStatus = useCallback((data: any) => {
    if (data.status === "win") {
      const iWon = (data.players?.r === playerId && data.winner === "r") || (data.players?.y === playerId && data.winner === "y");
      setStatus(iWon ? "You win!" : "Opponent wins!");
    } else if (data.status === "draw") {
      setStatus("Draw!");
    }
  }, [playerId]);

  const fetchGame = useCallback(async () => {
    if (pendingMoveRef.current) return;
    const data = await fetchJson(getApiUrl({ game: gameId }));
    if (!data) return;
    setGameData(data);
    if (data.players?.r === playerId) setPlayerColor("r");
    else if (data.players?.y === playerId) setPlayerColor("y");
    updateStatus(data);
  }, [gameId, playerId, updateStatus]);

  useEffect(() => {
    fetchGame();
    pollRef.current = window.setInterval(fetchGame, 2000);
    return () => clearInterval(pollRef.current);
  }, [fetchGame]);

  const claimColor = async (color: "r" | "y") => {
    if (claimingRef.current) return;
    claimingRef.current = true;
    const data = await fetchJson(getApiUrl({ game: gameId, action: "claim" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ color, playerId }),
    });
    if (data) { setPlayerColor(color); setGameData(data); }
    else {
      const other = color === "r" ? "y" : "r";
      const data2 = await fetchJson(getApiUrl({ game: gameId, action: "claim" }), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color: other, playerId }),
      });
      if (data2) { setPlayerColor(other); setGameData(data2); }
    }
    claimingRef.current = false;
  };

  useEffect(() => {
    if (!gameData || playerColor || claimingRef.current) return;
    const p = gameData.players || {};
    if (p.r && p.r !== playerId) claimColor("y");
    else if (p.y && p.y !== playerId) claimColor("r");
  }, [gameData, playerColor]);

  const dropPiece = async (col: number) => {
    if (!playerColor || !gameData || gameData.turn !== playerColor || gameData.status !== "active") return;
    const newBoard = gameData.board.map((r: any[]) => [...r]);
    let row = -1;
    for (let r = 5; r >= 0; r--) {
      if (!newBoard[r][col]) { row = r; break; }
    }
    if (row === -1) return;
    newBoard[row][col] = playerColor;
    setGameData({ ...gameData, board: newBoard, turn: playerColor === "r" ? "y" : "r" });

    pendingMoveRef.current = true;
    try {
      const result = await fetchJson(getApiUrl({ game: gameId }), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ col, playerId }),
      });
      if (result) {
        setGameData(result);
        updateStatus(result);
      } else {
        // Move failed — revert by fetching server state
        const fresh = await fetchJson(getApiUrl({ game: gameId }));
        if (fresh) setGameData(fresh);
      }
    } finally {
      pendingMoveRef.current = false;
    }
  };

  if (!gameData) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  if (!playerColor) {
    const p = gameData.players || {};
    if (p.r || p.y) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Joining...</p></div>;
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-4 p-8">
          <h1 className="text-2xl font-bold text-foreground">Pick your color</h1>
          <div className="flex gap-4 justify-center">
            <Button size="lg" onClick={() => claimColor("r")}>🔴 Red</Button>
            <Button size="lg" variant="outline" onClick={() => claimColor("y")}>🟡 Yellow</Button>
          </div>
        </div>
      </div>
    );
  }

  const board = gameData.board;
  const isMyTurn = gameData.turn === playerColor && gameData.status === "active";

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
      <div className="flex items-center gap-4">
        <div className={`text-sm font-medium px-3 py-1 rounded ${isMyTurn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
          {status || (isMyTurn ? "Your turn — drop a piece" : "Waiting for opponent...")}
        </div>
        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? "Copied!" : "Share link"}
        </Button>
      </div>
      <div className="bg-blue-600 p-2 rounded-lg shadow-lg">
        <div className="grid grid-cols-7 gap-1">
          {board.map((row: any[], ri: number) =>
            row.map((cell: string | null, ci: number) => (
              <div
                key={`${ri}-${ci}`}
                onClick={() => dropPiece(ci)}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-900 flex items-center justify-center cursor-pointer"
              >
                {cell && (
                  <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full ${cell === "r" ? "bg-red-500" : "bg-yellow-400"}`} />
                )}
              </div>
            ))
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Playing as {playerColor === "r" ? "🔴 Red" : "🟡 Yellow"}</p>
    </div>
  );
}
