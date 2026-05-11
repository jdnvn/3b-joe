import { useState, useEffect } from "react";
import ChessGame from "./ChessGame";
import Connect4 from "./Connect4";
import WordHunt from "./WordHunt";
import Battleship from "./Battleship";
import { getApiUrl, fetchJson } from "./utils";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game");
  const [initialData, setInitialData] = useState<any>(null);

  useEffect(() => {
    if (!gameId) return;
    fetchJson(getApiUrl({ game: gameId })).then(data => {
      if (data) setInitialData(data);
    });
  }, [gameId]);

  if (!gameId) return <div className="min-h-screen flex items-center justify-center text-foreground">No game ID</div>;
  if (!initialData) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  const gameType = initialData.type || "chess";
  switch (gameType) {
    case "chess": return <ChessGame gameId={gameId} initialData={initialData} />;
    case "connect4": return <Connect4 gameId={gameId} initialData={initialData} />;
    case "anagrams": return <WordHunt gameId={gameId} initialData={initialData} />;
    case "battleship": return <Battleship gameId={gameId} initialData={initialData} />;
    default: return <div className="min-h-screen flex items-center justify-center text-foreground">Unknown game type</div>;
  }
}
