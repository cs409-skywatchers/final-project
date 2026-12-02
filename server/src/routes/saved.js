import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { findSpot } from '../spots/resolve.js';
import { spotId } from '../spots/format.js';

export const savedRouter = Router();

savedRouter.use(requireAuth);

savedRouter.get('/', async (req, res) => {
    const { data, error } = await supabase
        .from('saved_spots')
        .select('spots(id, source_id)')
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ spotIds: data.map((row) => spotId(row.spots)) });
});

savedRouter.put('/:spotId', async (req, res) => {
    const spot = await findSpot(req.params.spotId);
    const { error } = await supabase
        .from('saved_spots')
        .upsert({ user_id: req.userId, spot_id: spot.id }, { onConflict: 'user_id,spot_id', ignoreDuplicates: true });
    if (error) {
        if (error.code === '23503') throw new ApiError(401, 'unauthorized', 'Log in to continue.'); // account was deleted
        throw error;
    }
    res.status(204).end();
});

savedRouter.delete('/:spotId', async (req, res) => {
    const spot = await findSpot(req.params.spotId);
    const { error } = await supabase.from('saved_spots').delete().eq('user_id', req.userId).eq('spot_id', spot.id);
    if (error) throw error;
    res.status(204).end();
});