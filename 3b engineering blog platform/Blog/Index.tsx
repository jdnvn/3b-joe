import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatDate, Shell, useTitle, type PostSummary } from "./ui";

export default function Index() {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState("");

  useTitle("3b engineering");

  useEffect(() => {
    fetch(api, { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: { posts: PostSummary[] }) => setPosts(d.posts))
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <Shell
      action={
        <Link to="/write" className="text-muted transition-colors hover:text-ink">
          Write
        </Link>
      }
    >
      {error && <p className="py-8 text-muted">Couldn’t load posts — {error}</p>}
      {posts === null && !error && <p className="py-8 text-muted">…</p>}
      {posts?.length === 0 && (
        <p className="py-8 text-muted">
          Nothing here yet. <Link to="/write" className="text-ink underline underline-offset-4">Write the first one.</Link>
        </p>
      )}

      <ul>
        {(posts ?? []).map((p) => (
          <li key={p.slug}>
            <Link to={`/p/${p.slug}`} className="group block py-4">
              <div className="flex items-baseline justify-between gap-6">
                <span className="text-ink decoration-[#3f3f3f] underline-offset-4 group-hover:underline">
                  {p.title}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted">{formatDate(p.publishedAt)}</span>
              </div>
              {p.excerpt && <p className="mt-1 line-clamp-2 text-muted">{p.excerpt}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
