import { useState, useEffect, useCallback, useRef } from "react";
import { Button, Input } from "./shadcn";
import { getPlayerId, getApiUrl, fetchJson } from "./utils";

export default function WordHunt({ gameId, initialData }: { gameId: string; initialData: any }) {
  const playerId = getPlayerId();
  const [gameData, setGameData] = useState<any>(initialData);
  const [word, setWord] = useState("");
  const [myWords, setMyWords] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(80);
  const [copied, setCopied] = useState(false);
  const [iFinished, setIFinished] = useState(false);
  const [startTime] = useState(Date.now());
  const pollRef = useRef<number>();
  const timerRef = useRef<number>();

  const fetchGame = useCallback(async () => {
    const data = await fetchJson(getApiUrl({ game: gameId }));
    if (!data) return;
    setGameData(data);
    if (data.words?.[playerId]) setMyWords(data.words[playerId]);
    if (data.finished?.[playerId]) setIFinished(true);
  }, [gameId, playerId]);

  useEffect(() => {
    fetchGame();
    pollRef.current = window.setInterval(fetchGame, 3000);
    return () => clearInterval(pollRef.current);
  }, [fetchGame]);

  // Client-side 80s timer
  useEffect(() => {
    if (iFinished) return;
    const update = () => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const left = Math.max(0, 80 - elapsed);
      setTimeLeft(left);
      if (left <= 0) {
        clearInterval(timerRef.current);
        finishGame();
      }
    };
    update();
    timerRef.current = window.setInterval(update, 1000);
    return () => clearInterval(timerRef.current);
  }, [iFinished, startTime]);

  const finishGame = async () => {
    if (iFinished) return;
    setIFinished(true);
    await fetchJson(getApiUrl({ game: gameId, action: "finish" }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerId }),
    });
    fetchGame();
  };

  const submitWord = async () => {
    if (!word.trim() || iFinished) return;
    setError("");
    const res = await fetch(getApiUrl({ game: gameId }), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word: word.trim(), playerId }),
    });
    if (res.ok) {
      const data = await res.json();
      setMyWords(data.words?.[playerId] || []);
      setGameData(data);
      setWord("");
    } else {
      try {
        const err = await res.json();
        setError(err.error || "Invalid");
      } catch { setError("Invalid"); }
      setTimeout(() => setError(""), 2000);
    }
  };

  if (!gameData) return <div className="min-h-screen bg-background flex items-center justify-center"><p className="text-muted-foreground">Loading...</p></div>;

  const letters = gameData.letters || [];
  const scores = gameData.scores || {};
  const finished = gameData.finished || {};
  const myScore = scores[playerId] || 0;
  const otherPlayers = Object.keys(finished).filter(id => id !== playerId);
  const bothFinished = iFinished && otherPlayers.length > 0;

  // Results screen - both players done
  if (bothFinished) {
    const opponentId = otherPlayers[0];
    const opponentScore = scores[opponentId] || 0;
    const opponentWords: string[] = gameData.words?.[opponentId] || [];
    const iWon = myScore > opponentScore;
    const tied = myScore === opponentScore;

    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-6">
        <div className="text-center space-y-2">
          <p className="text-2xl font-bold text-foreground">
            {tied ? "It's a tie!" : iWon ? "You win! 🎉" : "You lost!"}
          </p>
          <p className="text-lg text-muted-foreground">{myScore} – {opponentScore}</p>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {letters.map((letter: string, i: number) => (
            <div key={i} className="w-12 h-12 rounded-lg bg-amber-100 border-2 border-amber-300 flex items-center justify-center text-lg font-bold text-amber-900">
              {letter}
            </div>
          ))}
        </div>
        <div className="flex gap-8 w-full max-w-lg">
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground mb-2">You — {myWords.length} words, {myScore} pts</p>
            <div className="flex flex-wrap gap-1">
              {myWords.map((w, i) => (
                <span key={i} className="text-xs bg-muted px-2 py-1 rounded">{w}</span>
              ))}
            </div>
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground mb-2">Opponent — {opponentWords.length} words, {opponentScore} pts</p>
            <div className="flex flex-wrap gap-1">
              {opponentWords.map((w, i) => (
                <span key={i} className="text-xs bg-muted px-2 py-1 rounded">{w}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // I finished, waiting for opponent
  if (iFinished) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
        <div className="text-center space-y-2">
          <p className="text-lg font-semibold text-foreground">Done! You found {myWords.length} words ({myScore} pts)</p>
          <p className="text-sm text-muted-foreground">Waiting for your opponent to finish...</p>
        </div>
        <div className="w-full max-w-xs">
          <div className="flex flex-wrap gap-1">
            {myWords.map((w, i) => (
              <span key={i} className="text-xs bg-muted px-2 py-1 rounded">{w}</span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Playing
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 gap-4">
      <div className="flex items-center gap-3 flex-wrap justify-center">
        <div className={`text-sm font-medium px-3 py-1 rounded ${timeLeft <= 10 ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"}`}>
          {timeLeft}s
        </div>
        <div className="text-sm font-medium px-3 py-1 rounded bg-muted text-muted-foreground">
          {myWords.length} words · {myScore} pts
        </div>
        <Button variant="outline" size="sm" onClick={finishGame}>Done</Button>
        <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? "Copied!" : "Share"}
        </Button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {letters.map((letter: string, i: number) => (
          <div key={i} className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-amber-100 border-2 border-amber-300 flex items-center justify-center text-xl font-bold text-amber-900">
            {letter}
          </div>
        ))}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); submitWord(); }} className="flex gap-2 w-full max-w-xs">
        <Input
          value={word}
          onChange={(e) => setWord(e.target.value.toUpperCase())}
          placeholder="Type a word..."
          className="flex-1"
          autoFocus
        />
        <Button type="submit">Go</Button>
      </form>
      {error && <p className="text-destructive text-sm">{error}</p>}

      <div className="w-full max-w-xs">
        <div className="flex flex-wrap gap-1">
          {myWords.map((w, i) => (
            <span key={i} className="text-xs bg-muted px-2 py-1 rounded">{w}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
