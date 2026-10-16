import { useCallback, useEffect, useMemo, useRef, useState } from "react";

declare global {
  interface Window {
    __ROUTE_PATH__?: string;
  }
}

const API = (window.__ROUTE_PATH__ ?? "").replace(/\/blog-coach$/, "");

type DraftMeta = {
  id: string;
  title: string;
  subject: string;
  tone: string;
  status: string;
  updated_at: string;
  preview: string;
};

type Draft = {
  id?: string;
  title: string;
  subject: string;
  tone: string;
  content: string;
  status: string;
};

type Comment = {
  quote: string;
  type: "clarity" | "vague" | "fluff" | "run-on" | "elaborate" | "example" | "structure" | "praise";
  comment: string;
  suggestion: string | null;
};

type Review = {
  id: string;
  summary: string;
  strengths: string[];
  comments: Comment[];
  createdAt: string;
  contentSnapshot: string;
};

const TYPE_STYLES: Record<Comment["type"], { label: string; hl: string; chip: string; ring: string }> = {
  clarity:   { label: "Clarity",    hl: "bg-amber-200/70",  chip: "bg-amber-100 text-amber-800",   ring: "ring-amber-400" },
  vague:     { label: "Vague",      hl: "bg-orange-200/70", chip: "bg-orange-100 text-orange-800", ring: "ring-orange-400" },
  fluff:     { label: "Fluff",      hl: "bg-rose-200/60",   chip: "bg-rose-100 text-rose-800",     ring: "ring-rose-400" },
  "run-on":  { label: "Run-on",     hl: "bg-red-200/60",    chip: "bg-red-100 text-red-800",       ring: "ring-red-400" },
  elaborate: { label: "Elaborate",  hl: "bg-sky-200/70",    chip: "bg-sky-100 text-sky-800",       ring: "ring-sky-400" },
  example:   { label: "Example?",   hl: "bg-indigo-200/60", chip: "bg-indigo-100 text-indigo-800", ring: "ring-indigo-400" },
  structure: { label: "Structure",  hl: "bg-violet-200/60", chip: "bg-violet-100 text-violet-800", ring: "ring-violet-400" },
  praise:    { label: "Keep this",  hl: "bg-emerald-200/60",chip: "bg-emerald-100 text-emerald-800", ring: "ring-emerald-400" },
};

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error || `Request failed (${res.status})`);
  return data;
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// Split the snapshot into plain and highlighted segments, anchoring each
// comment to the first unclaimed occurrence of its quote.
function segment(text: string, comments: Comment[]) {
  const anchors: { start: number; end: number; idx: number }[] = [];
  const claimed: [number, number][] = [];
  comments.forEach((c, idx) => {
    let from = 0;
    while (from <= text.length) {
      const at = text.indexOf(c.quote, from);
      if (at === -1) return;
      const end = at + c.quote.length;
      if (!claimed.some(([s, e]) => at < e && end > s)) {
        anchors.push({ start: at, end, idx });
        claimed.push([at, end]);
        return;
      }
      from = at + 1;
    }
  });
  anchors.sort((a, b) => a.start - b.start);
  const segs: { text: string; idx: number | null }[] = [];
  let pos = 0;
  for (const a of anchors) {
    if (a.start > pos) segs.push({ text: text.slice(pos, a.start), idx: null });
    segs.push({ text: text.slice(a.start, a.end), idx: a.idx });
    pos = a.end;
  }
  if (pos < text.length) segs.push({ text: text.slice(pos), idx: null });
  return segs;
}

