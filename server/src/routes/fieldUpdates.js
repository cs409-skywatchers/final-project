import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { findSpot } from '../spots/resolve.js';
import { spotId, toFieldUpdate } from '../spots/format.js';
import { fieldsFrom } from '../spots/create.js';
import { fieldUpdateSchema } from '../fieldupdates/schema.js';

export const fieldUpdatesRouter = Router();

const UPDATE_COLUMNS = 'id, kind, message, created_at, users(id, username)';

// GET /spots/:id/field-updates -> FieldUpdate[], all of them, newest first. Open to guests.
fieldUpdatesRouter.get('/:id/field-updates', async (req, res) => {
    const spot = await findSpot(req.params.id);
    const { data, error } = await supabase
        .from('status_updates')
        .select(UPDATE_COLUMNS)
        .eq('spot_id', spot.id)
        .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data.map((row) => toFieldUpdate(row, spotId(spot))));
});

// POST /spots/:id/field-updates -> 201 FieldUpdate. Any logged-in member can post, as many as they like.
fieldUpdatesRouter.post('/:id/field-updates', requireAuth, async (req, res) => {
    const parsed = fieldUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { kind, text } = parsed.data;
    const spot = await findSpot(req.params.id);

    const { data, error } = await supabase
        .from('status_updates')
        .insert({ spot_id: spot.id, user_id: req.userId, kind, message: text })
        .select(UPDATE_COLUMNS)
        .single();
    if (error) {
        if (error.code === '23503') throw new ApiError(401, 'unauthorized', 'Log in to continue.'); // account was deleted
        throw error;
    }
    res.status(201).json(toFieldUpdate(data, spotId(spot)));
});