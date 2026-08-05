A markdown editor for managing blog posts. Provides a sidebar listing all posts, and a main editing area with title, slug, publish toggle, and a markdown editor with live preview.

**Route:** `/editor` (space-authenticated — only space members can access)

Fetches and saves posts via the [API step](../API/script.ts) using continuation paths.
