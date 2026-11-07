import { useEffect, useState, type ReactNode } from "react";
import { usd } from "../lib/format";

export function Dot({ className = "", pulse = false }: { className?: string; pulse?: boolean }) {
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${className} ${pulse ? "pulse" : ""}`} />;
}

export function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-[3px] border border-line-strong px-1.5 py-px font-mono text-[11px] leading-5 ${className}`}>
      {children}
    </span>
  );
}

// Spend meter: committed spend solid, in-flight worst-case reservation hatched.
export function Meter({ spent, reserved = 0, total, className = "", height = 6 }: { spent: number; reserved?: number; total: number; className?: string; height?: number }) {
  const s = total > 0 ? Math.min(1, spent / total) : 0;
  const r = total > 0 ? Math.min(1 - s, reserved / total) : 0;
  const tone = s > 0.85 ? "bg-stop" : s > 0.6 ? "bg-warn" : "bg-signal";
  return (
    <div
      className={`relative w-full overflow-hidden rounded-[2px] bg-line ${className}`}
      style={{ height }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={spent}
      aria-label={`${usd(spent)} of ${usd(total)} spent${reserved ? `, ${usd(reserved)} reserved` : ""}`}
    >
      <div className={`absolute inset-y-0 left-0 ${tone} transition-[width] duration-500`} style={{ width: `${s * 100}%` }} />
      <div
        className="absolute inset-y-0 transition-[left,width] duration-500"
        style={{
          left: `${s * 100}%`,
          width: `${r * 100}%`,
          backgroundImage: "repeating-linear-gradient(-45deg, rgba(255,178,26,.55) 0 2px, transparent 2px 4px)",
        }}
      />
    </div>
  );
}

export function Stat({ label, value, sub, className = "" }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="label-caps">{label}</div>
      <div className="tabular mt-0.5 truncate font-display text-lg font-semibold leading-tight text-ink">{value}</div>
      {sub !== undefined && <div className="tabular truncate font-mono text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
      <h3 className="label-caps !text-dim">{children}</h3>
      {right}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded border border-dashed border-line px-4 py-8 text-center text-sm text-faint">{children}</div>;
}

// Two-step confirm for destructive actions: first click arms, second click fires.
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = "Confirm",
  className = "btn btn-danger",
  disabled,
  title,
}: {
  onConfirm: () => void;
  children: ReactNode;
  confirmLabel?: string;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className} ${armed ? "hazard !border-stop !text-stop" : ""}`}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

export function JsonBlock({ value, max = 4000 }: { value: unknown; max?: number }) {
  let text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  if (text === undefined) text = "";
  const clipped = text.length > max;
  return (
    <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-[3px] border border-line bg-void p-2 font-mono text-[11.5px] leading-relaxed text-dim">
      {clipped ? `${text.slice(0, max)}\n… ${text.length - max} more characters` : text}
    </pre>
  );
}

export const CAP_TONE: Record<string, { label: string; cls: string; hint: string }> = {
  enforced: { label: "Enforced", cls: "border-go/50 text-go bg-go/10", hint: "Checked in code outside the model; agents cannot change it." },
  cooperative: { label: "Cooperative", cls: "border-warn/50 text-warn bg-warn/10", hint: "Applied at the next safe boundary; in-flight work finishes first." },
  limited: { label: "Limited", cls: "border-limit/50 text-limit bg-limit/10", hint: "Partially enforced; read the mechanism." },
  observed: { label: "Observed", cls: "border-wait/50 text-wait bg-wait/10", hint: "Platform behaviour this app relies on but does not control." },
  unavailable: { label: "Unavailable", cls: "border-stop/50 text-stop bg-stop/10 line-through decoration-stop/60", hint: "No mechanism exists; requests needing it fail closed." },
};

export function CapBadge({ status }: { status: string }) {
  const t = CAP_TONE[status] ?? { label: status, cls: "border-line text-dim", hint: "" };
  return (
    <span title={t.hint} className={`inline-flex shrink-0 items-center rounded-[3px] border px-1.5 py-px font-display text-[10.5px] font-semibold uppercase tracking-[0.12em] ${t.cls}`}>
      {t.label}
    </span>
  );
}
