---
name: skill-creator
description: Write and improve 3B skills. Use when creating a new skill from scratch or refining an existing one — covers writing a description that triggers reliably, structuring clear instructions, and testing on realistic prompts.
---

# Writing a good skill

A 3B skill is custom instructions the AI loads on demand. It has three parts: a **name**, a **description** (when to use it), and the **instructions** (the reference the AI reads once the skill is in play). Get the description right and the instructions focused, and the skill earns its place.

## The description is the trigger

The AI decides whether to consult a skill from its name and description alone, so this is the highest-leverage text you’ll write. Put _all_ the “when to use this” information here, not in the body. State both **what the skill does** and **the specific situations that should pull it in**.

AIs tend to under-trigger skills — to not reach for one when it would help. Counter that by being a little pushy and concrete. Instead of “Guidance for building dashboards,” write “Guidance for building dashboards. Use this whenever the request involves dashboards, data visualisation, internal metrics, or displaying any kind of company data — even if the word ‘dashboard’ is never used.”

Note that simple, one-step requests may not trigger any skill, because the AI can just handle them directly. Skills earn their keep on complex, multi-step, or specialised tasks — write the description for those.

## Writing the instructions

- **Keep it focused.** Include what the AI can’t reliably infer on its own; cut throat-clearing. A tight, well-organised skill beats an exhaustive one.
- **Use the imperative.** “Read the API docs first,” not “The model should read the API docs.”
- **Define the output format** when it matters — give the exact template or structure you expect.
- **Show an example or two.** A concrete input → output pair teaches faster than a paragraph of rules.
- **Explain the why.** Today’s models have good judgement; tell them _why_ something matters and they generalise. Reserve hard “ALWAYS/NEVER” rules for genuine footguns — if you’re reaching for all-caps MUSTs, that’s usually a sign to reframe and explain the reasoning instead.

## 3B skills are markdown only

A 3B skill is instructions, not a bundle of scripts. If a task needs deterministic code, describe the approach inline (which library, the key calls, the gotchas) and have the AI write that code in a workflow step — don’t reference external script files, they won’t exist.

## Test and iterate

Write 2–3 realistic prompts — the kind of thing someone would actually type — and run the AI with the skill enabled. Watch where it goes wrong, then tighten the skill: generalise from the failure rather than patching the one example, remove instructions that send it down unproductive paths, and re-run. Repeat until it behaves the way you want across all your test prompts, not just one.

---

_Adapted by 3B from Anthropic’s “skill-creator” skill (github.com/anthropics/skills), © Anthropic PBC, licensed under Apache-2.0. Modified for 3B’s markdown-only skills._
