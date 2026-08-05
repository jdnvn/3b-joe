import { Button } from "./shadcn";

const GAMES = [
  { id: "chess", name: "Chess", emoji: "♟️", description: "Classic strategy game" },
  { id: "connect4", name: "Connect 4", emoji: "🔴", description: "Drop pieces, get four in a row" },
  { id: "anagrams", name: "Word Hunt", emoji: "🔤", description: "Find the most words from shared letters" },
  { id: "battleship", name: "Battleship", emoji: "🚢", description: "Find and sink your opponent's ships" },
];

export default function App() {
  const branch = new URLSearchParams(window.location.search).get("branch");

  const handleCreate = async (gameType: string) => {
    const url = `/games/create?type=${gameType}${branch ? "&branch=" + branch : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    window.location.href = data.url;
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-foreground">Game Room</h1>
          <p className="text-muted-foreground">Pick a game, send the link to a friend</p>
        </div>
        <div className="grid gap-3">
          {GAMES.map(game => (
            <button
              key={game.id}
              onClick={() => handleCreate(game.id)}
              className="flex items-center gap-4 p-4 rounded-lg border border-border bg-card hover:bg-accent transition-colors text-left"
            >
              <span className="text-3xl">{game.emoji}</span>
              <div>
                <p className="font-semibold text-foreground">{game.name}</p>
                <p className="text-sm text-muted-foreground">{game.description}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
