import { Routes, Route, Link } from 'react-router-dom';

function Home() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-foreground">Home</h1>
      <nav className="mt-4 flex gap-4">
        <Link to="/about" className="text-primary underline">About</Link>
        <Link to="/settings" className="text-primary underline">Settings</Link>
      </nav>
    </div>
  );
}

function About() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-foreground">About</h1>
      <Link to="/" className="mt-4 inline-block text-primary underline">Back home</Link>
    </div>
  );
}

function Settings() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold text-foreground">Settings</h1>
      <Link to="/" className="mt-4 inline-block text-primary underline">Back home</Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/about" element={<About />} />
      <Route path="/settings" element={<Settings />} />
    </Routes>
  );
}
