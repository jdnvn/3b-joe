// Generate entry point that imports user's App and renders it
await Bun.write('./_entry.tsx', `
import { createRoot } from 'react-dom/client';
import App from './App';

declare global {
  interface Window {
    __STDIN__: string;
    __CONTINUATION_PATHS__: string[];
  }
}

createRoot(document.getElementById('root')!).render(<App />);
`);

// Bundle JS
const result = await Bun.build({
  entrypoints: ['./_entry.tsx'],
  minify: true,
  target: 'browser',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
});
if (!result.success) {
  console.error('Build failed:', result.logs);
  process.exit(1);
}
await Bun.write('./bundle.js', await result.outputs[0].text());

// Build Tailwind CSS
const tailwind = Bun.spawn(['./bun', 'node_modules/.bin/tailwindcss', '-i', './globals.css', '-o', './output.css', '--minify']);
await tailwind.exited;
if (tailwind.exitCode !== 0) {
  console.error('Tailwind build failed');
  process.exit(1);
}