JSON API for managing blog posts stored in the `blog-posts` volume.

**Route:** `/blog-data` (space-authenticated)

**Actions** (via `?action=` query param):
| Action | Method | Description |
|--------|--------|-------------|
| `list` | GET | List all posts, sorted by most recent |
| `get` | GET | Get a single post (`&id=...`) |
| `save` | POST | Create or update a post (JSON body with `id`, `title`, `slug`, `content`, `published`) |
| `delete` | GET | Delete a post (`&id=...`) |

Posts are stored as individual JSON files in the `blog-posts` named volume.
