import { useState, useEffect, useCallback, useRef } from "react";
import { Chess, Square } from "chess.js";
import { Button } from "./shadcn";
import { getPlayerId, getApiUrl, fetchJson } from "./utils";

const PIECES: Record<string, { char: string; className: string }> = {
  wp: { char: "♙", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  wn: { char: "♘", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  wb: { char: "♗", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  wr: { char: "♖", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  wq: { char: "♕", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  wk: { char: "♔", className: "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" },
  bp: { char: "♟", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
  bn: { char: "♞", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
  bb: { char: "♝", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
  br: { char: "♜", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
  bq: { char: "♛", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
  bk: { char: "♚", className: "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]" },
};

export default function ChessGame({ gameId, initialData }: { gameId: string; initialData: any }) {
  const playerId = getPlayerId();
  const [game, setGame] = useState<Chess>(new Chess(initialData?.fen || undefined));
  const [selected, setSelected] = useState<Square | null>(null);
  const [validMoves, setValidMoves] = useState<Square[]>([]);
  const [playerColor, setPlayerColor] = useState<"w" | "b" | null>(() => {
    if (initialData?.players?.w === playerId) return "w";
    if (initialData?.players?.b === playerId) return "b";
    return null;
  });
  const [status, setStatus] = useState<string>(() => {
    if (initialData?.status && initialData.status !== "active") {
      return initialData.status === "checkmate" ? `Checkmate! ${initialData.winner === "w" ? "White" : "Black"} wins!` : initialData.status;
    }
    return "";
  });
  const [copied, setCopied] = useState(false);
  const [gameData, setGameData] = useState<any>(initialData);
  const pollRef = useRef<number>();
  const claimingRef = useRef(false);
  // Track our last submitted FEN to prevent poll from reverting optimistic update
  const pendingFenRef = useRef<string | null>(null);

  const applyServerData = useCallback((data: any) => {
    // If we have a pending move and server hasn't caught up, skip
    if (pendingFenRef.current && data.fen !== pendingFenRef.current) return;
    pendingFenRef.current = null;

    setGameData(data);
    setGame(new Chess(data.fen));
    if (data.players) {
      if (data.players.w === playerId) setPlayerColor("w");
      else if (data.players.b === playerId) setPlayerColor("b");
    }
    if (data.status !== "active") {
      setStatus(data.status === "checkmate" ? `Checkmate! ${data.winner === "w" ? "White" : "Black"} wins!` : data.status);
    }
  }, [playerId]);

  const fetchGame = useCallback(async () => {
    const data = await fetchJson(getApiUrl({ game: gameId }));
    if (data) applyServerData(data);
  }, [gameId, applyServerData]);

  useEffect(() => {
    // Only start polling — skip initial fetch since we have initialData
    pollRef.current = window.setInterval(fetchGame, 2500);
    return () => clearInterval(pollRef.current);
  }, [fetchGame]);

  const claimColor = async (color: "w" | "b") => {
    if (claimingRef.current) return;
    claimingRef.current = true;
    const res = await fetch(getApiUrl({ game: gameId, action: "claim" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ color, playerId }),
    });
    if (res.ok) {
      setPlayerColor(color);
      const data = await res.json();
      applyServerData(data);
    } else {
      const other = color === "w" ? "b" : "w";
      const res2 = await fetch(getApiUrl({ game: gameId, action: "claim" }), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color: other, playerId }),
      });
      if (res2.ok) {
        setPlayerColor(other);
        const data = await res2.json();
        applyServerData(data);
      }
    }
    claimingRef.current = false;
  };

  useEffect(() => {
    if (!gameData || playerColor || claimingRef.current) return;
    const players = gameData.players || {};
    if (players.w && players.w !== playerId) claimColor("b");
    else if (players.b && players.b !== playerId) claimColor("w");
  }, [gameData, playerColor]);

  const handleSquareClick = async (sq: Square) => {
    if (!playerColor || game.turn() !== playerColor || status) return;
    if (selected) {
      const gameCopy = new Chess(game.fen());
      const move = gameCopy.move({ from: selected, to: sq, promotion: "q" });
      if (move) {
        const newFen = gameCopy.fen();
        // Optimistic update — lock polling until server confirms
        pendingFenRef.current = newFen;
        setGame(new Chess(newFen));
        setSelected(null);
        setValidMoves([]);

        let gameOver: string | undefined, winner: string | undefined;
        if (gameCopy.isCheckmate()) { gameOver = "checkmate"; winner = playerColor; }
        else if (gameCopy.isDraw()) { gameOver = "draw"; }
        else if (gameCopy.isStalemate()) { gameOver = "stalemate"; }

        const res = await fetch(getApiUrl({ game: gameId }), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from: selected, to: sq, fen: newFen, gameOver, winner }),
        });
        if (res.ok) {
          const data = await res.json();
          pendingFenRef.current = null;
          applyServerData(data);
        }

        if (gameOver) setStatus(gameOver === "checkmate" ? "Checkmate! You win!" : gameOver);
      } else {
        const moves = game.moves({ square: sq, verbose: true });
        if (moves.length > 0) { setSelected(sq); setValidMoves(moves.map(m => m.to as Square)); return; }
        setSelected(null); setValidMoves([]);
      }
    } else {
      const moves = game.moves({ square: sq, verbose: true });
      if (moves.length > 0) { setSelected(sq); setValidMoves(moves.map(m => m.to as Square)); }
    }
  };

  const board = game.board();
  const displayBoard = playerColor === "b" ? [...board].reverse().map(r => [...r].reverse()) : board;
  const files = playerColor === "b" ? "hgfedcba" : "abcdefgh";
  const ranks = playerColor === "b" ? "12345678" : "87654321";

  if (!playerColor && gameData) {
    const players = gameData.players || {};
    if ((players.w && players.w !== playerId) || (players.b && players.b !== playerId)) {
      return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Joining game...</p></div>;
    }
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-4 p-8">
          <h1 className="text-2xl font-bold text-foreground">Pick your color</h1>
          <p className="text-sm text-muted-foreground">You're the first one here — pick a side</p>
          <div className="flex gap-4 justify-center">
            <Button size="lg" onClick={() => claimColor("w")}>♔ White</Button>
            <Button size="lg" variant="outline" onClick={() => claimColor("b")}>♚ Black</Button>
          </div>
        </div>
      </div>
    );
  }
  if (!playerColor) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  const isMyTurn = game.turn() === playerColor;
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
      <div className="flex items-center gap-4">
        <div className={`text-sm font-medium px-3 py-1 rounded ${isMyTurn && !status ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
          {status || (isMyTurn ? "Your turn" : "Waiting for opponent...")}
        </div>
        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? "Copied!" : "Share link"}
        </Button>
      </div>
      <div className="grid grid-cols-8 border-2 border-foreground/20 rounded overflow-hidden shadow-lg">
        {displayBoard.map((row, ri) =>
          row.map((piece, fi) => {
            const sq = `${files[fi]}${ranks[ri]}` as Square;
            const isLight = (ri + fi) % 2 === 0;
            const isSelected = sq === selected;
            const isValid = validMoves.includes(sq);
            const pieceInfo = piece ? PIECES[piece.color + piece.type] : null;
            return (
              <div key={sq} onClick={() => handleSquareClick(sq)}
                className={`w-12 h-12 sm:w-16 sm:h-16 flex items-center justify-center text-3xl sm:text-4xl cursor-pointer select-none relative
                  ${isLight ? "bg-[#f0d9b5]" : "bg-[#b58863]"} ${isSelected ? "ring-4 ring-inset ring-yellow-400" : ""}`}>
                {pieceInfo && <span className={pieceInfo.className}>{pieceInfo.char}</span>}
                {isValid && <div className={`absolute ${piece ? "w-full h-full rounded-none border-4 border-yellow-400/60" : "w-4 h-4 rounded-full bg-black/20"}`} />}
              </div>
            );
          })
        )}
      </div>
      <p className="text-xs text-muted-foreground">Playing as {playerColor === "w" ? "White" : "Black"}</p>
    </div>
  );
}
