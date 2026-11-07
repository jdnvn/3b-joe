import { useEffect, useState } from "react";
import { api, type Listing, type NewSession as Spec, type Session } from "./api";

const FALLBACK_MODELS = {
  claude: ["global.anthropic.claude-opus-5", "global.anthropic.claude-sonnet-5"],
  codex: ["us.openai.gpt-6-astra", "us.openai.gpt-5.6-terra"],
};

const saved = (): Partial<Spec> => JSON.parse(localStorage.getItem("ade:new") ?? "{}");

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-neutral-500">{label}</span>
      {children}
    </label>
  );
}

const input = "min-w-0 flex-1 border-b border-neutral-800 bg-transparent py-1 text-neutral-100 outline-none focus:border-neutral-500";

export function NewSession({ listing, onCreated }: { listing: Listing; onCreated: (s: Session) => void }) {
  const [spec, setSpec] = useState<Spec>(() => ({
    repo: listing.repos[0],
    branch: "",
    harness: "claude",
    model: FALLBACK_MODELS.claude[0],
    effort: "high",
    ...saved(),
    prompt: "",
  }));
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.models().then(setModels, () => setModels([]));
  }, []);

  const optionsFor = (harness: Spec["harness"]) =>
    models.length
      ? models.filter((m) => m.includes(harness === "claude" ? "anthropic" : "openai"))
      : FALLBACK_MODELS[harness];

  const set = (patch: Partial<Spec>) => setSpec((s) => ({ ...s, ...patch }));

  const submit = async () => {
    if (!spec.prompt.trim() || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const { prompt: _, branch: __, ...prefs } = spec;
      localStorage.setItem("ade:new", JSON.stringify(prefs));
      onCreated(await api.create(spec));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 items-start justify-center overflow-y-auto px-6 py-16">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex w-full max-w-2xl flex-col gap-3"
      >
        <div className="mb-2 text-neutral-500">new agent{listing.box ? ` on ${listing.box}` : " · claims a devbox"}</div>
        <Field label="repo">
          <select value={spec.repo} onChange={(e) => set({ repo: e.target.value })} className={input}>
            {listing.repos.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="branch">
          <input
            value={spec.branch}
            onChange={(e) => set({ branch: e.target.value })}
            placeholder="new roomba/… branch from main, or an existing PR branch"
            className={input}
          />
        </Field>
        <Field label="harness">
          <div className="flex gap-3">
            {(["claude", "codex"] as const).map((h) => (
              <button
                type="button"
                key={h}
                onClick={() => set({ harness: h, model: optionsFor(h)[0] ?? "" })}
                className={spec.harness === h ? "text-neutral-100 underline underline-offset-4" : "text-neutral-500 hover:text-neutral-200"}
              >
                {h}
              </button>
            ))}
          </div>
        </Field>
        <Field label="model">
          <input value={spec.model} onChange={(e) => set({ model: e.target.value })} list="ade-models" className={input} />
          <datalist id="ade-models">
            {optionsFor(spec.harness).map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
        <Field label="effort">
          <div className="flex gap-3">
            {listing.efforts.map((level) => (
              <button
                type="button"
                key={level}
                onClick={() => set({ effort: level })}
                className={spec.effort === level ? "text-neutral-100 underline underline-offset-4" : "text-neutral-500 hover:text-neutral-200"}
              >
                {level}
              </button>
            ))}
          </div>
        </Field>
        <textarea
          autoFocus
          value={spec.prompt}
          onChange={(e) => set({ prompt: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          rows={10}
          placeholder="what should the agent do?"
          className="mt-4 resize-y border border-neutral-800 bg-neutral-950 p-3 text-neutral-100 outline-none placeholder:text-neutral-700 focus:border-neutral-600"
        />
        <div className="flex items-center gap-4">
          <button
            disabled={busy || !spec.prompt.trim()}
            className="bg-neutral-100 px-3 py-1 text-neutral-950 hover:bg-white disabled:opacity-40"
          >
            {busy ? "starting…" : "start ⌘↵"}
          </button>
          {error && <span className="text-red-400">{error}</span>}
        </div>
      </form>
    </div>
  );
}
