# Putting Ruled Out online (Cloudflare Worker + D1)

The game is a set of static files in `site/`. The leaderboard adds a small API (`worker/index.js`) and a Cloudflare D1 database. Both run on your existing Cloudflare Worker, on the free plan.

| Path | What it is |
|---|---|
| `site/` | The game and its pages. Everything players download. |
| `site/index.html` | The game |
| `site/about.html`, `privacy.html`, `terms.html`, `page.css` | About, Privacy and Terms. Privacy and Terms are drafts: fill in the highlighted items before launch |
| `site/og-image.png`, `apple-touch-icon.png` | Link preview image and home-screen icon |
| `site/ads.txt`, `robots.txt` | Ad network placeholder; lets search engines index the site |
| `worker/index.js` | The leaderboard API (`/api/leaderboard`, `/api/scores`) |
| `migrations/0001_scores.sql` | Creates the scores table |
| `wrangler.jsonc` | Cloudflare settings: Worker name, files folder, database |
| `package.json` | Shortcuts for the commands below |

Because the Worker now has code and a database, deploy from the command line. Dragging files into the dashboard no longer covers everything.

## 1. Before the first deploy

1. **Your email.** Done: the contact address is ruledoutsupport@gmail.com.
2. **Worker name.** In `wrangler.jsonc`, set `"name"` to the name of the Worker you already created in Cloudflare (shown in **Workers & Pages**). Deploying with the same name updates that Worker and keeps its address.
3. **Install the tools** (needs Node.js, already on this Mac). Run these from the `Ruled Out` folder:

```bash
npm install
```

```bash
npx wrangler login
```

## 2. Create the database (once)

```bash
npx wrangler d1 create ruledout
```

It prints a `database_id`. Paste it into `wrangler.jsonc`, replacing `00000000-0000-0000-0000-000000000000`.

Then create the scores table in the live database:

```bash
npm run db:remote
```

## 3. Deploy

```bash
npm run deploy
```

Open the address it prints, solve the puzzle, and add a score. Then open **Leaderboard** in the menu to see it.

## 4. After the first deploy

1. **Fix the share-preview links.** In `site/index.html`, near the top, two lines say `https://ruledout.pages.dev/`. Replace that with your real address and deploy again. The share text inside the game already uses whatever address it is served from.
2. **Turn on analytics.** In the Worker's settings in the Cloudflare dashboard, enable **Web Analytics**. If you do, keep the Analytics section in `privacy.html`; otherwise remove it.
3. **Check the share preview.** Paste your link into a chat app and confirm the image shows.

## Trying changes locally

```bash
npm run db:local
```

```bash
npm run dev
```

Then open http://127.0.0.1:8787. The local database is separate from the live one and lives in the hidden `.wrangler` folder.

## Updating the game later

Edit files, then run `npm run deploy` again. Players' progress lives in their browsers and is unaffected.

Rules are added at the end of the `RULES` list in `site/index.html`, each with a `level` (1 easy, 2 medium, 3 hard). The browser console warns 30 days before any level runs out of new rules.

If you ever change the launch date in `site/index.html` (`CONFIG.launch`), change `LAUNCH_UTC` in `worker/index.js` to match.

## Moderating the leaderboard

Names are checked against a short blocklist in `worker/index.js` (`BLOCKED`). To remove a score by hand:

```bash
npx wrangler d1 execute ruledout --remote --command "DELETE FROM scores WHERE puzzle = 1 AND name = 'Example'"
```

Know the limit: the whole game runs in the player's browser, so a determined player can read the day's answers or send a fake score. The server accepts one score per browser per day and rejects impossible values, but it cannot prove a score was earned. If the leaderboard becomes popular enough to attract cheating, the fix is to move the rules and the exam check onto the server.

## When you move to your own domain

1. Buy the domain (Cloudflare Registrar sells at cost).
2. In the Worker's settings: **Domains & Routes**, then add a custom domain.
3. Update the two `og:` lines in `site/index.html` and deploy.
4. Then apply for Google AdSense. When approved, paste their line into `site/ads.txt` and their ad code into the two `ad-slot` boxes in `site/index.html`.

Players' saved progress is tied to the address, so moving domains starts everyone's streak fresh. Switch before promoting the game widely.
