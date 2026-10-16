"""Minimal chest graphics sourced from recurring developer discourse.

`text` is the whole graphic. `source` records the public phrase or discussion it came from so the
catalogue stays grounded in developer culture rather than invented slogan copy.

Ink belongs to the garment, not the design: every colourway gets its own print file, set in an ink
picked to pop against that specific muted colour. `GARMENTS[].id` is the contract shared with
Seed catalogue, which owns the matching Printful variant ids.
"""

GARMENTS = [
    {"id": "teal", "name": "Heather Deep Teal", "hex": "#315e62", "ink": "#ffbf9b"},
    {"id": "navy", "name": "Navy", "hex": "#18243d", "ink": "#ffd166"},
    {"id": "military", "name": "Military Green", "hex": "#59624c", "ink": "#a8dadc"},
    {"id": "berry", "name": "Berry", "hex": "#9b3458", "ink": "#86e8c0"},
    {"id": "mauve", "name": "Heather Mauve", "hex": "#a87583", "ink": "#17222c"},
    {"id": "asphalt", "name": "Asphalt", "hex": "#55565a", "ink": "#d3f26a"},
]

DESIGNS = [
    {
        "id": "forget-code-exists",
        "text": "forget that the code even exists",
        "source": "Karpathy's original definition of vibe coding",
    },
    {
        "id": "read-the-code",
        "text": "i read the code",
        "source": "The two sides of the agent-workflow argument on Hacker News",
    },
    {
        "id": "dont-read-the-code",
        "text": "i don't read the code",
        "source": "The two sides of the agent-workflow argument on Hacker News",
    },
    {
        "id": "just-use-postgres",
        "text": "just use postgres",
        "source": "Recurring Hacker News title and Postgres meme",
    },
    {
        "id": "rewrite-rust",
        "text": "rewrite it in rust",
        "source": "Recurring Hacker News title and RIIR meme",
    },
    {
        "id": "hello-world",
        "text": "you had me at hello world",
        "source": "The established Hello World programming pun",
    },
    {
        "id": "meat-proxy",
        "text": "meat proxy",
        "source": "Coined by Niklas Gruhn, August 2026; twice on the Hacker News front page",
    },
    {
        "id": "skip-permissions",
        "text": "--dangerously-skip-permissions",
        "source": "The Claude Code flag universally nicknamed YOLO mode",
    },
    {
        "id": "agent-wrangler",
        "text": "agent wrangler",
        "source": "The parallel-agent orchestration discourse",
    },
    {
        "id": "agent-follow-up",
        "text": "my agent will follow up",
        "source": "Original line in the agent-delegation genre",
    },
    {
        "id": "just-build-things",
        "text": "you can just build things",
        "source": "The 'you can just do things' line, in its builder form",
    },
]
