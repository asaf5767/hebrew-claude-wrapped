---
name: claude-wrapped-he
description: Use when someone says "claude wrapped בעברית", "/claude-wrapped-he", "סיכום שנה עם Claude", "השנה שלי עם Claude", or asks for a Hebrew, Spotify-Wrapped-style recap of how they used Claude Code. Reads the local Claude Code history on this computer and builds a Hebrew (RTL) story page with music, a quiz, a Shabbat check, receipts, a Claude personality and a shareable 1080x1920 card. Nothing is uploaded.
argument-hint: [--year 2026] [--name דנה]
---

# Claude Wrapped בעברית

1. Check Node 18+ is installed: `node --version`. If missing, tell the user to install Node LTS from nodejs.org and stop.
2. Run (pass `--year` / `--name` if the user gave them):
   ```bash
   node "<this skill folder>/scripts/wrapped.mjs"
   ```
   It prints progress (in Hebrew) to stderr and the page path to stdout, then opens the page in the browser.
3. Read `claude-wrapped-he-<year>.json` next to the page and give a short teaser in Hebrew without spoilers (hours, top model, "יש אישיות שמחכה לך בסוף"). Tell them to turn on the sound.
4. If `coverage.partial` is true: Claude Code deletes sessions older than 30 days by default. Adding `"cleanupPeriodDays": 400` to `~/.claude/settings.json` keeps a full year next time. Don't change it for them unless they ask.

Privacy: reads only `~/.claude/projects/**/*.jsonl` (or `CLAUDE_CONFIG_DIR`). The page shows the first prompt and project names; the share card does not.
