import concurrent.futures
import hashlib
import html
import json
import os
import re
import sqlite3
import sys
import time
from urllib.parse import urlsplit, urlunsplit

import requests

from sources import SOURCES

MAX_AGE_MS = 72 * 3600 * 1000
NOW_MS = int(time.time() * 1000)
DB_PATH = "/storage/news/news.db"
CHROMA_PATH = "/storage/news/chroma"
EMBED_MODEL = "text-embedding-3-small"
SIM_THRESHOLD = 0.55

# --- feed parsing ---

def decode(s):
    s = re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", s, flags=re.S)
    return html.unescape(s)

def strip_html(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", decode(s))).strip()

def tag(block, name):
    m = re.search(rf"<{name}[^>]*>(.*?)</{name}>", block, re.S | re.I)
    return m.group(1).strip() if m else ""

def parse_date(raw):
    from email.utils import parsedate_to_datetime
    from datetime import datetime
    try:
        return int(parsedate_to_datetime(raw).timestamp() * 1000)
    except Exception:
        pass
    try:
        return int(datetime.fromisoformat(raw.replace("Z", "+00:00")).timestamp() * 1000)
    except Exception:
        return None

def parse_feed(xml):
    items = []
    for b in re.findall(r"<(?:item|entry)[\s>].*?</(?:item|entry)>", xml, re.S | re.I):
        title = strip_html(tag(b, "title"))
        link = strip_html(tag(b, "link"))
        if not link:
            m = re.search(r'<link[^>]*href="([^"]+)"', b, re.I)
            link = decode(m.group(1)) if m else ""
        raw = tag(b, "pubDate") or tag(b, "published") or tag(b, "updated") or tag(b, "dc:date")
        published = parse_date(strip_html(raw)) if raw else None
        summary = strip_html(tag(b, "description") or tag(b, "summary") or tag(b, "content"))[:400]
        if title and link:
            items.append((title, link, published or NOW_MS, summary))
    return items

def canonical(link):
    try:
        p = urlsplit(link)
        return urlunsplit((p.scheme, p.netloc, p.path, "", ""))
    except Exception:
        return link

def fetch_feed(source, bias, feed):
    out = []
    try:
        r = requests.get(
            feed,
            timeout=15,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; CommonGroundBot/1.0)",
                "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            },
        )
        r.raise_for_status()
        for title, link, published, summary in parse_feed(r.text):
            if NOW_MS - published > MAX_AGE_MS or published > NOW_MS + 3_600_000:
                continue
            link = canonical(link)
            aid = hashlib.sha1(link.encode()).hexdigest()[:16]
            out.append({"id": aid, "source": source, "bias": bias, "title": title,
                        "link": link, "published": published, "summary": summary})
    except Exception as e:
        print(f"feed failed: {source} {feed}: {e}", file=sys.stderr)
    return out

def fetch_all():
    articles, seen = [], set()
    jobs = [(s, b, f) for s, b, feeds in SOURCES for f in feeds]
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        for batch in ex.map(lambda j: fetch_feed(*j), jobs):
            for a in batch:
                if a["id"] not in seen:
                    seen.add(a["id"])
                    articles.append(a)
    return articles

# --- embeddings (OpenAI) cached in a local Chroma volume ---

def embed_texts(texts):
    vecs = []
    for i in range(0, len(texts), 256):
        chunk = texts[i:i + 256]
        base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        r = requests.post(
            f"{base}/embeddings",
            headers={"Authorization": "Bearer placeholder"},
            json={"model": EMBED_MODEL, "input": chunk, "dimensions": 512},
            timeout=120,
        )
        r.raise_for_status()
        data = sorted(r.json()["data"], key=lambda d: d["index"])
        vecs.extend(d["embedding"] for d in data)
    return vecs

