#!/usr/bin/env node
// Claude Wrapped בעברית — סורק את היסטוריית Claude Code המקומית ובונה דף סיפור בעברית.
// קורא בלבד. שום דבר לא נשלח לשום מקום.
//
// מקורות: היסטוריית Claude Code במחשב (ברירת מחדל), סשנים בענן (--cloud), ייצוא צ'אטים מ-claude.ai (--chat).
// שימוש: node scripts/wrapped.mjs [--cloud sessions.jsonl] [--chat export.zip] [--local] [--tz Asia/Jerusalem]
//        [--year 2026] [--name אסף] [--gender m|f] [--music file.mp3] [--no-music] [--out <folder>] [--no-open] [--demo]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i !== -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const flag = k => argv.includes('--' + k);
const YEAR = parseInt(opt('year', new Date().getFullYear()), 10);
const NAME = opt('name', '');
const GENDER = ['m', 'f'].includes(opt('gender', '')) ? opt('gender') : '';
const OUT = path.resolve(opt('out', path.join(os.homedir(), 'claude-wrapped')));
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const log = (...a) => process.stderr.write(a.join(' ') + '\n');
const CLOUD = opt('cloud', '');
const CHAT = opt('chat', '');
// Cloud machines run on UTC. Without --tz, a UTC machine is assumed to be in Israel (this is the Hebrew edition).
const sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const TZ = opt('tz', '') || (/^(UTC|Etc\/UTC|Etc\/GMT)$/.test(sysTz) ? 'Asia/Jerusalem' : '');
if (TZ) process.env.TZ = TZ;

// ---------- helpers ----------
const GAP_CAP_MS = 10 * 60 * 1000; // הפסקה של יותר מ-10 דקות לא נספרת כזמן פעיל
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const words = s => (s.match(/\S+/g) || []).length;
const top = (o, n = 5) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

// Hebrew has no \b support in JS regex, so Hebrew words are matched as plain substrings.
const GENRES = [
  ['בונה אפליקציות ואתרים', /\b(build|app|website|landing|component|frontend|react|next\.?js|ui|feature|dashboard|game|prototype|mvp|page|admin|redesign|pricing|button|sheet|tab|editor|onboarding)\b|אתר|אפליקצי|דף נחיתה|קומפוננט|משחק|פיצ'ר/g],
  ['מתקן באגים', /\b(bug|error|fix|broken|crash|failing|not working|traceback|exception|debug)\b|באג|שגיאה|תקלה|לא עובד|נשבר|תתקן|לתקן/g],
  ['אוטומציות וסוכנים', /\b(automat\w*|workflow|n8n|zapier|make\.com|agents?|cron|webhook|integration|mcp|pipeline|bot|scrap\w*)\b|אוטומצי|סוכן|בוט|תהליך/g],
  ['כתיבה ותוכן', /\b(write|rewrite|script|post|linkedin|email|copy|blog|article|caption|newsletter|youtube|tweet|hook)\b|תכתוב|לכתוב|פוסט|מייל|תסריט|כתבה|מאמר|כותרת|רילס|תוכן/g],
  ['דאטה וניתוחים', /\b(data|analy[sz]e|analysis|csv|spreadsheet|excel|chart|report|metrics|sql|database|stats)\b|נתונים|דאטה|ניתוח|דוח|טבלה|אקסל|גרף/g],
  ['מחקר ולמידה', /\b(research|explain|what is|how does|how do|learn|compare|summari[sz]e|understand|strategy|review|feedback|insights|retrospective)\b|תסביר|להסביר|מה זה|איך|ללמוד|מחקר|תסכם|השוואה/g],
  ['עיצוב ומדיה', /\b(design|logo|thumbnail|image|video|animation|color|font|style|brand|figma|photo|music|reels?|subtitles?|captions?|motion)\b|עיצוב|לוגו|תמונה|וידאו|סרטון|צבע|פונט|אנימציה/g],
  ['דבאופס והגדרות', /\b(deploy|install|setup|config\w*|server|docker|git|github|vercel|env|ssh|aws|domain|dns|ci|tests?|load test|monitoring|observability|reliability)\b|התקנה|להתקין|שרת|הגדרות|דיפלוי/g],
];
function genre(text) {
  const t = (text || '').toLowerCase();
  let best = 0, g = 'כל השאר';
  for (const [name, re] of GENRES) { const m = t.match(re); if (m && m.length > best) { best = m.length; g = name; } }
  return g;
}

const LANGS = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', ipynb: 'Python', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  c: 'C', cpp: 'C++', cs: 'C#', php: 'PHP', dart: 'Dart', vue: 'Vue', svelte: 'Svelte',
  html: 'HTML', css: 'CSS', scss: 'CSS', md: 'Markdown', mdx: 'Markdown', json: 'JSON', yaml: 'YAML', yml: 'YAML',
  sql: 'SQL', sh: 'Shell', bash: 'Shell', ps1: 'PowerShell', svg: 'SVG', toml: 'TOML',
};