export default function App() {
  const [drafts, setDrafts] = useState<DraftMeta[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [tab, setTab] = useState<"write" | "feedback">("write");
  const [selected, setSelected] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const commentRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const markRefs = useRef<Record<number, HTMLElement | null>>({});

  const loadList = useCallback(async () => {
    try {
      const data = await api("/api/drafts");
      setDrafts(data.drafts);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openDraft = async (id: string) => {
    setError(null);
    try {
      const data = await api(`/api/drafts?id=${encodeURIComponent(id)}`);
      setDraft(data.draft);
      setReview(data.review);
      setSelected(null);
      setDirty(false);
      setTab(data.review ? "feedback" : "write");
    } catch (e: any) {
      setError(e.message);
    }
  };

  const newDraft = () => {
    setDraft({ title: "", subject: "", tone: "", content: "", status: "draft" });
    setReview(null);
    setSelected(null);
    setDirty(false);
    setTab("write");
  };

  const save = async (): Promise<string | undefined> => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const data = await api("/api/drafts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "save", ...draft }),
      });
      setDraft({ ...draft, id: data.id });
      setDirty(false);
      loadList();
      return data.id;
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const requestReview = async () => {
    if (!draft?.content.trim()) {
      setError("Write something first — the coach needs a draft to read.");
      return;
    }
    setReviewing(true);
    setError(null);
    try {
      const id = draft.id && !dirty ? draft.id : await save();
      if (!id) return;
      const data = await api("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draftId: id }),
      });
      setReview(data);
      setSelected(null);
      setTab("feedback");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setReviewing(false);
    }
  };

  const deleteDraft = async (id: string) => {
    await api("/api/drafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "delete", id }),
    });
    if (draft?.id === id) setDraft(null);
    loadList();
  };

  const segs = useMemo(
    () => (review ? segment(review.contentSnapshot, review.comments) : []),
    [review]
  );
  const orderedIdx = useMemo(() => segs.filter((s) => s.idx !== null).map((s) => s.idx as number), [segs]);

  const pick = (idx: number, scrollMark: boolean) => {
    setSelected(idx);
    const target = scrollMark ? markRefs.current[idx] : commentRefs.current[idx];
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  useEffect(() => {
    document.title = draft ? (draft.title || "Untitled draft") + " — Blog coach" : "Blog coach";
  }, [draft]);

  const staleReview = !!review && !!draft && review.contentSnapshot !== draft.content;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 font-serif">
      <header className="border-b border-stone-300 bg-stone-50">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <button onClick={() => { setDraft(null); loadList(); }} className="text-left">
            <div className="text-xl font-bold tracking-tight">Blog coach</div>
            <div className="text-xs text-stone-500 font-sans">Your words, marked up — never rewritten</div>
          </button>
          {draft && (
            <div className="flex items-center gap-2 font-sans text-sm">
              <button
                onClick={save}
                disabled={saving}
                className="px-3 py-1.5 rounded-md border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-50"
              >
                {saving ? "Saving…" : dirty ? "Save draft" : "Saved"}
              </button>
              <button
                onClick={requestReview}
                disabled={reviewing}
                className="px-3 py-1.5 rounded-md bg-stone-900 text-stone-50 hover:bg-stone-700 disabled:opacity-50"
              >
                {reviewing ? "Coach is reading…" : "Get feedback"}
              </button>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div className="max-w-6xl mx-auto px-6 mt-4">
          <div className="rounded-md bg-red-50 border border-red-200 text-red-800 px-4 py-2 text-sm font-sans flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-4">×</button>
          </div>
        </div>
      )}

      {!draft ? (
        <main className="max-w-3xl mx-auto px-6 py-10">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold">Your drafts</h1>
            <button
              onClick={newDraft}
              className="px-4 py-2 rounded-md bg-stone-900 text-stone-50 font-sans text-sm hover:bg-stone-700"
            >
              + New draft
            </button>
          </div>
          {drafts === null ? (
            <p className="text-stone-500 font-sans">Loading…</p>
          ) : drafts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-300 bg-white p-10 text-center">
              <p className="text-lg mb-1">Nothing here yet.</p>
              <p className="text-stone-500 font-sans text-sm">
                Paste in a post you've written — or start one from scratch — and get it marked up.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {drafts.map((d) => (
                <li key={d.id}>
                  <div className="group rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-400 transition-colors flex items-start justify-between gap-4">
                    <button onClick={() => openDraft(d.id)} className="text-left flex-1">
                      <div className="font-bold">{d.title || "Untitled"}</div>
                      <div className="text-sm text-stone-600 line-clamp-2 mt-0.5">{d.preview}</div>
                      <div className="text-xs text-stone-400 font-sans mt-1.5">
                        {d.status === "published" ? "Published · " : ""}updated {timeAgo(d.updated_at)}
                        {d.subject ? ` · ${d.subject}` : ""}
                      </div>
                    </button>
                    <button
                      onClick={() => deleteDraft(d.id)}
                      className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-red-600 font-sans text-xs"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </main>
      ) : (
        <main className="max-w-6xl mx-auto px-6 py-6">
          <div className="flex items-center gap-1 mb-4 font-sans text-sm">
            <button onClick={() => setDraft(null)} className="text-stone-500 hover:text-stone-900 mr-3">← Drafts</button>
            <button
              onClick={() => setTab("write")}
              className={`px-3 py-1.5 rounded-md ${tab === "write" ? "bg-stone-900 text-stone-50" : "text-stone-600 hover:bg-stone-200"}`}
            >
              Write
            </button>
            <button
              onClick={() => setTab("feedback")}
              disabled={!review}
              className={`px-3 py-1.5 rounded-md ${tab === "feedback" ? "bg-stone-900 text-stone-50" : "text-stone-600 hover:bg-stone-200 disabled:opacity-40"}`}
            >
              Feedback{review ? ` (${review.comments.length})` : ""}
            </button>
            {staleReview && tab === "feedback" && (
              <span className="ml-3 text-xs text-amber-700 bg-amber-100 rounded px-2 py-1">
                Draft edited since this review — showing the reviewed version
              </span>
            )}
          </div>

          {tab === "write" ? (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6">
              <div className="rounded-lg border border-stone-200 bg-white shadow-sm">
                <input
                  value={draft.title}
                  onChange={(e) => { setDraft({ ...draft, title: e.target.value }); setDirty(true); }}
                  placeholder="Title"
                  className="w-full px-6 pt-5 pb-2 text-2xl font-bold bg-transparent outline-none placeholder:text-stone-300"
                />
                <textarea
                  value={draft.content}
                  onChange={(e) => { setDraft({ ...draft, content: e.target.value }); setDirty(true); }}
                  placeholder="Paste your post here, or just start writing…"
                  className="w-full px-6 pb-6 min-h-[60vh] resize-y bg-transparent outline-none text-lg leading-relaxed placeholder:text-stone-300"
                />
              </div>
              <aside className="space-y-4 font-sans">
                <div className="rounded-lg border border-stone-200 bg-white p-4 space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wide">What it's about</label>
                    <input
                      value={draft.subject}
                      onChange={(e) => { setDraft({ ...draft, subject: e.target.value }); setDirty(true); }}
                      placeholder="e.g. why I stopped using to-do apps"
                      className="mt-1 w-full rounded-md border border-stone-200 px-3 py-2 text-sm outline-none focus:border-stone-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wide">Tone you're going for</label>
                    <input
                      value={draft.tone}
                      onChange={(e) => { setDraft({ ...draft, tone: e.target.value }); setDirty(true); }}
                      placeholder="e.g. casual, direct, a little funny"
                      className="mt-1 w-full rounded-md border border-stone-200 px-3 py-2 text-sm outline-none focus:border-stone-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-stone-500 uppercase tracking-wide">Status</label>
                    <select
                      value={draft.status}
                      onChange={(e) => { setDraft({ ...draft, status: e.target.value }); setDirty(true); }}
                      className="mt-1 w-full rounded-md border border-stone-200 px-3 py-2 text-sm bg-white outline-none focus:border-stone-400"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                    </select>
                  </div>
                </div>
                <div className="rounded-lg bg-stone-200/60 p-4 text-xs text-stone-600 leading-relaxed">
                  The coach reads your other drafts to learn your voice, so feedback pushes for clarity and signal
                  without flattening how you write. Telling it the subject and tone makes the comments sharper.
                </div>
              </aside>
            </div>
          ) : review ? (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
              <article className="rounded-lg border border-stone-200 bg-white shadow-sm px-8 py-7">
                <h1 className="text-2xl font-bold mb-4">{draft.title || "Untitled"}</h1>
                <div className="text-lg leading-loose whitespace-pre-wrap">
                  {segs.map((s, i) =>
                    s.idx === null ? (
                      <span key={i}>{s.text}</span>
                    ) : (
                      <mark
                        key={i}
                        ref={(el) => { markRefs.current[s.idx!] = el; }}
                        onClick={() => pick(s.idx!, false)}
                        className={`cursor-pointer rounded px-0.5 transition-shadow ${TYPE_STYLES[review.comments[s.idx!].type].hl} ${
                          selected === s.idx ? `ring-2 ${TYPE_STYLES[review.comments[s.idx!].type].ring}` : ""
                        }`}
                        title={TYPE_STYLES[review.comments[s.idx!].type].label}
                      >
                        {s.text}
                      </mark>
                    )
                  )}
                </div>
              </article>

              <aside className="space-y-3 font-sans lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto pb-8">
                <div className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1.5">
                    Coach's summary · {timeAgo(review.createdAt)}
                  </div>
                  <p className="text-sm leading-relaxed">{review.summary}</p>
                  {review.strengths.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {review.strengths.map((s, i) => (
                        <li key={i} className="text-sm text-emerald-800 flex gap-1.5">
                          <span>✓</span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {orderedIdx.map((idx) => {
                  const c = review.comments[idx];
                  const st = TYPE_STYLES[c.type];
                  return (
                    <div
                      key={idx}
                      ref={(el) => { commentRefs.current[idx] = el; }}
                      onClick={() => pick(idx, true)}
                      className={`rounded-lg border bg-white p-3.5 cursor-pointer transition-all ${
                        selected === idx ? `border-transparent ring-2 ${st.ring} shadow-md` : "border-stone-200 hover:border-stone-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${st.chip}`}>{st.label}</span>
                        <span className="text-xs text-stone-400 truncate italic font-serif">“{c.quote.slice(0, 44)}{c.quote.length > 44 ? "…" : ""}”</span>
                      </div>
                      <p className="text-sm leading-relaxed">{c.comment}</p>
                      {c.suggestion && (
                        <p className="text-sm mt-2 pl-2.5 border-l-2 border-stone-300 text-stone-600 italic font-serif">
                          {c.suggestion}
                        </p>
                      )}
                    </div>
                  );
                })}
                {review.comments.length === 0 && (
                  <div className="rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-500">
                    No inline comments this time — see the summary above.
                  </div>
                )}
              </aside>
            </div>
          ) : null}
        </main>
      )}
    </div>
  );
}
