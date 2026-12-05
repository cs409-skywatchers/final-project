import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { findSpot } from '../spots/resolve.js';
import { cameraSettings, spotId, toReview } from '../spots/format.js';
import { fieldsFrom } from '../spots/create.js';
import { parseCameraSettings } from '../photos/camera.js';
import { reviewSchema } from '../reviews/schema.js';
import { deleteReview } from '../deletion.js';

export const reviewsRouter = Router();

const REVIEW_COLUMNS =
    'id, rating_access, rating_darkness, rating_safety, body, camera_settings, visited_on, created_at, updated_at, users(id, username)';

function readReview(body) {
    const parsed = reviewSchema.safeParse(body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { accessibility, darkness, safety, text, cameraSettings: camera, visitedOn } = parsed.data;
    return {
        rating_access: accessibility,
        rating_darkness: darkness,
        rating_safety: safety,
        body: text || null,
        visited_on: visitedOn,

        camera_settings: cameraSettings(parseCameraSettings(camera)),
    };
}


reviewsRouter.get('/:id/reviews', async (req, res) => {
    const spot = await findSpot(req.params.id);
    const { data, error } = await supabase
        .from('reviews')
        .select(REVIEW_COLUMNS)
        .eq('spot_id', spot.id)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map((row) => toReview(row, spotId(spot))));
});


reviewsRouter.post('/:id/reviews', requireAuth, async (req, res) => {
    const columns = readReview(req.body);
    const spot = await findSpot(req.params.id);

    const { data, error } = await supabase
        .from('reviews')
        .insert({ spot_id: spot.id, user_id: req.userId, ...columns })
        .select(REVIEW_COLUMNS)
        .single();
    if (error) {
        if (error.code === '23505') {
            throw new ApiError(409, 'conflict', 'You already reviewed this Spot. Edit your review instead.');
        }
        if (error.code === '23503') throw new ApiError(401, 'unauthorized', 'Log in to continue.'); // account was deleted
        throw error;
    }
    res.status(201).json(toReview(data, spotId(spot)));
});


reviewsRouter.put('/:id/reviews/mine', requireAuth, async (req, res) => {
    const columns = readReview(req.body);
    const spot = await findSpot(req.params.id);

    const { data, error } = await supabase
        .from('reviews')
        .update({ ...columns, updated_at: new Date().toISOString() })
        .eq('spot_id', spot.id)
        .eq('user_id', req.userId)
        .select(REVIEW_COLUMNS)
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(404, 'not_found', "You haven't reviewed this Spot yet.");
    res.json(toReview(data, spotId(spot)));
});

// DELETE /spots/:id/reviews/mine -> 204. 404 when the caller has no Review here.
reviewsRouter.delete('/:id/reviews/mine', requireAuth, async (req, res) => {
    const spot = await findSpot(req.params.id);
    await deleteReview(supabase, spot.id, req.userId);
    res.status(204).end();
});
