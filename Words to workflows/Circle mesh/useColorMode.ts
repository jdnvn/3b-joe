import { useCallback, useEffect, useMemo, useState } from "react";

type Mode = "light" | "dark";

export function useColorMode() {
  const root = useMemo(() => document.documentElement, []);
  const media = useMemo(
    () => window.matchMedia("(prefers-color-scheme: dark)"),
    []
  );

  const [displayedMode, setDisplayedMode] = useState<Mode | null>(null);

  const displayColorMode = useCallback(
    (mode: Mode) => {
      root.style.colorScheme = mode;
      setDisplayedMode(mode);
    },
    [root]
  );

  const toggleColorMode = useCallback(() => {
    const current =
      root.style.colorScheme !== ""
        ? (root.style.colorScheme as Mode)
        : media.matches
          ? "dark"
          : "light";
    displayColorMode(current === "dark" ? "light" : "dark");
  }, [root, media, displayColorMode]);

  // Match on code, not key: on macOS Option composes a glyph (⇧⌥D → Î).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.shiftKey || !e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code !== "KeyD") return;
      e.preventDefault();
      toggleColorMode();
    };
    root.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      root.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [root, toggleColorMode]);

  useEffect(() => {
    const onMediaChange = (event: MediaQueryListEvent) =>
      displayColorMode(event.matches ? "dark" : "light");
    media.addEventListener("change", onMediaChange);
    return () => media.removeEventListener("change", onMediaChange);
  }, [media, displayColorMode]);

  useEffect(() => {
    displayColorMode(media.matches ? "dark" : "light");
  }, [displayColorMode, media]);

  return [displayedMode, toggleColorMode] as [Mode, () => void];
}
