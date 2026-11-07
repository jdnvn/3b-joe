import { useEffect, useRef, useState } from "react";
import type { Item } from "./events";

function Prose({ text }: { text: string }) {
  const parts = text.split(/```[\w-]*\n?/);
  return (
    <div className="whitespace-pre-wrap break-words text-neutral-200">
      {parts.map((part, i) =>
        i % 2 ? (
          <pre key={i} className="my-1 overflow-x-auto bg-neutral-900 px-3 py-2 text-neutral-300">
            {part.replace(/\n$/, "")}
          </pre>
        ) : (
          <span key={i}>{part.replace(/^\n+|\n+$/g, "")}</span>
        ),
      )}
    </div>
  );
}

function Tool({ item }: { item: Extract<Item, { kind: "tool" }> }) {
  const [open, setOpen] = useState(false);
  const pending = item.result === undefined;
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full min-w-0 items-baseline gap-2 text-left hover:bg-neutral-900"
      >
        <span className={pending ? "animate-pulse text-amber-400" : item.error ? "text-red-400" : "text-neutral-600"}>
          {open ? "▾" : "▸"}
        </span>
        <span className="shrink-0 text-sky-400">{item.name}</span>
        <span className="truncate text-neutral-500">{item.summary}</span>
      </button>
      {open && (
        <div className="ml-4 border-l border-neutral-800 pl-3 text-neutral-400">
          <pre className="overflow-x-auto whitespace-pre-wrap break-words">
            {typeof item.input === "string" ? item.input : JSON.stringify(item.input, null, 2)}
          </pre>
          {item.result !== undefined && (
            <pre
              className={`mt-1 max-h-96 overflow-auto whitespace-pre-wrap break-words ${item.error ? "text-red-300" : "text-neutral-500"}`}
            >
              {item.result || "(no output)"}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ item }: { item: Item }) {
  switch (item.kind) {
    case "prompt":
      return (
        <div className="mt-6 border-l-2 border-emerald-500 pl-3 first:mt-0">
          <div className="whitespace-pre-wrap break-words text-neutral-100">{item.text}</div>
        </div>
      );
    case "text":
      return <Prose text={item.text} />;
    case "thinking":
      return <div className="whitespace-pre-wrap break-words italic text-neutral-600">{item.text}</div>;
    case "tool":
      return <Tool item={item} />;
    case "note":
      return <div className="truncate text-neutral-700">{item.text}</div>;
    case "result":
      return (
        <div className={item.ok ? "text-neutral-600" : "text-red-400"}>
          {item.ok ? "— done" : "— failed"}
          {item.turns !== undefined && ` · ${item.turns} turns`}
          {item.ms !== undefined && ` · ${Math.round(item.ms / 1000)}s`}
          {item.cost !== undefined && ` · $${item.cost.toFixed(2)}`}
          {item.text && <div className="whitespace-pre-wrap">{item.text}</div>}
        </div>
      );
  }
}

export function Transcript({ items, footer }: { items: Item[]; footer?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [items.length, footer]);

  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
      className="min-h-0 flex-1 overflow-y-auto px-6 py-4"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-1.5">
        {items.map((item, i) => (
          <Row key={i} item={item} />
        ))}
        {footer}
      </div>
    </div>
  );
}
