import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { findSpot, requireUuid } from '../spots/resolve.js';
import { deleteFieldUpdate } from '../deletion.js';
import { spotId, toFieldUpdate } from '../spots/format.js';
import { fieldsFrom } from '../spots/create.js';
import { fieldUpdateSchema } from '../fieldupdates/schema.js';

export const fieldUpdatesRouter = Router();

const UPDATE_COLUMNS = 'id, kind, message, created_at, updated_at, users(id, username)';

function readUpdate(body) {
    const parsed = fieldUpdateSchema.safeParse(body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    return parsed.data;
}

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
    const { kind, text } = readUpdate(req.body);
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

// PATCH /spots/:id/field-updates/:updateId -> FieldUpdate. The author rewrites their own update (kind and text). 404 otherwise.
fieldUpdatesRouter.patch('/:id/field-updates/:updateId', requireAuth, async (req, res) => {
    const { kind, text } = readUpdate(req.body);
    const updateId = requireUuid(req.params.updateId, 'field update');
    const spot = await findSpot(req.params.id);

    const { data, error } = await supabase
        .from('status_updates')
        .update({ kind, message: text, updated_at: new Date().toISOString() })
        .eq('id', updateId)
        .eq('spot_id', spot.id)
        .eq('user_id', req.userId)
        .select(UPDATE_COLUMNS)
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(404, 'not_found', 'You have no field update with that id here.');
    res.json(toFieldUpdate(data, spotId(spot)));
});

// DELETE /spots/:id/field-updates/:updateId -> 204. Only the author's own update.
fieldUpdatesRouter.delete('/:id/field-updates/:updateId', requireAuth, async (req, res) => {
    const updateId = requireUuid(req.params.updateId, 'field update');
    const spot = await findSpot(req.params.id);
    await deleteFieldUpdate(supabase, spot.id, updateId, req.userId);
    res.status(204).end();
});