function prettyModel(id) {
  let m = id.match(/claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?:-|$)/i);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? '.' + m[3] : ''}`;
  m = id.match(/claude-(\d+)(?:-(\d))?-(opus|sonnet|haiku)/i);
  if (m) return `${m[3][0].toUpperCase()}${m[3].slice(1)} ${m[1]}${m[2] ? '.' + m[2] : ''}`;
  return id;
}

// Words too common to be "your word of the year".
const STOP = new Set(`את של על עם זה זאת הזה הזאת האלה אלה לא כן אני אתה הוא היא אנחנו הם הן מה איך למה גם רק כל יש אין אם או אבל כי
שלי שלך שלו שלה שלנו לי לך לו לה לנו אותו אותה אותם עוד כמו יותר פה שם אז היה להיות צריך צריכה רוצה אפשר איזה איפה מתי היום עכשיו
אחרי לפני משהו דבר כלום בתוך ממש בדיוק עדיין שזה זהו תעשה תעשי תן תני בוא בואו שאני שאתה אותי אותך כאן הנה ככה וגם שיהיה יהיה
the and for that this with you are can not but have from what how all use make its it's was will just also should would could like
want need into there then them they your our about when which some more any only one get let see now don't i'm can't here what's
please thanks yes sure okay com www http https`.split(/\s+/));
const EMOJI = /\p{Extended_Pictographic}/gu;

// ---------- aggregate ----------
const A = {
  prompts: 0, promptWords: 0, claudeWords: 0, sessions: 0,
  hebrew: 0, english: 0, mixed: 0,
  models: {}, tools: {}, skills: {}, projects: {}, genres: {}, langs: {},
  hours: Array(24).fill(0), weekdays: Array(7).fill(0), days: {},
  months: Array(12).fill(0), words: {}, repeats: {}, questions: 0, emojis: 0, images: 0,
  latest: null, longestSession: null, files: new Set(),
  receipts: { please: 0, thanks: 0, sorry: 0, yalla: 0, achi: 0, haha: 0, swears: 0, pushback: 0, wow: 0, absolutelyRight: 0, interrupts: 0 },
  gitCommits: 0, linesWritten: 0, subagents: 0, webSearches: 0,
  firstPrompt: null, longestPrompt: 0,
  // cloud sessions (activity measured in sessions, not prompts)
  sHours: Array(24).fill(0), sWeekdays: Array(7).fill(0), sMonths: Array(12).fill(0), sLatest: null, titleWords: {},
  devices: {}, efforts: {}, costUsd: 0, costN: 0, outTokens: 0, cloudSessions: 0, chats: 0,
};
const seenSess = new Set();
const day = dk => (A.days[dk] ||= { prompts: 0, sessions: 0, minutes: 0 });
const markMinutes = (from, to) => { for (let m = Math.floor(from / 60000); m <= Math.floor(to / 60000); m++) minutes.add(m); };
const lateScore = d => { const mins = d.getHours() * 60 + d.getMinutes(); return d.getHours() < 6 ? 2000 + mins : mins; };
const lateRec = d => ({ score: lateScore(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, date: dayKey(d), late: d.getHours() < 6 });
const minutes = new Set(); // wall-clock minutes with activity (parallel sessions counted once)
const seenMsg = new Set();

function scorePrompt(p, d) {
  const low = p.toLowerCase();
  const R = A.receipts;
  if (/\b(please|pls|plz)\b|בבקשה|בבקשתך/.test(low)) R.please++;
  if (/\b(thanks?|thank you|thx|ty)\b|תודה|תנקס|אלוף|אלופה/.test(low)) R.thanks++;
  if (/\b(sorry|my bad)\b|סליחה|סורי|מצטער|מצטערת/.test(low)) R.sorry++;
  if (/יאללה|\byalla\b/.test(low)) R.yalla++;
  if (/(^|[\s,.!?])(אחי|אחשלי|אחותי|גבר|בוס|נשמה)([\s,.!?]|$)|\b(bro|dude)\b/.test(low)) R.achi++;
  if (/חח+|\b(lol|lmao|haha)\b/.test(low)) R.haha++;
  if (/\b(wtf|ffs|fuck\w*|shit\w*|damn)\b|לעזאזל|מה הבעיה שלך|יא חתיכת|אוףף*|פאק/.test(low)) R.swears++;
  if (/\b(try again|still (not|broken)|doesn'?t work|that'?s wrong|nope)\b|עדיין לא עובד|לא עובד|זה לא מה שביקשתי|שוב|לא נכון|תנסה שוב/.test(low)) R.pushback++;
  if (/\b(wow|amazing|perfect|awesome|love it|nailed it)\b|וואו|מושלם|מדהים|אש|פצצה|תותח|גאון|וואלה/.test(low)) R.wow++;

  const he = (p.match(/[א-ת]/g) || []).length;
  const en = (p.match(/[A-Za-z]/g) || []).length;
  if (he + en >= 3) { const r = he / (he + en); if (r > 0.7) A.hebrew++; else if (r < 0.15) A.english++; else A.mixed++; }

  const w = words(p);
  A.promptWords += w;
  if (w > A.longestPrompt) A.longestPrompt = w;
  A.prompts++;
  A.hours[d.getHours()]++;
  A.weekdays[d.getDay()]++;
  const dk = dayKey(d);
  day(dk).prompts++;
  A.months[d.getMonth()]++;
  if (p.includes('?')) A.questions++;
  A.emojis += (p.match(EMOJI) || []).length;
  // latest-night prompt: 00:00-05:59 counts as "late", later beats earlier
  if (!A.latest || lateScore(d) > A.latest.score) A.latest = lateRec(d);
  // word of the year: skip long pastes (code, logs)
  if (w <= 150) for (const t of low.match(/[\p{L}][\p{L}'׳"-]{2,}/gu) || []) if (!STOP.has(t) && !/^https?/.test(t)) inc(A.words, t);
  // the prompt you keep sending ("תמשיך", "yes", "go on")
  const norm = low.replace(/[.!,]+$/g, '').trim();
  if (w <= 4 && norm.length <= 30 && !norm.startsWith('/')) inc(A.repeats, norm);
}

function humanText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  if (content.some(b => b?.type === 'tool_result')) return null;
  const parts = content.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text)
    .filter(t => !t.trimStart().startsWith('<system-reminder>'));
  return parts.length ? parts.join('\n') : null;
}

function projectName(cwd, fallback) {
  if (!cwd) return fallback;
  return path.basename(cwd.split(/[\\/]\.claude[\\/]worktrees[\\/]/)[0]) || fallback;
}

async function scanFile(file) {
  const isSub = /[\\/]subagents[\\/]/.test(file);
  const S = { start: 0, last: 0, active: 0, cwd: null, text: '', n: 0 };
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.includes('"timestamp"')) continue;
    if (!line.startsWith('{"type":"user"') && !line.startsWith('{"type":"assistant"') && !line.includes('"type":"user"') && !line.includes('"type":"assistant"')) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (o.type !== 'user' && o.type !== 'assistant') continue;
    const ts = Date.parse(o.timestamp); if (!ts) continue;
    const d = new Date(ts); if (d.getFullYear() !== YEAR) continue;
    if (!S.cwd && o.cwd) S.cwd = o.cwd;

    // active time
    if (!S.start) S.start = ts;
    if (S.last && ts > S.last) {
      const add = Math.min(ts - S.last, GAP_CAP_MS);
      S.active += add;
      if (!isSub) {
        for (let m = Math.floor((ts - add) / 60000); m <= Math.floor(ts / 60000); m++) minutes.add(m);
        day(dayKey(d)).minutes += add / 60000;
      }
    }
    if (ts > S.last) S.last = ts;

    if (o.type === 'assistant') {
      const m = o.message || {};
      if (!m.model || m.model === '<synthetic>') continue;
      const id = m.id || o.uuid;
      if (!seenMsg.has(id)) { seenMsg.add(id); inc(A.models, prettyModel(m.model)); }
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type === 'text' && typeof b.text === 'string') {
          A.claudeWords += words(b.text);
          if (/absolutely right|צודק לגמרי|צודקת לגמרי/i.test(b.text)) A.receipts.absolutelyRight++;
        } else if (b.type === 'tool_use') {
          const name = b.name || '?', inp = b.input || {};
          inc(A.tools, name.startsWith('mcp__') ? 'MCP' : name);
          if (name === 'Skill' && inp.skill) inc(A.skills, String(inp.skill).replace(/^\//, ''));
          if (name === 'Task' || name === 'Agent') A.subagents++;
          if (name === 'WebSearch') A.webSearches++;
          if (name === 'Bash' && /\bgit\b[^\n]*\bcommit\b/.test(inp.command || '')) A.gitCommits++;
          const fp = inp.file_path || inp.notebook_path;
          if (typeof fp === 'string' && name !== 'Read' && A.files.size < 200000) A.files.add(fp);
          if (typeof fp === 'string') {
            const ext = path.basename(fp).toLowerCase().split('.').pop();
            if (LANGS[ext]) inc(A.langs, LANGS[ext], name === 'Read' ? 1 : 3);
          }
          if (name === 'Write' && typeof inp.content === 'string') A.linesWritten += inp.content.split('\n').length;
          if (name === 'Edit' && typeof inp.new_string === 'string') A.linesWritten += inp.new_string.split('\n').length;
        }
      }
      continue;
    }

    // user
    if (isSub || o.isMeta || o.isCompactSummary) continue;
    if (Array.isArray(o.message?.content)) A.images += o.message.content.filter(b => b?.type === 'image').length;
    const raw = humanText(o.message?.content);
    if (raw == null) { if (line.includes('[Request interrupted by user')) A.receipts.interrupts++; continue; }
    let t = raw.trim();
    if (!t) continue;
    if (t.startsWith('[Request interrupted by user')) { A.receipts.interrupts++; continue; }
    const cmd = t.match(/<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/);
    if (cmd) { const a = t.match(/<command-args>([\s\S]*?)<\/command-args>/); t = (a && a[1].trim()) || '/' + cmd[1]; }
    else if (t.startsWith('<') || t.startsWith('Caveat:') || t.startsWith('This session is being continued')) continue;

    scorePrompt(t, d);
    if (S.n < 3) { S.text += ' ' + t.slice(0, 1500); S.n++; }
    if (!A.firstPrompt || ts < A.firstPrompt.ts) A.firstPrompt = { ts, text: t.replace(/\s+/g, ' ').slice(0, 160) };
  }
  if (isSub || !S.start) return;
  A.sessions++;
  inc(A.genres, genre(S.text));
  const p = projectName(S.cwd, '?');
  const P = (A.projects[p] ||= { minutes: 0, sessions: 0 });
  P.minutes += S.active / 60000; P.sessions++;
  if (!A.longestSession || S.active > A.longestSession.ms) A.longestSession = { ms: S.active, date: dayKey(new Date(S.start)) };
}

// ---------- cloud sessions (Claude Code on the web / phone / desktop) ----------
// Input: what list_sessions / get_session return, saved as JSON or JSONL (raw tool output is fine).
const CLOUD_CAP_MS = 5 * 3600 * 1000; // a session left open for days counts at most 5 hours
const DEVICES = { chat: 'צ׳אט ב-Claude 💬', claude_ai: 'צ׳אט ב-Claude 💬', claude_code_cli: 'טרמינל ⌨️', claude_code_mcp_seed: 'סשן ש-Claude פתח 🤖', android: 'אנדרואיד 📱', ios: 'אייפון 📱', iphone: 'אייפון 📱', web_claude_ai: 'דפדפן 💻', web: 'דפדפן 💻', desktop_app: 'אפליקציית דסקטופ 🖥️', desktop: 'אפליקציית דסקטופ 🖥️', cli: 'טרמינל ⌨️', slack: 'Slack 💬', github: 'GitHub 🐙', api: 'API 🔌', scheduled: 'משימה מתוזמנת ⏰', trigger: 'משימה מתוזמנת ⏰' };
function* sessionRows(x) {
  if (!x || typeof x !== 'object') return;
  if (Array.isArray(x)) { for (const y of x) yield* sessionRows(y); return; }
  if (x.ccr) { yield* sessionRows(x.ccr); return; }
  if (Array.isArray(x.data)) { yield* sessionRows(x.data); return; }
  if (Array.isArray(x.sessions)) { yield* sessionRows(x.sessions); return; }
  if (x.created_at || x.c || x.id) yield x;
}
function readJsonLoose(text) {
  // a whole JSON document, or one JSON value per line (text around the JSON, like tool wrappers, is ignored)
  try { return [JSON.parse(text)]; } catch { /* per line */ }
  const out = [];
  for (const line of text.split('\n')) { const i = line.indexOf('{'); if (i === -1) continue; try { out.push(JSON.parse(line.slice(i))); } catch { /* skip */ } }
  return out;
}
function repoName(o) {
  const ctx = o.session_context || {};
  const url = ctx.sources?.find(s => s.git_repository)?.git_repository?.url || '';
  const r = url || ctx.outcomes?.find(s => s.git_repository)?.git_repository?.git_info?.repo || o.repo || o.r || '';
  return r ? path.basename(String(r).replace(/\.git$/, '')) : null;
}
function addCloudSession(o) {
  const created = Date.parse(o.created_at || o.c), updated = Date.parse(o.updated_at || o.u) || created;
  if (!created) return;
  const d = new Date(created); if (d.getFullYear() !== YEAR) return;
  const id = o.id || o.created_at || o.c;
  if (seenSess.has(id)) { addCloudDetails(o); return; } // a second copy (e.g. get_session after list_sessions): details only
  seenSess.add(id);
  // a chat is often reopened days later, so it counts at most 1 hour
  const cap = /chat|claude_ai/.test(String(o.origin || o.o || '')) ? 3600 * 1000 : CLOUD_CAP_MS;
  const dur = Math.min(Math.max(0, updated - created), cap), dk = dayKey(d);
  sessDur.set(id, dur);
  A.sessions++; A.cloudSessions++;
  day(dk).sessions++; day(dk).minutes += dur / 60000;
  markMinutes(created, created + dur);
  A.sHours[d.getHours()]++; A.sWeekdays[d.getDay()]++; A.sMonths[d.getMonth()]++;
  if (!A.sLatest || lateScore(d) > A.sLatest.score) A.sLatest = lateRec(d);
  const title = String(o.title || o.t || '');
  const byAgent = /mcp_seed|scheduled|trigger/.test(String(o.origin || o.o || ''));
  if (byAgent) A.subagents++;
  if (title && title !== 'New session' && !/^Couldn't start/.test(title)) {
    inc(A.genres, genre(title));
    if (!byAgent) for (const w of title.toLowerCase().match(/[\p{L}][\p{L}'׳-]{2,}/gu) || []) if (!STOP.has(w) && !CLOUD_STOP.has(w)) inc(A.titleWords, w);
  }
  const origin = String(o.origin || o.o || '').toLowerCase();
  if (origin) inc(A.devices, DEVICES[origin] || origin);
  if (!A.longestSession || dur > A.longestSession.ms) A.longestSession = { ms: dur, date: dk };
  addCloudDetails(o);
}
const CLOUD_STOP = new Set(['עושים', 'עושה', 'לעשות', 'איך', 'מה', 'builder', 'step', 'steps', 'session', 'new', 'claude', 'code', 'add', 'fix', 'update', 'create', 'build', 'make', 'from', 'with', 'and', 'the', 'for']);
const detailed = new Set(), sessDur = new Map(), sessRepo = new Set();
function addCloudDetails(o) {
  const id = o.id || o.created_at || o.c;
  if (!sessDur.has(id)) return; // not a session of this year
  const repo = repoName(o);
  if (repo && !sessRepo.has(id)) {
    sessRepo.add(id);
    const P = (A.projects[repo] ||= { minutes: 0, sessions: 0 }); P.minutes += sessDur.get(id) / 60000; P.sessions++;
  }
  if (detailed.has(id)) return;
  const ctx = o.session_context || {}, em = o.external_metadata || {}, u = em.usage || {};
  const model = ctx.model || o.configured_model || em.last_served_model || o.model || o.m;
  if (!model && !u.cost_usd && o.usd == null) return;
  detailed.add(id);
  if (model) inc(A.models, prettyModel(String(model).replace(/\[.*\]$/, '')));
  const effort = ctx.effort_level || o.effort || o.e;
  if (effort) inc(A.efforts, String(effort));
  if (u.cost_usd != null || o.usd != null) A.costN++;
  A.costUsd += +(u.cost_usd ?? o.usd ?? 0) || 0;
  A.outTokens += +(u.output_tokens ?? o.out ?? 0) || 0;
}
function loadCloud(p) {
  const files = fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter(f => /\.(json|jsonl|txt)$/.test(f)).map(f => path.join(p, f)) : [p];
  const rows = [];
  for (const f of files) for (const doc of readJsonLoose(fs.readFileSync(f, 'utf8'))) rows.push(...sessionRows(doc));
  // rows with dates first (they count the session), then rows with only details
  for (const r of rows) if (r.created_at || r.c) addCloudSession(r);
  for (const r of rows) if (!(r.created_at || r.c)) addCloudDetails(r);
  return rows.length;
}

// ---------- claude.ai data export (Settings → Privacy → Export data) ----------
function unzip(buf, want) {
  // minimal ZIP reader: returns { name: Buffer } for entries whose name matches `want`
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(e + 10); let c = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(c + 10), csize = buf.readUInt32LE(c + 20), nlen = buf.readUInt16LE(c + 28), xlen = buf.readUInt16LE(c + 30), clen = buf.readUInt16LE(c + 32), off = buf.readUInt32LE(c + 42);
    const name = buf.toString('utf8', c + 46, c + 46 + nlen);
    if (want.test(name)) {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(start, start + csize);
      out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    }
    c += 46 + nlen + xlen + clen;
  }
  return out;
}
function chatText(m) {
  if (Array.isArray(m.content)) { const t = m.content.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n'); if (t) return t; }
  return typeof m.text === 'string' ? m.text : '';
}
function loadChat(p) {
  let json;
  if (fs.statSync(p).isDirectory()) json = fs.readFileSync(path.join(p, 'conversations.json'), 'utf8');
  else if (/\.zip$/i.test(p)) { const f = unzip(fs.readFileSync(p), /(^|\/)conversations\.json$/); const k = Object.keys(f)[0]; if (!k) throw new Error('no conversations.json in the zip'); json = f[k].toString('utf8'); }
  else json = fs.readFileSync(p, 'utf8');
  const convs = JSON.parse(json);
  let n = 0;
  for (const c of Array.isArray(convs) ? convs : []) {
    const S = { start: 0, last: 0, active: 0, text: '', n: 0 };
    for (const m of c.chat_messages || c.messages || []) {
      const ts = Date.parse(m.created_at || m.updated_at); if (!ts) continue;
      const d = new Date(ts); if (d.getFullYear() !== YEAR) continue;
      if (!S.start) S.start = ts;
      if (S.last && ts > S.last) { const add = Math.min(ts - S.last, GAP_CAP_MS); S.active += add; markMinutes(ts - add, ts); day(dayKey(d)).minutes += add / 60000; }
      if (ts > S.last) S.last = ts;
      const t = chatText(m).trim();
      if (m.sender === 'human' || m.role === 'user') {
        A.images += (m.files?.length || 0) + (m.attachments?.length || 0);
        if (!t) continue;
        scorePrompt(t, d);
        if (S.n < 3) { S.text += ' ' + t.slice(0, 1500); S.n++; }
        if (!A.firstPrompt || ts < A.firstPrompt.ts) A.firstPrompt = { ts, text: t.replace(/\s+/g, ' ').slice(0, 160) };
      } else if (t) {
        A.claudeWords += words(t);
        if (/absolutely right|צודק לגמרי|צודקת לגמרי/i.test(t)) A.receipts.absolutelyRight++;
      }
    }
    if (!S.start) continue;
    n++; A.sessions++; A.chats++;
    inc(A.genres, genre(S.text || c.name));
    if (!A.longestSession || S.active > A.longestSession.ms) A.longestSession = { ms: S.active, date: dayKey(new Date(S.start)) };
  }
  return n;
}

function walk(dir, out = []) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.jsonl')) out.push(p);
  }
  return out;
}

function longestStreak(keys) {
  const set = new Set(keys); let best = 0;
  for (const k of set) {
    const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() - 1);
    if (set.has(dayKey(d))) continue; // not a streak start
    let n = 0; const c = new Date(k + 'T12:00:00');
    while (set.has(dayKey(c))) { n++; c.setDate(c.getDate() + 1); }
    best = Math.max(best, n);
  }
  return best;
}

async function build() {
  if (TZ) log(`🕐 אזור זמן: ${TZ}`);
  if (CLOUD) {
    try { log(`☁️ סשנים בענן: ${loadCloud(path.resolve(CLOUD))} רשומות נקראו.`); }
    catch (e) { log(`⚠️ לא הצלחתי לקרוא את קובץ הסשנים (${e.message}).`); }
  }
  if (CHAT) {
    try { log(`💬 צ'אטים מ-claude.ai: ${loadChat(path.resolve(CHAT))} שיחות.`); }
    catch (e) { log(`⚠️ לא הצלחתי לקרוא את הייצוא של claude.ai (${e.message}).`); }
  }
  // On a cloud machine the local history is only the current session, so with --cloud it's skipped unless --local.
  const beforeLocal = A.prompts;
  if (!CLOUD || flag('local')) {
    const files = walk(path.join(CLAUDE_DIR, 'projects'));
    log(`🔎 נמצאו ${files.length} קבצי שיחה במחשב. סורק...`);
    let i = 0;
    for (const f of files) {
      try { await scanFile(f); } catch { /* skip unreadable */ }
      if (++i % 50 === 0) log(`   ${i}/${files.length}`);
    }
  }
  const codePrompts = A.prompts - beforeLocal;
  if (!A.prompts && !A.sessions) {
    log(`לא נמצאה היסטוריה לשנת ${YEAR}.`);
    log(`בענן? שמרו את רשימת הסשנים (list_sessions / get_session) לקובץ והריצו עם --cloud <קובץ>.`);
    log(`צ'אטים מ-claude.ai? הריצו עם --chat <קובץ הייצוא.zip>.`);
    process.exit(2);
  }

  // Activity unit: cloud sessions when we have them (chat prompts still feed words, receipts and language), otherwise prompts.
  const byPrompts = A.prompts > 0 && !A.cloudSessions, act = k => byPrompts ? A.days[k].prompts : A.days[k].sessions;
  const dayKeys = Object.keys(A.days).filter(k => A.days[k].prompts > 0 || A.days[k].sessions > 0).sort();
  const totalModel = Object.values(A.models).reduce((a, b) => a + b, 0) || 1;
  const big = dayKeys.reduce((b, k) => (!b || act(k) > act(b) ? k : b), null);
  const sumMin = Object.values(A.projects).reduce((a, p) => a + p.minutes, 0);
  const firstDay = dayKeys[0];
  const wallByDay = {};
  for (const m of minutes) { const k = dayKey(new Date(m * 60000)); wallByDay[k] = (wallByDay[k] || 0) + 1; }
  const daySum = Object.values(A.days).reduce((a, d) => a + d.minutes, 0);
  const topWords = byPrompts ? top(A.words, 8) : top(A.titleWords, 8);

  return {
    year: YEAR, name: NAME, gender: GENDER, generatedAt: new Date().toISOString(),
    coverage: { firstDay, lastDay: dayKeys.at(-1), partial: !CLOUD && !CHAT && firstDay > `${YEAR}-01-31` },
    unit: byPrompts ? 'prompts' : 'sessions', tz: TZ || sysTz,
    sources: { code: codePrompts, cloud: A.cloudSessions, chats: A.chats },
    days: Object.fromEntries(dayKeys.map(k => [k, act(k)])),
    daysActive: dayKeys.length, longestStreak: longestStreak(dayKeys),
    hours: Math.round(minutes.size / 60), hoursSummed: Math.round(Math.max(sumMin, daySum) / 60),
    sessions: A.sessions, prompts: A.prompts, promptWords: A.promptWords, claudeWords: A.claudeWords, longestPrompt: A.longestPrompt,
    lang: { hebrew: A.hebrew, english: A.english, mixed: A.mixed },
    models: top(A.models, 4).map(m => ({ ...m, pct: Math.round(100 * m.count / totalModel) })),
    projects: Object.entries(A.projects).sort((a, b) => b[1].minutes - a[1].minutes).slice(0, 5)
      .map(([name, p]) => ({ name, hours: Math.round(p.minutes / 6) / 10, sessions: p.sessions })),
    skills: top(A.skills, 5), tools: top(A.tools, 6), genres: top(A.genres, 5), langs: top(A.langs, 5),
    clock: byPrompts ? A.hours : A.sHours, weekdays: byPrompts ? A.weekdays : A.sWeekdays,
    biggestDay: big && { date: big, prompts: act(big), hours: Math.round((wallByDay[big] || 0) / 6) / 10 },
    months: byPrompts ? A.months : A.sMonths,
    latest: (byPrompts ? A.latest : A.sLatest) && (({ time, date, late }) => ({ time, date, late }))(byPrompts ? A.latest : A.sLatest),
    devices: top(A.devices, 5), efforts: top(A.efforts, 4),
    // details are often fetched only for the recent sessions: scale them up to the whole year, and say so on the slide
    ...(() => {
      const k = A.costN && A.costN < A.cloudSessions ? A.cloudSessions / A.costN : 1;
      return { costUsd: Math.round(A.costUsd * k), outTokens: Math.round(A.outTokens * k), costSample: k > 1 ? { n: A.costN, of: A.cloudSessions } : null };
    })(),
    longestSession: A.longestSession && { hours: Math.round(A.longestSession.ms / 360000) / 10, date: A.longestSession.date },
    topWords,
    repeats: top(A.repeats, 3).filter(r => r.count >= 3),
    questions: A.questions, emojis: A.emojis, images: A.images, filesTouched: A.files.size,
    receipts: A.receipts,
    firstPrompt: A.firstPrompt,
    gitCommits: A.gitCommits, linesWritten: A.linesWritten, subagents: A.subagents, webSearches: A.webSearches,
  };
}

