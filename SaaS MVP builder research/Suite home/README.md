The shop window for the three products in this workflow, served at `/suite`.

It renders the pitch — what each app replaces, roughly what that licence costs a mid-market security team, and which steps make it up — and pulls live numbers from [Gatekeeper read](<../Gatekeeper read/script.ts>), [Assay read](<../Assay read/script.ts>), and [Beacon read](<../Beacon read/script.ts>) so the cards show the actual state of each app rather than screenshots.

Nothing here writes. It is a React step ([App.tsx](App.tsx)) that fetches the three read APIs from the browser, so it renders immediately and fills in as the data arrives.
