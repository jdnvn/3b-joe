import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ThemePicker } from './theme';

export type Post = { slug: string; title: string; date: number; content: string };
type Props = { posts: Post[] | null; slug: string; home: string; blog: string };

export const postPath = (blog: string, slug: string) => `${blog}/${encodeURIComponent(slug)}`;
const dateLabel = (post: Post) => new Date(post.date).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
const dateValue = (post: Post) => new Date(post.date).toISOString().slice(0, 10);

// Sync writes links between posts as `?post=<slug>#<slug>` and images as `?asset=<file>`.
// Point them at the linked post's own page and at the blog route, so they work from any page.
function localUrl(blog: string, url: string | undefined) {
  if (!url?.startsWith('?')) return url;
  const params = new URLSearchParams(url.slice(1).split('#')[0]);
  const post = params.get('post');
  if (post) return postPath(blog, post);
  const asset = params.get('asset');
  if (asset) return `${blog}?asset=${encodeURIComponent(asset)}`;
  return url;
}

export default function App({ posts, slug, home, blog }: Props) {
  const post = slug ? posts?.find(p => p.slug === slug) : undefined;
  // Posts are sorted newest first, so the previous (older) post comes after this one.
  const index = post && posts ? posts.indexOf(post) : -1;
  const older = index >= 0 ? posts?.[index + 1] : undefined;
  const newer = index > 0 ? posts?.[index - 1] : undefined;
  // On a post page the post title is the page's main heading.
  const SiteName = slug ? 'p' : 'h1';

  return <main className="blog">
    {/* On post pages the header slides back in when the reader scrolls up (see headroom in render.ts). */}
    <header className={post ? 'blog-header headroom' : 'blog-header'}>
      <div className="brand">
        <SiteName className="site-name"><a href={home}>Joe Donovan</a></SiteName>
        <ThemePicker />
      </div>
      {slug && <a className="index-link" href={blog}>All posts</a>}
    </header>
    {posts === null ? <p>Posts are on their way. Check back in a few minutes.</p>
      : slug ? (post ? <>
        <article className="post">
          <h1 className="post-title">{post.title}</h1>
          <time className="date" dateTime={dateValue(post)}>{dateLabel(post)}</time>
          <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{
            a: ({ node, href, ...props }) => <a {...props} href={localUrl(blog, href)} />,
            img: ({ node, src, ...props }) => <img {...props} src={localUrl(blog, typeof src === 'string' ? src : undefined)} loading="lazy" decoding="async" />,
          }}>{post.content}</Markdown></div>
        </article>
        <footer className="post-footer">
          {(older || newer) && <nav className="post-nav" aria-label="More posts">
            {older && <div className="post-nav-prev">
              <span className="nav-label">← Previous</span>
              <a href={postPath(blog, older.slug)} rel="prev">{older.title}</a>
            </div>}
            {newer && <div className="post-nav-next">
              <span className="nav-label">Next →</span>
              <a href={postPath(blog, newer.slug)} rel="next">{newer.title}</a>
            </div>}
          </nav>}
          <a className="all-posts" href={blog}>All posts</a>
        </footer>
      </> : <p>Post not found. <a href={blog}>All posts</a></p>)
      : !posts.length ? <p>No posts yet.</p>
      : <ul className="post-index" aria-label="Posts">
        {posts.map(p => <li key={p.slug}>
          <a href={postPath(blog, p.slug)}>{p.title}</a>
          <time className="date" dateTime={dateValue(p)}>{dateLabel(p)}</time>
        </li>)}
      </ul>}
  </main>;
}
