Independent React frontend at `/blog-editor`, restricted to space members. Uses the current React template and direct HTTP calls to `/blog-api` with a runtime-generated, branch-aware path. No downstream steps.

Supports listing, creating, editing, previewing, publishing and deleting posts. Markdown is rendered with react-markdown without raw HTML. Shows request errors and warns before discarding unsaved changes.
