// Runs the API under Node for local development: npm run dev.
import app from './app.js';

// 3001 is where the client looks by default (client/src/api/config.ts).
const PORT = process.env.PORT ?? 3001;
app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
