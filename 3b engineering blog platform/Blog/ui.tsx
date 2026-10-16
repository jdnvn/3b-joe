import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import logo from "./logo.svg" with { type: "text" };

export type PostSummary = {
  slug: string;
  title: string;
  author: string;
  excerpt: string;
  tags: string[];
  minutes: number;
  publishedAt: string;
  updatedAt: string;
};

export type PostFull = PostSummary & { body: string };

export const api = `${window.__ROUTE_PATH__}/api/posts`;

export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function Mark({ size = 16 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="inline-block shrink-0"
      dangerouslySetInnerHTML={{ __html: logo }}
    />
  );
}

export function Shell({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="min-h-screen font-sans text-[0.9375rem]">
      <div className="mx-auto max-w-[38rem] px-6 pb-32">
        <header className="flex items-center justify-between py-10">
          <Link to="/" className="group flex items-center gap-2.5">
            <Mark />
            <span className="text-muted transition-colors group-hover:text-ink">3b engineering</span>
          </Link>
          {action}
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
