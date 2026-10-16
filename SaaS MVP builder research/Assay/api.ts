const branch = (window as any).__BRANCH__ as string | undefined;

export function url(path: string, params: Record<string, string> = {}) {
  const search = new URLSearchParams(params);
  if (branch) search.set("branch", branch);
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export async function getJSON<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url(path, params), { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${path} responded ${res.status}`);
  return (await res.json()) as T;
}

export async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(url(path), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((payload as any).error ?? `${path} responded ${res.status}`);
  return payload as T;
}
