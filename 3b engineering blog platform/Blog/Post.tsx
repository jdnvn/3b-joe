import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { marked } from "marked";
import { api, formatDate, Shell, useTitle, type PostFull } from "./ui";

marked.setOptions({ gfm: true });

export default function Post() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState<PostFull | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useTitle(post ? `${post.title} — 3b engineering` : "3b engineering");

  useEffect(() => {
    fetch(`${api}?slug=${encodeURIComponent(slug)}`, { headers: { accept: "application/json" } })
      .then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(r.status === 404 ? "Post not found" : `HTTP ${r.status}`)),
      )
      .then((d: { post: PostFull }) => setPost(d.post))
      .catch((e: Error) => setError(e.message));
  }, [slug]);

  const html = useMemo(() => (post ? (marked.parse(post.body) as string) : ""), [post]);

  async function remove() {
    if (!window.confirm("Delete this post?")) return;
    setBusy(true);
    const res = await fetch(`${api}?slug=${encodeURIComponent(slug)}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) navigate("/");
    else setError("Delete failed");
  }

  return (
    <Shell
      action={
        <Link to="/" className="text-muted transition-colors hover:text-ink">
          Index
        </Link>
      }
    >
      {error && <p className="py-8 text-muted">{error}</p>}
      {!post && !error && <p className="py-8 text-muted">…</p>}

      {post && (
        <article className="py-4">
          <h1 className="text-xl leading-snug font-medium">{post.title}</h1>
          <p className="mt-2 font-mono text-xs text-muted">
            {post.author} · {formatDate(post.publishedAt)} · {post.minutes} min
          </p>

          <div className="prose-3b mt-10" dangerouslySetInnerHTML={{ __html: html }} />

          <div className="mt-16 flex gap-6 border-t border-rule pt-5 font-mono text-xs text-muted">
            <Link to="/" className="hover:text-ink">
              Index
            </Link>
            <Link to={`/write?slug=${encodeURIComponent(post.slug)}`} className="hover:text-ink">
              Edit
            </Link>
            <button type="button" onClick={remove} disabled={busy} className="hover:text-ink disabled:opacity-40">
              Delete
            </button>
          </div>
        </article>
      )}
    </Shell>
  );
}
