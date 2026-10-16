import io
import json
import os
import re
import sqlite3
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import quote, urljoin

import requests
from pypdf import PdfReader, PdfWriter

DB_PATH = "/storage/foia/foia.db"
TEXT_DIR = "/storage/foia/text"
PDF_DIR = "/storage/foia/pdf"
MAX_NEW_PER_SOURCE = 15
MAX_PDF_BYTES = 80_000_000
MAX_TEXT_PAGES = 60
# Claude's PDF input limit is 100 pages / 32MB, so scanned PDFs are trimmed for analysis.
MAX_STORED_PDF_PAGES = 40
MAX_STORED_PDF_BYTES = 25_000_000
MAX_TEXT_CHARS = 120_000

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}

# The step must exit before its 300s timeout, or the run fails and volume changes are discarded.
DEADLINE = time.monotonic() + 220


class OutOfTime(Exception):
    pass


def check_time():
    if time.monotonic() > DEADLINE:
        raise OutOfTime()


def db_init():
    os.makedirs(TEXT_DIR, exist_ok=True)
    os.makedirs(PDF_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            source TEXT NOT NULL,
            title TEXT NOT NULL,
            page_url TEXT,
            doc_url TEXT NOT NULL,
            published TEXT,
            fetched_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            text_path TEXT,
            text_chars INTEGER,
            pdf_path TEXT,
            summary TEXT,
            interest_score INTEGER,
            flags TEXT,
            analyzed_at TEXT,
            error TEXT
        )
    """)
    try:
        conn.execute("ALTER TABLE documents ADD COLUMN pdf_path TEXT")
    except sqlite3.OperationalError:
        pass
    try:
        conn.execute("ALTER TABLE documents ADD COLUMN indexed INTEGER NOT NULL DEFAULT 0")
    except sqlite3.OperationalError:
        pass
    conn.execute("CREATE TABLE IF NOT EXISTS cursors (name TEXT PRIMARY KEY, offset INTEGER NOT NULL)")
    # Earlier runs marked scanned PDFs 'skipped'; delete so they are refetched for PDF analysis.
    conn.execute("DELETE FROM documents WHERE status='skipped'")
    conn.execute("UPDATE documents SET status='pending', error=NULL WHERE status='error'")
    # An earlier FBI Vault scrape captured a footer link to an unrelated fbijobs.gov PDF.
    conn.execute("DELETE FROM documents WHERE doc_url LIKE '%fbijobs.gov%'")
    conn.commit()
    return conn


def doc_id(url):
    import hashlib
    return hashlib.sha256(url.encode()).hexdigest()[:16]


def get(url, **kw):
    return requests.get(url, headers=UA, timeout=90, **kw)


def known(conn, url):
    return conn.execute("SELECT 1 FROM documents WHERE id=?", (doc_id(url),)).fetchone() is not None


def insert(conn, did, source, title, page_url, doc_url, published, status, text_path, text_chars, pdf_path):
    conn.execute(
        "INSERT OR IGNORE INTO documents (id, source, title, page_url, doc_url, published, fetched_at, status, text_path, text_chars, pdf_path) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (did, source, title[:300], page_url, doc_url, published,
         datetime.now(timezone.utc).isoformat(), status, text_path, text_chars, pdf_path),
    )
    conn.commit()


def store_text_doc(conn, source, title, page_url, doc_url, published, text, counters):
    did = doc_id(doc_url)
    text = re.sub(r"[ \t]+", " ", text).strip()[:MAX_TEXT_CHARS]
    path = f"{TEXT_DIR}/{did}.txt"
    with open(path, "w") as f:
        f.write(text)
    insert(conn, did, source, title, page_url, doc_url, published, "pending", path, len(text), None)
    counters["pending"] = counters.get("pending", 0) + 1
    print(f"[{source}] stored text: {title[:80]}", file=sys.stderr)


def store_pdf_doc(conn, source, title, page_url, doc_url, published, content, counters):
    did = doc_id(doc_url)
    reader = PdfReader(io.BytesIO(content))
    parts = []
    for page in reader.pages[:MAX_TEXT_PAGES]:
        try:
            parts.append(page.extract_text() or "")
        except Exception:
            continue
    text = re.sub(r"[ \t]+", " ", "\n".join(parts)).strip()[:MAX_TEXT_CHARS]
    if len(text) >= 200:
        path = f"{TEXT_DIR}/{did}.txt"
        with open(path, "w") as f:
            f.write(text)
        insert(conn, did, source, title, page_url, doc_url, published, "pending", path, len(text), None)
        counters["pending"] = counters.get("pending", 0) + 1
        print(f"[{source}] stored text: {title[:80]}", file=sys.stderr)
        return
    # Scanned image PDF: keep a trimmed copy for direct PDF analysis by the model.
    writer = PdfWriter()
    for page in reader.pages[:MAX_STORED_PDF_PAGES]:
        writer.add_page(page)
    buf = io.BytesIO()
    writer.write(buf)
    data = buf.getvalue()
    if len(data) > MAX_STORED_PDF_BYTES:
        insert(conn, did, source, title, page_url, doc_url, published, "skipped_too_large", None, 0, None)
        counters["skipped"] = counters.get("skipped", 0) + 1
        print(f"[{source}] trimmed PDF still too large, skipped: {title[:80]}", file=sys.stderr)
        return
    pdf_path = f"{PDF_DIR}/{did}.pdf"
    with open(pdf_path, "wb") as f:
        f.write(data)
    insert(conn, did, source, title, page_url, doc_url, published, "pending", None, 0, pdf_path)
    counters["pending"] = counters.get("pending", 0) + 1
    print(f"[{source}] stored scanned PDF ({len(data)} bytes): {title[:80]}", file=sys.stderr)


def fetch_pdf_doc(conn, source, title, page_url, doc_url, published, counters):
    if known(conn, doc_url):
        return False
    check_time()
    try:
        r = get(doc_url, stream=True)
        r.raise_for_status()
        length = int(r.headers.get("Content-Length") or 0)
        if length > MAX_PDF_BYTES:
            raise ValueError(f"PDF too large ({length} bytes, skipped without download)")
        content = b""
        for chunk in r.iter_content(1_000_000):
            content += chunk
            if len(content) > MAX_PDF_BYTES:
                raise ValueError("PDF too large")
        store_pdf_doc(conn, source, title, page_url, doc_url, published, content, counters)
        return True
    except Exception as e:
        print(f"[{source}] failed {doc_url}: {e}", file=sys.stderr)
        counters["errors"] = counters.get("errors", 0) + 1
        return False


def scrape_fbi_vault(conn, counters):
    rss = get("https://vault.fbi.gov/recently-added/RSS").text
    root = ET.fromstring(rss)
    added = 0
    for item in root.iter("item"):
        if added >= MAX_NEW_PER_SOURCE:
            break
        title = (item.findtext("title") or "FBI Vault document").strip()
        link = (item.findtext("link") or "").strip()
        pub = (item.findtext("pubDate") or "").strip()
        if not link:
            continue
        try:
            page = get(link).text
        except Exception:
            continue
        pdfs = [u for u in re.findall(r'href="([^"]+(?:at_download/file|\.pdf))"', page)
                if urljoin(link, u).startswith("https://vault.fbi.gov/")]
        for pdf in pdfs[:3]:
            pdf_url = urljoin(link, pdf)
            if fetch_pdf_doc(conn, "FBI Vault", title, link, pdf_url, pub, counters):
                added += 1
                break
        time.sleep(1)


def scrape_nara_jfk(conn, counters):
    page_url = "https://www.archives.gov/research/jfk/release-2025"
    page = get(page_url).text
    links = re.findall(r'href="(/files/research/jfk/releases/[^"]+\.pdf)"', page)
    added = 0
    for href in links:
        if added >= MAX_NEW_PER_SOURCE:
            break
        pdf_url = urljoin("https://www.archives.gov", href.replace(" ", "%20"))
        if known(conn, pdf_url):
            continue
        name = href.rsplit("/", 1)[-1]
        if fetch_pdf_doc(conn, "NARA JFK Release", f"JFK record {name}", page_url, pdf_url, "2025", counters):
            added += 1
        time.sleep(1)


def get_cursor(conn, name):
    row = conn.execute("SELECT offset FROM cursors WHERE name=?", (name,)).fetchone()
    return row[0] if row else 0


def set_cursor(conn, name, offset):
    conn.execute("INSERT INTO cursors (name, offset) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET offset=excluded.offset", (name, offset))
    conn.commit()


def scrape_internet_archive(conn, counters, source_label, query, sort="publicdate desc"):
    # archive.org mirrors declassified releases with OCR text derivatives. A persistent
    # per-query cursor pages deeper into results on every run instead of rechecking page 1.
    cursor_name = f"ia:{source_label}"
    offset = get_cursor(conn, cursor_name)
    rows = 50
    url = ("https://archive.org/advancedsearch.php?q=" + quote(query) +
           "&fl[]=identifier&fl[]=title&fl[]=publicdate&sort[]=" + quote(sort) +
           f"&rows={rows}&start={offset}&output=json")
    resp = get(url).json()["response"]
    docs = resp["docs"]
    if not docs and offset > 0:
        # Reached the end of the result set; restart from the top to pick up new items.
        set_cursor(conn, cursor_name, 0)
        return
    seen = 0
    added = 0
    for d in docs:
        seen += 1
        if added >= MAX_NEW_PER_SOURCE:
            seen -= 1
            break
        ident = d["identifier"]
        page_url = f"https://archive.org/details/{ident}"
        text_url = f"https://archive.org/download/{ident}/{ident}_djvu.txt"
        if known(conn, text_url):
            continue
        check_time()
        try:
            r = get(text_url)
            if r.status_code != 200 or len(r.text.strip()) < 200:
                # No OCR derivative yet; try again on a later run.
                continue
            title = d.get("title") or ident
            if isinstance(title, list):
                title = title[0]
            store_text_doc(conn, source_label, title, page_url, text_url,
                           (d.get("publicdate") or "")[:10], r.text, counters)
            added += 1
        except Exception as e:
            print(f"[{source_label}] failed {ident}: {e}", file=sys.stderr)
            counters["errors"] = counters.get("errors", 0) + 1
        time.sleep(0.5)
    set_cursor(conn, cursor_name, offset + seen)


def scrape_federal_register(conn, counters):
    url = ("https://www.federalregister.gov/api/v1/documents.json"
           "?conditions[type][]=PRESDOCU&order=newest&per_page=20"
           "&fields[]=title&fields[]=html_url&fields[]=raw_text_url"
           "&fields[]=publication_date&fields[]=subtype")
    data = get(url).json()
    added = 0
    for d in data.get("results", []):
        if added >= MAX_NEW_PER_SOURCE:
            break
        raw = d.get("raw_text_url")
        if not raw or known(conn, raw):
            continue
        try:
            text = get(raw).text
            subtype = d.get("subtype") or "Presidential document"
            store_text_doc(conn, "White House (Federal Register)",
                           f"{subtype}: {d['title']}", d.get("html_url"), raw,
                           d.get("publication_date"), text, counters)
            added += 1
        except Exception as e:
            print(f"[federal register] failed {raw}: {e}", file=sys.stderr)
            counters["errors"] = counters.get("errors", 0) + 1


def main():
    conn = db_init()
    counters = {}
    scrapers = [
        ("fbi", lambda: scrape_fbi_vault(conn, counters)),
        ("nara", lambda: scrape_nara_jfk(conn, counters)),
        ("cia-archive", lambda: scrape_internet_archive(
            conn, counters, "CIA (Internet Archive)",
            'creator:"Central Intelligence Agency" AND mediatype:texts')),
        ("nsa-archive", lambda: scrape_internet_archive(
            conn, counters, "NSA (Internet Archive)",
            'creator:"National Security Agency" AND mediatype:texts')),
        ("mkultra", lambda: scrape_internet_archive(
            conn, counters, "MKUltra",
            '(title:"MKULTRA" OR title:"MK-ULTRA" OR title:"behavioral modification") AND mediatype:texts',
            sort="downloads desc")),
        ("ufo", lambda: scrape_internet_archive(
            conn, counters, "UFO / Project Blue Book",
            '(title:"Project Blue Book" OR title:"unidentified flying object" OR title:"unidentified aerial") AND mediatype:texts',
            sort="downloads desc")),
        ("jfk-assassination", lambda: scrape_internet_archive(
            conn, counters, "JFK Assassination",
            '(title:"JFK assassination" OR title:"Warren Commission" OR title:"Lee Harvey Oswald" OR collection:jfkassassinationfiles) AND mediatype:texts',
            sort="downloads desc")),
        ("nine-eleven", lambda: scrape_internet_archive(
            conn, counters, "9/11 Commission",
            '(title:"9/11 Commission" OR title:"September 11 attacks" OR title:"9-11 Commission") AND mediatype:texts',
            sort="downloads desc")),
        ("fedreg", lambda: scrape_federal_register(conn, counters)),
    ]
    for name, fn in scrapers:
        try:
            fn()
        except OutOfTime:
            print(f"[{name}] time budget exhausted; stopping this run cleanly", file=sys.stderr)
            break
        except Exception as e:
            print(f"[{name}] scraper failed: {e}", file=sys.stderr)
            counters["errors"] = counters.get("errors", 0) + 1
    pending = conn.execute("SELECT COUNT(*) FROM documents WHERE status='pending'").fetchone()[0]
    total = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
    result = {"new_pending": counters.get("pending", 0), "skipped": counters.get("skipped", 0),
              "fetch_errors": counters.get("errors", 0), "total_documents": total, "pending_analysis": pending}
    print(json.dumps(result))


if __name__ == "__main__":
    main()
