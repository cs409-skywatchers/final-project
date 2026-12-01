# SkyWindow

SkyWindow is a map of dark-sky spots for stargazers and astrophotographers. It starts with about 6,400 US spots imported from Recreation.gov, the National Park Service and Wikipedia, each with an estimated Bortle class. Users fill in what public data can't tell you: whether you can park overnight, whether there's cell service, and what the sky looks like, through reviews, field updates and photos. Guests can browse everything. Contributing needs an account.

CS 409 final project, team Skywatchers.

## Stack

- Client: React 19, TypeScript, Vite, React Router, Leaflet. Mock Service Worker can stand in for the API. Tests use Vitest and Testing Library.
- Server: Node.js and Express 5, a REST API under `/api`.
- Database: Supabase (PostgreSQL with PostGIS, plus Storage for photos). Only the server talks to Supabase.
- Map data: `skywindow-map/` holds the imported spots and light-pollution layers. A GitHub Action refreshes them daily.
- Hosting: Cloudflare Workers. The client is a Worker with static assets (`client/wrangler.jsonc`) and the API is a Worker running the Express app (`server/wrangler.jsonc`).

## Running locally

You need Node 22.

### Client only (mock API)

```sh
cd client
npm install
npm run dev
```

Open http://localhost:5173. `client/.env.development` sets `VITE_USE_MOCKS=true`, so a service worker in the browser answers every API request and you don't need the server.

### Client and server

1. Run the SQL files in `supabase/migrations/` in order in the Supabase SQL editor. Skip this if you're using the team's shared project.
2. Set up and start the server:

   ```sh
   cd server
   cp .env.example .env   # fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and JWT_SECRET
   npm install
   npm run import:catalogue   # first time only: loads the imported spots into the spots table
   npm run dev
   ```

   The API listens on http://localhost:3001. `GET /api/health` reports whether it can reach Supabase.
3. Point the client at it by creating `client/.env.development.local` with `VITE_USE_MOCKS=false`, then run `npm run dev` in `client/`. A plain `.env.local` won't work, because `.env.development` takes precedence over it.

### Checks

```sh
cd client && npm run lint && npm run typecheck && npm test
cd server && npm test
```

## Deployment

- Client: https://skywindow.aali274.workers.dev
- API: https://skywindow-api.aali274.workers.dev/api/health

Each is its own Worker. `server/src/worker.js` runs the same Express app as `npm run dev`. The API reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` from Worker secrets. To change one, run `npx wrangler secret put <NAME>` in `server/`. `CLIENT_ORIGIN` in `server/wrangler.jsonc` sets which site CORS allows.

To run the API under the Workers runtime locally, put those secrets in `server/.dev.vars` (git-ignored) and run `npm run dev:worker`. To deploy by hand, run `npm run deploy` in `server/`.

## Docs

- [Team FAQ](docs/SkyWindow_FAQ.pdf): architecture and tech stack, database design, photos, authentication and security, and the reasons behind each choice.
- [API contract](client/src/api/contract.ts): the routes and types the client expects from the server.
- [Map data](skywindow-map/README.md): where the spot and light-pollution data comes from and how it is refreshed.
