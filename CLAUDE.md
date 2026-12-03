# Claude Wrapped בעברית — notes for Claude

This repo builds a Hebrew, Spotify-Wrapped-style recap of the user's Claude Code history.

If the user asks for a wrapped ("תכין לי Wrapped", "create me a wrapped", "/claude-wrapped-he"):
follow `SKILL.md` and the "🤖 For Claude and other AI agents" section at the end of `README.md`.
From inside this folder the command is simply:

```bash
node scripts/wrapped.mjs            # add --name / --gender m|f only if the user told you
```

- It must run on the user's own computer: it reads `~/.claude/projects/**/*.jsonl`. Nothing is uploaded.
- Reply in Hebrew with a short teaser (no spoilers), the file path, and "תדליקו סאונד 🎧".

Code map: `scripts/wrapped.mjs` scans history and writes the page; `assets/template.html` is the story player,
share cards and music engine (data and `assets/music.mp3` are inlined into one HTML file); `demo.html` is a demo with made-up data.
