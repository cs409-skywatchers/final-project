import { Router } from 'express';
import { supabase } from '../db.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { PHOTO_BUCKET, toPhoto } from '../photos/format.js';
import { spotId, toMyFieldUpdate, toMyReview, toMySpot } from '../spots/format.js';

export const profileRouter = Router();

profileRouter.use(requireAuth);

const SPOT = 'spots(id, source_id, name)';
const urlFor = (path) => supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;

// GET /me/spots -> the Spots this Member added, newest first.
profileRouter.get('/spots', async (req, res) => {
    const { data, error } = await supabase
        .from('spots')
        .select('id, source_id, name, state, created_at')
        .eq('created_by', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map(toMySpot));
});

// GET /me/reviews -> the Reviews this Member wrote, newest first, each with the Spot's name.
profileRouter.get('/reviews', async (req, res) => {
    const { data, error } = await supabase
        .from('reviews')
        .select(
            `id, rating_access, rating_darkness, rating_safety, body, camera_settings, visited_on, created_at, updated_at, users(id, username), ${SPOT}`
        )
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map(toMyReview));
});

// GET /me/field-updates -> the Field updates this Member posted, newest first, each with the Spot's name.
profileRouter.get('/field-updates', async (req, res) => {
    const { data, error } = await supabase
        .from('status_updates')
        .select(`id, kind, message, created_at, updated_at, users(id, username), ${SPOT}`)
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map(toMyFieldUpdate));
});

// GET /me/photos -> the Photos this Member posted, newest first, each with the Spot's name.
profileRouter.get('/photos', async (req, res) => {
    const { data, error } = await supabase
        .from('photos')
        .select(
            `id, kind, storage_path, created_at, caption, lens, taken_at, camera_model, focal_length_mm, aperture, shutter_seconds, iso, users(id, username), ${SPOT}`
        )
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map((row) => ({ ...toPhoto(row, spotId(row.spots), urlFor), spotName: row.spots.name })));
});
