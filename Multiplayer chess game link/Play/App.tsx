import { useState, useEffect } from "react";
import ChessGame from "./ChessGame";
import Connect4 from "./Connect4";
import WordHunt from "./WordHunt";
import Battleship from "./Battleship";
import { getApiUrl, fetchJson } from "./utils";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game");
  const [gameType, setGameType] = useState<string | null>(null);

  useEffect(() => {
    if (!gameId) return;
    fetchJson(getApiUrl({ game: gameId })).then(data => {
      if (data) setGameType(data.type || "chess");
    });
  }, [gameId]);

  if (!gameId) return <div className="min-h-screen flex items-center justify-center text-foreground">No game ID</div>;
  if (!gameType) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  switch (gameType) {
    case "chess": return <ChessGame gameId={gameId} />;
    case "connect4": return <Connect4 gameId={gameId} />;
    case "anagrams": return <WordHunt gameId={gameId} />;
    case "battleship": return <Battleship gameId={gameId} />;
    default: return <div className="min-h-screen flex items-center justify-center text-foreground">Unknown game type</div>;
  }
}
