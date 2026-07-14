# GameClaude

Type a description of a game. Claude generates a complete, playable HTML5
game — controls, graphics, and storyline — rendered instantly in your
browser. No build step, no game engine, no external assets: each game is a
single self-contained HTML file generated on the fly by the Claude API and
played inside a sandboxed `<iframe>`.

## How it works

- `app/page.tsx` — the UI: a prompt box, a streaming code/preview panel, and
  download/fullscreen actions.
- `app/api/generate/route.ts` — a Next.js Route Handler that calls the
  Claude API (`claude-opus-4-8`) with a system prompt instructing it to
  return one self-contained HTML/CSS/JS document implementing a Canvas 2D
  game, and streams the response back to the browser as plain text.
- The finished HTML is rendered client-side in a sandboxed iframe
  (`sandbox="allow-scripts allow-pointer-lock"`, no `allow-same-origin`), so
  generated code can't touch your app, cookies, or the network.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000, describe a game, and click **Generate Game**.

Get an API key at https://console.anthropic.com/settings/keys.

## Deploy to Vercel

### Option A — Vercel dashboard (recommended)

1. Push this repository to GitHub (or GitLab/Bitbucket).
2. Go to https://vercel.com/new and import the repository. Vercel
   auto-detects the Next.js framework — no build configuration needed.
3. Before deploying, add an environment variable:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** your key from the Anthropic Console
   - Apply it to Production, Preview, and Development.
4. Click **Deploy**. Vercel builds and hosts the app; your live URL will be
   `https://<project-name>.vercel.app`.

### Option B — Vercel CLI

```bash
npm install -g vercel
vercel login
vercel                     # first deploy, follow the prompts
vercel env add ANTHROPIC_API_KEY production
vercel env add ANTHROPIC_API_KEY preview
vercel --prod              # redeploy with the env var applied
```

### Notes on generation time

Games can take roughly 30–120 seconds to finish streaming depending on
complexity. The API route sets `export const maxDuration = 300` (Vercel Pro
and above honor this; Hobby plans cap serverless function duration lower —
if generations time out on Hobby, either upgrade the plan or lower
`max_tokens` in `app/api/generate/route.ts`). Because the response streams
as it's generated, the UI shows live progress rather than a blank screen
while waiting.

## Customizing the games

- Edit `SYSTEM_PROMPT` in `app/api/generate/route.ts` to change the game
  style, difficulty, art direction, or add requirements (e.g. sound via the
  Web Audio API, a specific genre, multiplayer-via-localStorage high
  scores).
- `MODEL` and `max_tokens` in the same file control quality/cost vs. speed
  and maximum game size.
