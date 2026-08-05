Serves an interactive circle-mesh page — a standalone port of the `InteractiveCircleMeshPage`
component that was removed from the 3B repo in [tines/3B#8692](https://github.com/tines/3B/pull/8692).

A single [Circle mesh](<Circle mesh/README.md>) react step renders the whole thing at
`/w2w`, restricted to members of the space. There are no external services,
connectors, or side effects; all animation and audio runs client-side.
