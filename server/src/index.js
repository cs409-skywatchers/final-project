// Entry point for the SkyWindow REST API.
import express from 'express';
import cors from 'cors';
import { supabase } from './db.js';
import cookieParser from 'cookie-parser'
import authRouter from './routes/auth.js'

const app = express();

// Let the React dev server (different port = different origin) call this API.
app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173', credentials: true}));
// Parse JSON request bodies into req.body.
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth',authRouter)

// Health check: is the server up, and can it reach the database?
app.get('/api/health', async (_req, res) => {
  // A trivial request to Supabase; any response (even "no tables yet") proves we're connected.
  const { error } = await supabase.from('users').select('id').limit(1);
  res.json({ server: 'ok', database: error ? `error: ${error.message}` : 'ok' });
});

const PORT = process.env.PORT ?? 4000;
app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
