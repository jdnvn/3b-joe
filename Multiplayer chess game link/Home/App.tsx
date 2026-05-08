import { Button } from "./shadcn";

export default function App() {
  const handleCreate = async () => {
    const res = await fetch("/chess/create?branch=" + new URLSearchParams(window.location.search).get("branch"));
    const data = await res.json();
    window.location.href = data.url;
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="text-center space-y-6 p-8">
        <h1 className="text-4xl font-bold text-foreground">♟️ Chess</h1>
        <p className="text-muted-foreground text-lg">Start a game and send the link to a friend</p>
        <Button size="lg" onClick={handleCreate}>New Game</Button>
      </div>
    </div>
  );
}
