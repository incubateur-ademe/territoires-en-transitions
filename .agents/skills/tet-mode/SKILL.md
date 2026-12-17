---
name: tet-mode
description: "Autonomous mode of the Territoires en Transitions team: open the PR without waiting and close the loop on the Notion ticket after merge. Use only when the user invokes it explicitly (/tet-mode, $tet-mode)."
disable-model-invocation: true
---

# TeT mode

The user wants the change carried through to the end without asking at each step. The team conventions in `AGENTS.md` still apply. This mode adds:

- When the branch is ready, open the PR without waiting for a go-ahead, then watch it as `AGENTS.md` describes.
- Once the fix is merged, post a short, non-technical comment on the Notion ticket: what the problem was and how it was fixed. Leave out file, function and table names, since the ticket is read by people who don't read the code.
