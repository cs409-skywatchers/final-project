// Runs the API on Cloudflare Workers (wrangler.jsonc points here).
// httpServerHandler hands each incoming request to the Express server listening on this port.
// The port is only a routing key inside the Worker, not a real network port.
import { httpServerHandler } from 'cloudflare:node';
import app from './app.js';

const PORT = 3001;
app.listen(PORT);
export default httpServerHandler({ port: PORT });
