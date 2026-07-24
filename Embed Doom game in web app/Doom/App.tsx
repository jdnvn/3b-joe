export default function App() {
  return (
    <div className="h-screen w-screen bg-black overflow-hidden">
      <iframe
        src="https://jacobenget.github.io/doom.wasm/examples/browser/doom.html"
        className="block bg-black w-full h-full"
        allowFullScreen
        allow="autoplay; fullscreen"
      />
    </div>
  );
}