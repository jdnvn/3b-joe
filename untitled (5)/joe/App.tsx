export default function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background p-8">
      <h1 className="text-4xl font-bold bg-gradient-to-r from-pink-500 via-purple-500 to-teal-500 bg-clip-text text-transparent">
        Hello, Joe!
      </h1>
      <div className="flex gap-3">
        <div className="w-16 h-16 rounded-xl bg-pink-500 animate-bounce" />
        <div className="w-16 h-16 rounded-xl bg-purple-500 animate-bounce [animation-delay:0.1s]" />
        <div className="w-16 h-16 rounded-xl bg-teal-500 animate-bounce [animation-delay:0.2s]" />
        <div className="w-16 h-16 rounded-xl bg-orange-500 animate-bounce [animation-delay:0.3s]" />
        <div className="w-16 h-16 rounded-xl bg-green-500 animate-bounce [animation-delay:0.4s]" />
      </div>
      <p className="text-muted-foreground text-lg">A colorful React step ✨</p>
    </div>
  );
}
