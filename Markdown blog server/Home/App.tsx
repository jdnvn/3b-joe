import { ThemePicker } from './theme';

const GITHUB_URL = 'https://github.com/jdnvn';

export default function App() {
  const { blog } = (window as any).__APP_CONFIG__;
  return (
    <main className="blog">
      <header className="blog-header">
        <div>
          <div className="brand">
            <h1 className="site-name">Joe Donovan</h1>
            <ThemePicker />
          </div>
          <p className="tagline">welcome to my corner of the internet</p>
        </div>
      </header>
      <nav aria-label="Main navigation">
        <ul className="home-links">
          <li><a href={blog}>blog</a></li>
          <li><a href={GITHUB_URL} rel="me noopener" target="_blank">github</a></li>
        </ul>
      </nav>
    </main>
  );
}
