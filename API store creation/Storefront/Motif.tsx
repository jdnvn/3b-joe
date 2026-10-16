export default function Motif({ motif, accent }: { motif: string; accent: string }) {
  const base = "absolute inset-0";

  if (motif === "grid") {
    return (
      <div
        className={base}
        style={{
          backgroundImage: `linear-gradient(${accent} 2px, transparent 2px), linear-gradient(90deg, ${accent} 2px, transparent 2px)`,
          backgroundSize: "22px 22px",
        }}
      />
    );
  }

  if (motif === "bars") {
    return (
      <div
        className={base}
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${accent} 0 14px, transparent 14px 34px)`,
        }}
      />
    );
  }

  if (motif === "dots") {
    return (
      <div
        className={base}
        style={{
          backgroundImage: `radial-gradient(${accent} 4px, transparent 5px)`,
          backgroundSize: "26px 26px",
        }}
      />
    );
  }

  if (motif === "dashes") {
    return (
      <div
        className={base}
        style={{
          backgroundImage: `repeating-linear-gradient(0deg, ${accent} 0 6px, transparent 6px 24px)`,
        }}
      />
    );
  }

  if (motif === "slash") {
    return (
      <div
        className={base}
        style={{
          backgroundImage: `repeating-linear-gradient(135deg, ${accent} 0 10px, transparent 10px 26px)`,
        }}
      />
    );
  }

  return (
    <div className={`${base} overflow-hidden`}>
      <div
        className="absolute -bottom-1/3 left-1/2 aspect-square w-[130%] -translate-x-1/2 rounded-full"
        style={{ backgroundColor: accent }}
      />
    </div>
  );
}
