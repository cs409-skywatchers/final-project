// Entry point for the SkyWindow REST API.
import express from 'express';
import cors from 'cors';
import { supabase } from './db.js';
import { ApiError, errorHandler } from './errors.js';
import { spotsRouter } from './routes/spots.js';
import { authRouter, meRouter } from './routes/auth.js';
import {photosRouter} from './routes/photos.js';

const app = express();

// Let the React dev server (different port = different origin) call this API.
app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173' }));
// Parse JSON request bodies into req.body.
app.use(express.json());

// Health check: is the server up, and can it reach the database?
app.get('/api/health', async (_req, res) => {
  // A trivial request to Supabase; any response (even "no tables yet") proves we're connected.
  const { error } = await supabase.storage.listBuckets();
  res.json({ server: 'ok', database: error ? `error: ${error.message}` : 'ok' });
});

app.use('/api/spots', spotsRouter);
app.use('/api/spots', photosRouter);
app.use('/api/auth', authRouter);
app.use('/api/me', meRouter);

// Unknown routes and every thrown error answer in the contract's error shape.
app.use('/api', () => {
  throw new ApiError(404, 'not_found', 'No such route.');
});
app.use(errorHandler);

// 3001 is where the client looks by default (client/src/api/config.ts).
const PORT = process.env.PORT ?? 3001;
app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
