import { useState, useEffect, useCallback, useRef } from "react";
import { Chess, Square } from "chess.js";
import { Button } from "./shadcn";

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

function getPlayerId() {
  let id = localStorage.getItem("chess-player-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("chess-player-id", id);
  }
  return id;
}

function getApiUrl(params: Record<string, string>) {
  const branch = new URLSearchParams(window.location.search).get("branch");
  const search = new URLSearchParams(params);
  if (branch) search.set("branch", branch);
  return `/chess/api?${search.toString()}`;
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game");
  const playerId = getPlayerId();

  const [game, setGame] = useState<Chess>(new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [validMoves, setValidMoves] = useState<Square[]>([]);
  const [playerColor, setPlayerColor] = useState<"w" | "b" | null>(null);
  const [status, setStatus] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [gameData, setGameData] = useState<any>(null);
  const pollRef = useRef<number>();
  const claimingRef = useRef(false);

  const fetchGame = useCallback(async () => {
    if (!gameId) return;
    const res = await fetch(getApiUrl({ game: gameId }));
    const data = await res.json();
    setGameData(data);
    const g = new Chess(data.fen);
    setGame(g);

    if (data.players) {
      if (data.players.w === playerId) setPlayerColor("w");
      else if (data.players.b === playerId) setPlayerColor("b");
    }

    if (data.status !== "active") {
      setStatus(data.status === "checkmate" ? `Checkmate! ${data.winner === "w" ? "White" : "Black"} wins!` : data.status);
    }
  }, [gameId, playerId]);

  useEffect(() => {
    fetchGame();
    pollRef.current = window.setInterval(fetchGame, 2000);
    return () => clearInterval(pollRef.current);
  }, [fetchGame]);

  const claimColor = async (color: "w" | "b") => {
    if (claimingRef.current) return;
    claimingRef.current = true;
    const res = await fetch(getApiUrl({ game: gameId!, action: "claim" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ color, playerId }),
    });
    if (res.ok) {
      setPlayerColor(color);
      fetchGame();
    } else {
      const err = await res.json();
      if (err.error === "color taken") {
        // Try the other color
        const other = color === "w" ? "b" : "w";
        const res2 = await fetch(getApiUrl({ game: gameId!, action: "claim" }), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ color: other, playerId }),
        });
        if (res2.ok) {
          setPlayerColor(other);
          fetchGame();
        }
      }
    }
    claimingRef.current = false;
  };

  // Auto-assign: if one color is taken by someone else, auto-claim the other
  useEffect(() => {
    if (!gameData || playerColor || !gameId || claimingRef.current) return;
    const players = gameData.players || {};
    const whiteTakenByOther = players.w && players.w !== playerId;
    const blackTakenByOther = players.b && players.b !== playerId;
    if (whiteTakenByOther && !blackTakenByOther) {
      claimColor("b");
    } else if (blackTakenByOther && !whiteTakenByOther) {
      claimColor("w");
    }
  }, [gameData, playerColor, gameId]);

  const handleSquareClick = async (sq: Square) => {
    if (!playerColor || game.turn() !== playerColor || status) return;

    if (selected) {
      const gameCopy = new Chess(game.fen());
      const move = gameCopy.move({ from: selected, to: sq, promotion: "q" });
      if (move) {
        const newFen = gameCopy.fen();
        let gameOver: string | undefined;
        let winner: string | undefined;
        if (gameCopy.isCheckmate()) { gameOver = "checkmate"; winner = playerColor; }
        else if (gameCopy.isDraw()) { gameOver = "draw"; }
        else if (gameCopy.isStalemate()) { gameOver = "stalemate"; }

        await fetch(getApiUrl({ game: gameId! }), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from: selected, to: sq, fen: newFen, gameOver, winner }),
        });
        setGame(new Chess(newFen));
        if (gameOver) setStatus(gameOver === "checkmate" ? "Checkmate! You win!" : gameOver);
      } else {
        const moves = gameCopy.moves({ square: sq, verbose: true });
        if (moves.length > 0) {
          setSelected(sq);
          setValidMoves(moves.map(m => m.to as Square));
          return;
        }
      }
      setSelected(null);
      setValidMoves([]);
    } else {
      const moves = game.moves({ square: sq, verbose: true });
      if (moves.length > 0) {
        setSelected(sq);
        setValidMoves(moves.map(m => m.to as Square));
      }
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const board = game.board();
  const displayBoard = playerColor === "b" ? [...board].reverse().map(r => [...r].reverse()) : board;
  const files = playerColor === "b" ? "hgfedcba" : "abcdefgh";
  const ranks = playerColor === "b" ? "12345678" : "87654321";

  if (!gameId) return <div className="min-h-screen flex items-center justify-center text-foreground">No game ID</div>;

  // Only show picker if both colors are unclaimed (first player to join)
  if (!playerColor && gameData) {
    const players = gameData.players || {};
    const whiteTaken = players.w && players.w !== playerId;
    const blackTaken = players.b && players.b !== playerId;

    // If one is taken, auto-assign is happening — show loading
    if (whiteTaken || blackTaken) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center">
          <p className="text-muted-foreground">Joining game...</p>
        </div>
      );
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

  if (!playerColor) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const isMyTurn = game.turn() === playerColor;

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
      <div className="flex items-center gap-4">
        <div className={`text-sm font-medium px-3 py-1 rounded ${isMyTurn && !status ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
          {status || (isMyTurn ? "Your turn" : "Waiting for opponent...")}
        </div>
        <Button variant="outline" size="sm" onClick={copyLink}>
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
              <div
                key={sq}
                onClick={() => handleSquareClick(sq)}
                className={`w-12 h-12 sm:w-16 sm:h-16 flex items-center justify-center text-3xl sm:text-4xl cursor-pointer select-none relative
                  ${isLight ? "bg-[#f0d9b5]" : "bg-[#b58863]"}
                  ${isSelected ? "ring-4 ring-inset ring-yellow-400" : ""}
                `}
              >
                {pieceInfo && <span className={pieceInfo.className}>{pieceInfo.char}</span>}
                {isValid && (
                  <div className={`absolute ${piece ? "w-full h-full rounded-none border-4 border-yellow-400/60" : "w-4 h-4 rounded-full bg-black/20"}`} />
                )}
              </div>
            );
          })
        )}
      </div>
      <p className="text-xs text-muted-foreground">Playing as {playerColor === "w" ? "White" : "Black"}</p>
    </div>
  );
}
