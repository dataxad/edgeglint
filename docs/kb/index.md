# Knowledge base

Read the one-page designs first (`docs/one-page/`, one SVG per system, shown as artboards on the [edgeglint one-pagers](https://claude.ai/artifact/Hd9z2jbuytAiUTxecKZp7x) canvas, where comments are the review). Detail lives in the notes below. Rule: a PR that changes a system updates its page and note (#38).

## One-page designs
- [[one-page/privacy-solution]]: level 0 as deployed; the seven gates, the row, the read path, the level ladder, bot defence as an optional layer.
- [[one-page/cloudflare-join]]: steps 1 to 3 built, step 4 not (#60); which half edgeglint keeps, the table joined by path and day, the version on errors, the build order.

## System notes
- [[privacy-solution]]: sources, gate order, fields, levels, the bot-defence layer and the legal limits.
- [[cloudflare-join]]: steps 1 to 3 built, step 4 not (#60); the join to Cloudflare's HTTP analytics, fields that stop, sources and open checks.

## Live artifacts

Kept by `~/.claude/bin/artifact-keeper` from the registry `docs/artifacts.json`; a change to a page or a number is a generator PR (`scripts/canvas_artifact.py`, `scripts/dashboard_artifact.py`).

- [edgeglint one-pagers](https://claude.ai/artifact/Hd9z2jbuytAiUTxecKZp7x): the one-page designs as artboards, rendered from `docs/one-page/*.svg`.
- [edgeglint dashboard](https://claude.ai/artifact/P6qUw3WK3J862EHzurZErg): open issues, pull requests, milestones, merges, tags and the public mirror's parity, read from GitHub every hour.
