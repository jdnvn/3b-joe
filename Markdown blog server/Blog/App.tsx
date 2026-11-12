import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ThemePicker } from './theme';

export type Post = { slug: string; title: string; date: number; content: string };
type Props = { posts: Post[] | null; slug: string; home: string; blog: string };

const postLink = (blog: string, post: Post) => `${blog}?post=${post.slug}#${post.slug}`;
const dateLabel = (post: Post) => new Date(post.date).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
const dateValue = (post: Post) => new Date(post.date).toISOString().slice(0, 10);

export default function App({ posts, slug, home, blog }: Props) {
  const reading = Boolean(slug);
  const found = posts?.some(post => post.slug === slug);

  return <main className="blog">
    <header className="blog-header">
      <h1 className="site-name"><a href={home}>Joe Donovan</a></h1>
      <div className="header-tools">
        {reading && <a className="index-link" href={blog}>All posts</a>}
        <ThemePicker />
      </div>
    </header>
    {posts === null ? <p>Posts are on their way. Check back in a few minutes.</p>
      : !posts.length ? <p>No posts yet.</p>
      : !reading ? <ul className="post-index" aria-label="Posts">
        {posts.map(post => <li key={post.slug}>
          <a href={postLink(blog, post)}>{post.title}</a>
          <time className="date" dateTime={dateValue(post)}>{dateLabel(post)}</time>
        </li>)}
      </ul>
      : !found ? <p>Post not found. <a href={blog}>All posts</a></p>
      : <>
        {posts.map(post => <article key={post.slug} id={post.slug} className="feed-post">
          <h2 className="post-title"><a href={postLink(blog, post)}>{post.title}</a></h2>
          <time className="date" dateTime={dateValue(post)}>{dateLabel(post)}</time>
          <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{
            img: ({ node, ...props }) => <img {...props} loading="lazy" decoding="async" />
          }}>{post.content}</Markdown></div>
        </article>)}
        <footer className="feed-footer"><a href={blog}>All posts</a></footer>
      </>}
  </main>;
}
