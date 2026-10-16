import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { marked } from "marked";
import { api, Shell, useTitle, type PostFull } from "./ui";

const PLACEHOLDER = `# Why our scheduler sleeps for 37 milliseconds

Markdown. Drag a .md file in, or just type.
`;

export default function Compose() {
  const [params] = useSearchParams();
  const editingSlug = params.get("slug");
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);

  const [markdown, setMarkdown] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

  useTitle(editingSlug ? "Editing — 3b engineering" : "New post — 3b engineering");

  useEffect(() => {
    if (!editingSlug) return;
    fetch(`${api}?slug=${encodeURIComponent(editingSlug)}`, { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: { post: PostFull }) => {
        setTags(d.post.tags.join(", "));
        setMarkdown(`# ${d.post.title}\n\n${d.post.body}`);
      })
      .catch((e: Error) => setStatus(e.message));
  }, [editingSlug]);

  async function ingest(file: File) {
    setMarkdown(await file.text());
    setStatus(file.name);
  }

  async function publish() {
    if (!markdown.trim()) {
      setStatus("Nothing to publish");
      return;
    }
    setBusy(true);
    const res = await fetch(api, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        markdown,
        slug: editingSlug ?? undefined,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const detail = (await res.json().catch(() => ({}))) as { error?: string };
      setStatus(detail.error ?? `HTTP ${res.status}`);
      return;
    }
    const { slug } = (await res.json()) as { slug: string };
    navigate(`/p/${slug}`);
  }

  return (
    <Shell
      action={
        <Link to="/" className="text-muted transition-colors hover:text-ink">
          Index
        </Link>
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) void ingest(file);
        }}
      >
        <div className="flex items-baseline justify-between font-mono text-xs text-muted">
          <div className="flex gap-5">
            <button type="button" onClick={() => setPreview(false)} className={preview ? "hover:text-ink" : "text-ink"}>
              Markdown
            </button>
            <button type="button" onClick={() => setPreview(true)} className={preview ? "text-ink" : "hover:text-ink"}>
              Preview
            </button>
          </div>
          <button type="button" onClick={() => fileInput.current?.click()} className="hover:text-ink">
            {dragging ? "Drop it" : "Upload .md"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void ingest(file);
              e.target.value = "";
            }}
          />
        </div>

        {preview ? (
          <div
            className="prose-3b mt-6 min-h-[26rem]"
            dangerouslySetInnerHTML={{ __html: marked.parse(markdown || PLACEHOLDER) as string }}
          />
        ) : (
          <textarea
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder={PLACEHOLDER}
            spellCheck={false}
            className={`mt-6 h-[26rem] w-full resize-y border bg-transparent p-4 font-mono text-[0.8125rem] leading-relaxed outline-none ${
              dragging ? "border-ink" : "border-rule focus:border-[#3f3f3f]"
            }`}
          />
        )}
      </div>

      <input
        value={tags}
        onChange={(e) => setTags(e.target.value)}
        placeholder="tags, comma separated"
        className="mt-4 w-full border border-rule bg-transparent p-3 font-mono text-xs outline-none placeholder:text-muted focus:border-[#3f3f3f]"
      />

      <div className="mt-6 flex items-center gap-5">
        <button
          type="button"
          onClick={publish}
          disabled={busy}
          className="bg-ink px-4 py-2 font-mono text-xs text-void hover:bg-white disabled:opacity-40"
        >
          {editingSlug ? "Update" : "Publish"}
        </button>
        <span className="font-mono text-xs text-muted">{status}</span>
      </div>
    </Shell>
  );
}
