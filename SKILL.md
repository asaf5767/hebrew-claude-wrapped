---
name: claude-wrapped-he
description: Use when someone says "claude wrapped", "/claude-wrapped-he", "תכין לי wrapped", "סיכום שנה עם Claude", "השנה שלי עם Claude", "create me a wrapped", or asks for a Hebrew, Spotify-Wrapped-style recap of how they used Claude Code. Reads the local Claude Code history on this computer and builds a Hebrew (RTL) story page with music, a quiz, receipts, a Claude personality and Instagram-ready share cards. Nothing is uploaded.
argument-hint: [--year 2026] [--name דנה] [--gender m|f]
---

# Claude Wrapped בעברית

1. Check Node 18+ is installed: `node --version`. If missing, tell the user to install Node LTS from nodejs.org and stop.
2. Run it right away (pass `--name`, `--gender m|f` or `--year` only if the user gave them; the page asks for gender on the cover):
   ```bash
   node "<this skill folder>/scripts/wrapped.mjs"
   ```
   It prints progress (in Hebrew) to stderr and the page path to stdout, then opens the page in the browser. Big histories take a minute or two.
3. Read `claude-wrapped-he-<year>.json` next to the page and give a short, fun teaser in Hebrew without spoilers (hours, top model, "יש אישיות שמחכה לך בסוף"). Give the file path. Tell them to turn on the sound 🎧 and use the "לסטורי 📲" buttons to share on Instagram.
4. Exit code 2 means no Claude Code history for that year on this computer. In early January, try `--year` with last year.
5. If `coverage.partial` is true: Claude Code deletes sessions older than 30 days by default. Adding `"cleanupPeriodDays": 400` to `~/.claude/settings.json` keeps a full year next time. Don't change it for them unless they ask.

Options: `--out <dir>` (default `~/claude-wrapped/`), `--no-open`, `--music <file.mp3>`, `--no-music`, `--demo`.

Privacy: reads only `~/.claude/projects/**/*.jsonl` (or `CLAUDE_CONFIG_DIR`). The page shows the first prompt, project names and top words; the share cards never do.