function openFile(p) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', p] : [p];
  try { spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref(); } catch { /* no browser */ }
}

const data = flag('demo') ? null : await build();
const tpl = fs.readFileSync(path.join(ROOT, 'assets', 'template.html'), 'utf8');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
// Music: assets/music.mp3 (CC0), or your own with --music <file.mp3>, or none with --no-music
const musicFile = flag('no-music') ? null : path.resolve(opt('music', path.join(ROOT, 'assets', 'music.mp3')));
let musicSrc = "''";
if (musicFile) {
  try { musicSrc = JSON.stringify('data:audio/mpeg;base64,' + fs.readFileSync(musicFile).toString('base64')); }
  catch { log(`⚠️ לא מצאתי קובץ מוזיקה: ${musicFile}`); }
}
const html = tpl.replace('/*__DATA__*/null', () => json).replace("/*__MUSIC_SRC__*/''", () => musicSrc);
fs.mkdirSync(OUT, { recursive: true });
const tag = flag('demo') ? 'demo' : YEAR;
const htmlPath = path.join(OUT, `claude-wrapped-he-${tag}.html`);
fs.writeFileSync(htmlPath, html);
if (data) fs.writeFileSync(path.join(OUT, `claude-wrapped-he-${YEAR}.json`), JSON.stringify(data, null, 2));
log(`✨ מוכן! ${data ? `${data.hours} שעות, ${data.unit === 'sessions' ? `${data.sessions} סשנים` : `${data.prompts} פרומפטים`}.` : 'מצב הדגמה.'}`);
console.log(htmlPath);
if (!flag('no-open')) openFile(htmlPath);
