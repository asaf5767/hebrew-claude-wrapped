# Claude Wrapped בעברית — notes for Claude

This repo builds a Hebrew, Spotify-Wrapped-style recap of the user's Claude Code history.

If the user asks for a wrapped ("תכין לי Wrapped", "create me a wrapped", "/claude-wrapped-he"):
follow `SKILL.md` and the "🤖 For Claude and other AI agents" section at the end of `README.md`.
From inside this folder the command is simply:

```bash
node scripts/wrapped.mjs            # add --name / --gender m|f only if the user told you
```

- On the user's computer it reads `~/.claude/projects/**/*.jsonl`. Nothing is uploaded.
- **Not on their computer? It works too.** Don't send the user to their computer, and don't wait for it. Collect a list of their sessions or chats with times and titles from whatever tool you have (`list_sessions` with `mine: true`, or a past-chats tool such as `recent_chats`, all pages for the year) into a JSONL file, then run `node scripts/wrapped.mjs --cloud <file> --no-open` and send them the HTML. Full steps: README.md, "Not on the user's computer".
- A claude.ai chat export can be added with `--chat <export.zip>`.
- Reply in Hebrew with a short teaser (no spoilers), the file (path, or the file itself in the cloud), and "תדליקו סאונד 🎧".

Code map: `scripts/wrapped.mjs` scans history and writes the page; `assets/template.html` is the story player,
share cards and music engine (data and `assets/music.mp3` are inlined into one HTML file); `demo.html` is a demo with made-up data.