def get_embeddings(articles):
    import chromadb
    client = chromadb.PersistentClient(path=CHROMA_PATH)
    coll = client.get_or_create_collection("articles", metadata={"hnsw:space": "cosine"})
    ids = [a["id"] for a in articles]
    existing = {}
    for i in range(0, len(ids), 500):
        got = coll.get(ids=ids[i:i + 500], include=["embeddings"])
        for gid, emb in zip(got["ids"], got["embeddings"]):
            existing[gid] = list(emb)
    missing = [a for a in articles if a["id"] not in existing]
    print(f"embeddings: {len(existing)} cached, {len(missing)} new", file=sys.stderr)
    if missing:
        vecs = embed_texts([f'{a["title"]}. {a["summary"][:200]}' for a in missing])
        coll.upsert(
            ids=[a["id"] for a in missing],
            embeddings=vecs,
            metadatas=[{"published": a["published"]} for a in missing],
        )
        for a, v in zip(missing, vecs):
            existing[a["id"]] = v
    # Prune stale vectors so the volume doesn't grow without bound.
    keep = set(ids)
    all_ids = coll.get(include=[])["ids"]
    stale = [i for i in all_ids if i not in keep]
    for i in range(0, len(stale), 500):
        coll.delete(ids=stale[i:i + 500])
    return existing

# --- clustering ---

def cluster(articles, emb):
    def dot(a, b):
        return sum(x * y for x, y in zip(a, b))

    def norm(a):
        return dot(a, a) ** 0.5

    clusters = []  # each: {"articles": [...], "sum": vector}
    for art in sorted(articles, key=lambda a: -a["published"]):
        v = emb[art["id"]]
        nv = norm(v)
        best, best_sim = None, 0.0
        for c in clusters:
            s = dot(v, c["sum"]) / (nv * c["norm"] or 1.0)
            if s > best_sim:
                best, best_sim = c, s
        if best is not None and best_sim >= SIM_THRESHOLD:
            best["articles"].append(art)
            best["sum"] = [x + y for x, y in zip(best["sum"], v)]
            best["norm"] = norm(best["sum"])
        else:
            clusters.append({"articles": [art], "sum": list(v), "norm": nv})
    return clusters

# --- main ---

articles = fetch_all()
sources_ok = {a["source"] for a in articles}
print(f"fetched {len(articles)} articles from {len(sources_ok)}/{len(SOURCES)} sources", file=sys.stderr)
if len(articles) < 50:
    print("too few articles fetched; keeping previous data", file=sys.stderr)
    sys.exit(1)

embeddings = get_embeddings(articles)
clusters = cluster(articles, embeddings)

os.makedirs("/storage/news", exist_ok=True)
db = sqlite3.connect(DB_PATH)
db.execute("PRAGMA journal_mode = TRUNCATE")
db.executescript("""
  CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY, cluster_id TEXT NOT NULL, source TEXT NOT NULL, bias TEXT NOT NULL,
    title TEXT NOT NULL, link TEXT NOT NULL, published INTEGER NOT NULL, summary TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
""")
with db:
    db.execute("DELETE FROM articles")
    for c in clusters:
        cid = min(a["id"] for a in c["articles"])
        db.executemany(
            "INSERT INTO articles (id, cluster_id, source, bias, title, link, published, summary) VALUES (?,?,?,?,?,?,?,?)",
            [(a["id"], cid, a["source"], a["bias"], a["title"], a["link"], a["published"], a["summary"]) for a in c["articles"]],
        )
    db.execute("INSERT OR REPLACE INTO meta VALUES ('generated_at', ?)", (str(NOW_MS),))
    db.execute("INSERT OR REPLACE INTO meta VALUES ('source_count', ?)", (str(len(sources_ok)),))
db.close()

multi = sum(1 for c in clusters if len({a["source"] for a in c["articles"]}) >= 3)
print(json.dumps({"articles": len(articles), "sources": len(sources_ok),
                  "clusters": len(clusters), "multiSourceStories": multi}))
