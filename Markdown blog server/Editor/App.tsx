import { useState, useEffect, useCallback } from "react"
import { Button } from "./shadcn"
import { Input } from "./shadcn"
import { Textarea } from "./shadcn"
import { Switch } from "./shadcn"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./shadcn"
import { Spinner } from "./shadcn"
import { PlusIcon, TrashIcon, SaveIcon } from "lucide-react"

const _branch = new URLSearchParams(window.location.search).get("branch")
function apiUrl(qs: string) {
  return `/blog-data?${qs}${_branch ? `&branch=${encodeURIComponent(_branch)}` : ""}`
}

interface Post {
  id: string; title: string; slug: string; content: string; published: boolean; createdAt: number; updatedAt: number;
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}

export default function App() {
  const [posts, setPosts] = useState<Post[]>([])
  const [selected, setSelected] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState("edit")

  const fetchPosts = useCallback(async () => {
    const res = await fetch(apiUrl("action=list"))
    setPosts(await res.json())
    setLoading(false)
  }, [])

  useEffect(() => { fetchPosts() }, [fetchPosts])

  const newPost = () => {
    setSelected({ id: "", title: "", slug: "", content: "", published: false, createdAt: 0, updatedAt: 0 })
    setTab("edit")
  }

  const save = async () => {
    if (!selected) return
    setSaving(true)
    const slug = selected.slug || slugify(selected.title)
    const res = await fetch(apiUrl("action=save"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...selected, slug }),
    })
    const saved = await res.json()
    setSelected(saved)
    setSaving(false)
    fetchPosts()
  }

  const deletePost = async (id: string) => {
    if (!confirm("Delete this post?")) return
    await fetch(apiUrl(`action=delete&id=${id}`))
    if (selected?.id === id) setSelected(null)
    fetchPosts()
  }

  if (loading) return <div className="flex items-center justify-center h-screen"><Spinner className="h-8 w-8" /></div>

  return (
    <div className="flex h-screen bg-background">
      <div className="w-72 border-r flex flex-col">
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-lg">Posts</h2>
          <Button size="sm" onClick={newPost}><PlusIcon className="h-4 w-4" /></Button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {posts.map(p => (
            <div
              key={p.id}
              className={`px-4 py-3 cursor-pointer border-b hover:bg-muted/50 ${selected?.id === p.id ? "bg-muted" : ""}`}
              onClick={() => { setSelected(p); setTab("edit") }}
            >
              <div className="font-medium text-sm truncate">{p.title || "Untitled"}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-2 mt-1">
                <span>{p.published ? "Published" : "Draft"}</span>
                <span>·</span>
                <span>{new Date(p.updatedAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
          {posts.length === 0 && <div className="p-4 text-sm text-muted-foreground">No posts yet. Create one!</div>}
        </div>
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        {selected ? (
          <>
            <div className="p-4 border-b flex items-center gap-3">
              <Input
                value={selected.title}
                onChange={e => setSelected({ ...selected, title: e.target.value })}
                placeholder="Post title"
                className="text-lg font-semibold flex-1"
              />
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Published</span>
                <Switch checked={selected.published} onCheckedChange={v => setSelected({ ...selected, published: v })} />
              </div>
              <Button onClick={save} disabled={saving}>
                {saving ? <Spinner className="h-4 w-4 mr-2" /> : <SaveIcon className="h-4 w-4 mr-2" />}
                Save
              </Button>
              {selected.id && (
                <Button variant="destructive" size="icon" onClick={() => deletePost(selected.id)}>
                  <TrashIcon className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="p-4 flex-1 overflow-hidden flex flex-col">
              <div className="mb-3">
                <Input
                  value={selected.slug}
                  onChange={e => setSelected({ ...selected, slug: e.target.value })}
                  placeholder={slugify(selected.title) || "post-slug"}
                  className="text-sm max-w-md"
                />
                <span className="text-xs text-muted-foreground ml-2">Slug</span>
              </div>
              <Tabs value={tab} onValueChange={setTab} className="flex-1 flex flex-col">
                <TabsList>
                  <TabsTrigger value="edit">Edit</TabsTrigger>
                  <TabsTrigger value="preview">Preview</TabsTrigger>
                </TabsList>
                <TabsContent value="edit" className="flex-1 mt-2">
                  <Textarea
                    value={selected.content}
                    onChange={e => setSelected({ ...selected, content: e.target.value })}
                    placeholder="Write your markdown here..."
                    className="h-full min-h-[400px] font-mono text-sm resize-none"
                  />
                </TabsContent>
                <TabsContent value="preview" className="flex-1 mt-2 overflow-y-auto prose dark:prose-invert max-w-none">
                  <div dangerouslySetInnerHTML={{ __html: simpleMarkdown(selected.content) }} />
                </TabsContent>
              </Tabs>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Select a post or create a new one
          </div>
        )}
      </div>
    </div>
  )
}

function simpleMarkdown(md: string): string {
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
