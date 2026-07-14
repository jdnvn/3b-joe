import { useState, useMemo } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Item,
  ItemContent,
  ItemGroup,
  ItemTitle,
  ItemDescription,
  ItemSeparator,
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "./shadcn";
import { FileText, CalendarDays, ChevronLeft, Newspaper } from "lucide-react";
import { Button } from "./shadcn";

interface Note {
  filename: string;
  date: string;
  content: string;
}

function stripFrontmatter(content: string): string {
  return content.replace(/^---[\s\S]*?---\n*/, "").trim();
}

function renderMarkdown(md: string) {
  const lines = md.split("\n");
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("# ")) {
      elements.push(
        <h1 key={i} className="text-2xl font-bold mt-6 mb-3 text-foreground">
          {line.slice(2)}
        </h1>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2 key={i} className="text-xl font-semibold mt-5 mb-2 text-foreground">
          {line.slice(3)}
        </h2>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <h3 key={i} className="text-lg font-semibold mt-4 mb-2 text-foreground">
          {line.slice(4)}
        </h3>
      );
    } else if (line.startsWith("- **") || line.startsWith("- ")) {
      const text = line.slice(2);
      const boldMatch = text.match(/^\*\*(.+?)\*\*[:\s]*(.*)/);
      if (boldMatch) {
        elements.push(
          <div key={i} className="flex gap-2 ml-2 mb-2">
            <span className="text-primary mt-1.5 shrink-0">•</span>
            <span className="text-muted-foreground leading-relaxed">
              <strong className="text-foreground">{boldMatch[1]}</strong>
              {boldMatch[2] ? `: ${boldMatch[2]}` : ""}
            </span>
          </div>
        );
      } else {
        elements.push(
          <div key={i} className="flex gap-2 ml-2 mb-2">
            <span className="text-primary mt-1.5 shrink-0">•</span>
            <span className="text-muted-foreground leading-relaxed">{text}</span>
          </div>
        );
      }
    } else if (line.trim() === "") {
      elements.push(<div key={i} className="h-2" />);
    } else {
      elements.push(
        <p key={i} className="text-muted-foreground leading-relaxed mb-2">
          {line}
        </p>
      );
    }
  }

  return elements;
}

export default function App() {
  const notes: Note[] = useMemo(() => {
    try {
      return JSON.parse(window.__STDIN__ || "[]");
    } catch {
      return [];
    }
  }, []);

  const [selectedDate, setSelectedDate] = useState<string | null>(
    notes.length > 0 ? notes[0].date : null
  );

  const selectedNote = notes.find((n) => n.date === selectedDate);

  if (notes.length === 0) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyMedia>
              <Newspaper className="h-12 w-12 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No Notes Yet</EmptyTitle>
            <EmptyDescription>
              The daily HN analysis hasn't run yet. Notes will appear here after
              the first daily screenshot and analysis completes.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Newspaper className="h-6 w-6" />
            HN Daily Trends
          </h1>
          <p className="text-muted-foreground mt-1">
            AI-generated analysis of Hacker News — {notes.length} day
            {notes.length !== 1 ? "s" : ""} tracked
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6">
          {/* Sidebar - Date list */}
          <Card className="h-fit">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <CalendarDays className="h-4 w-4" />
                Daily Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 pb-2">
              <ItemGroup>
                {notes.map((note, idx) => {
                  const dateObj = new Date(note.date + "T12:00:00");
                  const formatted = dateObj.toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  return (
                    <div key={note.date}>
                      {idx > 0 && <ItemSeparator />}
                      <button
                        onClick={() => setSelectedDate(note.date)}
                        className="w-full text-left"
                      >
                        <Item
                          variant={
                            selectedDate === note.date ? "muted" : "default"
                          }
                          className="cursor-pointer"
                        >
                          <ItemContent>
                            <ItemTitle
                              className={
                                selectedDate === note.date
                                  ? "text-primary"
                                  : ""
                              }
                            >
                              {formatted}
                            </ItemTitle>
                            <ItemDescription>{note.date}</ItemDescription>
                          </ItemContent>
                        </Item>
                      </button>
                    </div>
                  );
                })}
              </ItemGroup>
            </CardContent>
          </Card>

          {/* Main content */}
          <Card>
            <CardContent className="p-6">
              {selectedNote ? (
                <div className="prose-sm">
                  {renderMarkdown(stripFrontmatter(selectedNote.content))}
                </div>
              ) : (
                <p className="text-muted-foreground">Select a date to read the analysis.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
