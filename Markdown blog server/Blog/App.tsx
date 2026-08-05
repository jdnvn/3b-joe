import { useState, useEffect } from "react"
import { Spinner } from "./shadcn"

const _branch = new URLSearchParams(window.location.search).get("branch")
function apiUrl(qs: string) {
  return `/blog-data?${qs}${_branch ? `&branch=${encodeURIComponent(_branch)}` : ""}`
}

interface Post {
  id: string; title: string; slug: string; content: string; published: boolean; createdAt: number; updatedAt: number;
}

export default function App() {
  const [posts, setPosts] = useState<Post[]>([])
  const [selected, setSelected] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(apiUrl("action=list"))
      .then(r => r.json())
      .then(all => {
        const published = all.filter((p: Post) => p.published)
        setPosts(published)
        setLoading(false)
        const hash = window.location.hash.slice(1)
        if (hash) {
          const found = published.find((p: Post) => p.slug === hash)
          if (found) setSelected(found)
        }
      })
  }, [])

  if (loading) return <div className="flex items-center justify-center h-screen"><Spinner className="h-8 w-8" /></div>

  if (selected) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-12">
        <button onClick={() => setSelected(null)} className="text-sm text-muted-foreground hover:text-foreground mb-8 block">&larr; Back to all posts</button>
        <article>
          <h1 className="text-4xl font-bold mb-2">{selected.title}</h1>
          <time className="text-sm text-muted-foreground block mb-8">{new Date(selected.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</time>
          <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: renderMarkdown(selected.content) }} />
        </article>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <h1 className="text-4xl font-bold mb-2">Blog</h1>
      <p className="text-muted-foreground mb-12">Latest posts</p>
      {posts.length === 0 && <p className="text-muted-foreground">No published posts yet.</p>}
      <div className="space-y-8">
        {posts.map(p => (
          <article key={p.id} className="group cursor-pointer" onClick={() => { setSelected(p); window.location.hash = p.slug }}>
            <h2 className="text-2xl font-semibold group-hover:text-primary transition-colors">{p.title}</h2>
            <time className="text-sm text-muted-foreground">{new Date(p.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</time>
            <p className="mt-2 text-muted-foreground line-clamp-2">{p.content.slice(0, 200)}</p>
          </article>
        ))}
      </div>
    </div>
  )
}

function renderMarkdown(md: string): string {
  return md
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>')
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/s, "<ul>$1</ul>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/^/, "<p>").replace(/$/, "</p>")
}
