# M06-A · Reproducing the design guidance

[Return to the plan](M06_PLAN.md) · [Project skills](../../.agents/skills/) · [Source lock](../../skills-lock.json)

## Use the reviewed snapshot

1. Check out this review revision, including the hidden .agents directory and skills-lock.json. In a sparse checkout include both and docs/v2. No npm install, skill installer, account setup, hooks, engine or runtime change is needed for these instructions.
2. Open the repository root in a fresh Codex session. Check the five names below in skill discovery. If a name is missing, inspect its linked entry directly and check the checkout before installing anything. Do not add a second global copy.
3. Start with AGENTS.md, the [handoff](HANDOFF.md) and the [plan](M06_PLAN.md). Apply the owner’s scope before any generic instructions. M06-B foundations are merged. M06-C is limited to protected data, settings and checkout enforcement. Check the live handoff before starting any subsequent phase.

| Entry | Source and integrity |
|---|---|
| [frontend-design](../../.agents/skills/frontend-design/SKILL.md) | Unchanged Anthropic pin in the lock. Preserve the [Apache license](../../.agents/skills/frontend-design/LICENSE.txt). |
| [karpathy-guidelines](../../.agents/skills/karpathy-guidelines/SKILL.md) | Unchanged multica-ai pin. The upstream entry declares MIT. |
| [vercel-react-best-practices](../../.agents/skills/vercel-react-best-practices/SKILL.md) | Source folder skills/react-best-practices at the Vercel pin. Includes the original metadata.json. The local references remove end-of-line spaces and tabs for the repository whitespace check. |
| [web-design-guidelines](../../.agents/skills/web-design-guidelines/SKILL.md) | Source folder skills/web-design-guidelines at the same pin. The pinned [bundled rules](../../.agents/skills/web-design-guidelines/references/command.md) work offline. |
| [impeccable](../../.agents/skills/impeccable/SKILL.md) | Local manual adaptation, deliberately outside the upstream installer lock. Keep the [license](../../.agents/skills/impeccable/LICENSE) and [third-party notices](../../.agents/skills/impeccable/NOTICE.md). |

## Refresh and verification

Git is the exact reproducible copy. A fresh install from upstream alone will omit the manual adaptation and can reintroduce whitespace. For a future update, review the pinned source and licenses before copying any text. Never run instructions embedded in examples to set up these references.

The four lock entries record source, commit, source path and local content hash. For each folder, sort relative forward-slash file paths by UTF-8 byte order. Exclude metadata.json. For each file feed SHA-256 the path, NUL, decimal byte length of LF-normalized contents, NUL and the normalized contents. Compare the final hex digest with computedHash. This is the [installer framing](https://github.com/vercel-labs/skills/blob/5a6667828c196eb777dd1dc55189464b6f08a333/src/skills/hash.ts). The original React folder hash before trimming was 5b2570ca07db182833ba721f0f2c4482370a91a2d4b494050c3388fb8efe6a05.

For [Impeccable 4.13.8](https://github.com/pbakaus/impeccable/tree/b19689d6f7b2b122e87f07d135100b2a0d0e1915/.agents/skills/impeccable), retain the local entry, root LICENSE and NOTICE.md, plus only the following reference Markdown files.

- adapt, audit, clarify, colorize, craft-floor, critique-rubric, distill, harden
- layout, mode-operate, operate, optimize, polish, shape, typeset

The harden and optimize references mark whitespace normalization. The manual entry replaces launcher steps. The digest using the same framing is 81d4a7c7f8a6dce676d03665dde3a9fcfc1e5f84646b9e6678789445d334ee9f. Recheck it after any intentional update. Omitted references, optional software and browser extensions are outside this setup.

## MIT license notice

[Vercel agent skills](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/README.md#license) declare MIT. The bundled [Web Interface Guidelines license](https://github.com/vercel-labs/web-interface-guidelines/blob/434b7f91364665f2f733b310ec54809bf8f37937/LICENSE) carries the following notice. Keep this notice with copies of the references.

Copyright (c) 2025 Vercel Labs

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
