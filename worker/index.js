/* =======================================================================
   Ruled Out: Worker
   Serves the static site from ./site and answers two API routes:

     GET  /api/leaderboard?puzzle=N&player=ID   today's ranking (top 20 + your rank)
     POST /api/scores                           add a solved puzzle to the ranking

   Scores live in Cloudflare D1 (binding: DB). Schema: migrations/0001_scores.sql
   Ranking: fewest strips, then fewest hints, then who submitted first.
   ======================================================================= */

const LAUNCH_UTC = Date.UTC(2026, 10, 12);   // must match CONFIG.launch in site/index.html
const MAX_STRIPS = 8;
const MAX_HINTS = 2;
const TOP = 20;
const NAME_RE = /^[A-Za-z0-9 ._-]{2,16}$/;
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Small blocklist for public names. Extend as needed.
const BLOCKED = ['fuck', 'shit', 'cunt', 'nigg', 'fag', 'bitch', 'rape', 'nazi', 'whore', 'slut', 'dick', 'cock', 'pussy', 'kike', 'retard', 'hitler'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/leaderboard' && request.method === 'GET') return await getBoard(url, env);
      if (url.pathname === '/api/scores' && request.method === 'POST') return await postScore(request, env);
      if (url.pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
    return env.ASSETS.fetch(request);
  }
};

/* Puzzle number by UTC date. Players use their local date, so we accept today ±1. */
const puzzleToday = () => Math.floor((Date.now() - LAUNCH_UTC) / 864e5) + 1;
const isCurrent = n => Math.abs(n - puzzleToday()) <= 1;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

async function getBoard(url, env) {
  const puzzle = parseInt(url.searchParams.get('puzzle'), 10);
  const player = url.searchParams.get('player') || '';
  if (!Number.isInteger(puzzle) || puzzle < 1 || puzzle > puzzleToday() + 1) return json({ error: 'Unknown puzzle.' }, 400);
  return json(await board(env, puzzle, ID_RE.test(player) ? player : null));
}

async function board(env, puzzle, player) {
  const total = await env.DB.prepare('SELECT COUNT(*) AS c FROM scores WHERE puzzle = ?').bind(puzzle).first('c');
  const { results } = await env.DB
    .prepare('SELECT name, strips, hints FROM scores WHERE puzzle = ? ORDER BY strips, hints, created_at, id LIMIT ?')
    .bind(puzzle, TOP).all();
  let me = null;
  if (player) {
    const row = await env.DB
      .prepare('SELECT id, name, strips, hints, created_at FROM scores WHERE puzzle = ? AND player_id = ?')
      .bind(puzzle, player).first();
    if (row) {
      const ahead = await env.DB.prepare(
        `SELECT COUNT(*) AS c FROM scores WHERE puzzle = ?1 AND (
           strips < ?2 OR (strips = ?2 AND hints < ?3) OR
           (strips = ?2 AND hints = ?3 AND (created_at < ?4 OR (created_at = ?4 AND id < ?5))))`
      ).bind(puzzle, row.strips, row.hints, row.created_at, row.id).first('c');
      me = { rank: ahead + 1, name: row.name, strips: row.strips, hints: row.hints };
    }
  }
  return {
    puzzle,
    total,
    top: results.map((r, i) => ({ rank: i + 1, name: r.name, strips: r.strips, hints: r.hints })),
    me
  };
}

async function postScore(request, env) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 1000) return json({ error: 'Request too large.' }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400); }

  const puzzle = body.puzzle, strips = body.strips, hints = body.hints ?? 0;
  const player = String(body.player || '');
  const name = String(body.name || '').trim().replace(/\s+/g, ' ');

  if (!Number.isInteger(puzzle) || !isCurrent(puzzle)) return json({ error: 'Only today’s puzzle can be ranked.' }, 400);
  if (!Number.isInteger(strips) || strips < 1 || strips > MAX_STRIPS) return json({ error: 'Invalid score.' }, 400);
  if (!Number.isInteger(hints) || hints < 0 || hints > MAX_HINTS) return json({ error: 'Invalid score.' }, 400);
  if (!ID_RE.test(player)) return json({ error: 'Invalid player.' }, 400);
  if (!NAME_RE.test(name)) return json({ error: 'Use 2 to 16 letters, numbers, spaces, dots, dashes or underscores.', field: 'name' }, 400);
  const flat = name.toLowerCase().replace(/[^a-z]/g, '');
  if (BLOCKED.some(w => flat.includes(w))) return json({ error: 'Please choose a different name.', field: 'name' }, 400);

  // First submission per player per puzzle counts; repeats are ignored.
  const res = await env.DB.prepare(
    `INSERT INTO scores (puzzle, player_id, name, strips, hints, created_at)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (puzzle, player_id) DO NOTHING`
  ).bind(puzzle, player, name, strips, hints, Date.now()).run();

  const data = await board(env, puzzle, player);
  return json({ ...data, already: res.meta.changes === 0 }, res.meta.changes === 0 ? 200 : 201);
}
