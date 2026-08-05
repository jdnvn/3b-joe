export function getPlayerId() {
  let id = localStorage.getItem("chess-player-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("chess-player-id", id);
  }
  return id;
}

export function getApiUrl(params: Record<string, string>) {
  const branch = new URLSearchParams(window.location.search).get("branch");
  const search = new URLSearchParams(params);
  if (branch) search.set("branch", branch);
  return `/games/api?${search.toString()}`;
}

export async function fetchJson(url: string, options?: RequestInit): Promise<any | null> {
  try {
    const res = await fetch(url, options);
    if (!res.ok || res.status === 204) return null;
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
