import { Router } from 'express';
import { supabase } from '../db.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { spotId, toReview } from '../spots/format.js';

export const profileRouter = Router();

profileRouter.use(requireAuth);

// GET /me/spots -> the Spots this Member added, newest first.
profileRouter.get('/spots', async (req, res) => {
    const { data, error } = await supabase
        .from('spots')
        .select('id, source_id, name, state, created_at')
        .eq('created_by', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(
        data.map((row) => ({
            id: spotId(row),
            name: row.name,
            state: row.state,
            createdAt: row.created_at,
        }))
    );
});

// GET /me/reviews -> the Reviews this Member wrote, newest first, each with the Spot's name.
profileRouter.get('/reviews', async (req, res) => {
    const { data, error } = await supabase
        .from('reviews')
        .select(
            'id, rating_access, rating_darkness, rating_safety, body, camera_settings, visited_on, created_at, updated_at, users(id, username), spots(id, source_id, name)'
        )
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(
        data.map((row) => ({
            ...toReview(row, spotId(row.spots)),
            spotName: row.spots.name,
        }))
    );
});