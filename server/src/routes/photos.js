import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { findSpot, requireUuid } from '../spots/resolve.js';
import { deletePhoto } from '../deletion.js';
import { fieldsFrom } from '../spots/create.js';
import { metaColumns, photoEditSchema, photoMetaSchema } from '../photos/meta.js';
import { spotId } from '../spots/format.js';
import { parseCameraSettings } from '../photos/camera.js';
import { readUpload, sniffImage } from '../photos/upload.js';
import { PHOTO_BUCKET as BUCKET, toPhoto } from '../photos/format.js';

export const photosRouter = Router();

const PHOTO_COLUMNS =
    'id, kind, storage_path, created_at, caption, lens, taken_at, camera_model, focal_length_mm, aperture, shutter_seconds, iso, users(id, username)';
const urlFor = (path) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

photosRouter.get('/:id/photos', async (req, res) => {
    const spot = await findSpot(req.params.id);
    const { data, error } = await supabase
        .from('photos')
        .select(PHOTO_COLUMNS)
        .eq('spot_id', spot.id)
        .order('created_at', { ascending: false });
    if (error) throw error;

    const photos = data.map((row) => toPhoto(row, spotId(spot), urlFor));
    res.json({
        night: photos.filter((p) => p.kind === 'night'),
        daytime: photos.filter((p) => p.kind === 'daytime'),
    });
});

photosRouter.post('/:id/photos', requireAuth, async (req, res) => {
    await readUpload(req, res);
    const body = req.body ?? {};

    const fields = {};
    if (!['night', 'daytime'].includes(body.kind)) fields.kind = 'Choose night or daytime.';
    const image = req.file ? sniffImage(req.file.buffer) : null;
    if (!req.file) fields.file = 'Choose a photo.';
    else if (!image) fields.file = 'Use a JPEG, PNG or WebP image.';
    const meta = photoMetaSchema.safeParse(body);
    if (!meta.success) Object.assign(fields, fieldsFrom(meta.error));
    if (Object.keys(fields).length) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fields);
    }

    const camera = parseCameraSettings(body.cameraSettings); // 422 on bad numbers
    const spot = await findSpot(req.params.id); // 404 for an unknown spot

    const photoId = randomUUID();
    const path = `spots/${spot.id}/${photoId}.${image.ext}`;
    const upload = await supabase.storage.from(BUCKET).upload(path, req.file.buffer, { contentType: image.contentType });
    if (upload.error) throw upload.error;

    const { data, error } = await supabase
        .from('photos')
        .insert({ id: photoId, spot_id: spot.id, user_id: req.userId, storage_path: path, kind: body.kind, ...camera, ...metaColumns(meta.data) })
        .select(PHOTO_COLUMNS)
        .single();
    if (error) {
        await supabase.storage.from(BUCKET).remove([path]); // don't leave an orphan file behind
        if (error.code === '23503') throw new ApiError(401, 'unauthorized', 'Log in to continue.'); // account was deleted
        throw error;
    }

    res.status(201).json(toPhoto(data, spotId(spot), urlFor));
});

// PATCH /spots/:id/photos/:photoId -> Photo. The Member who posted it changes its caption, lens, kind or camera settings.
// Only the fields sent change. 404 when the photo isn't theirs.
photosRouter.patch('/:id/photos/:photoId', requireAuth, async (req, res) => {
    const raw = req.body ?? {};
    const parsed = photoEditSchema.safeParse(raw);
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const photoId = requireUuid(req.params.photoId, 'photo');
    const changes = {};
    for (const key of ['caption', 'lens', 'kind']) if (Object.hasOwn(raw, key)) changes[key] = parsed.data[key];
    if (Object.hasOwn(raw, 'cameraSettings')) Object.assign(changes, parseCameraSettings(parsed.data.cameraSettings));
    if (!Object.keys(changes).length) throw new ApiError(400, 'bad_request', 'Send at least one field to change.');
    const spot = await findSpot(req.params.id);

    const { data, error } = await supabase
        .from('photos')
        .update(changes)
        .eq('id', photoId)
        .eq('spot_id', spot.id)
        .eq('user_id', req.userId)
        .select(PHOTO_COLUMNS)
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(404, 'not_found', 'You have no photo with that id here.');
    res.json(toPhoto(data, spotId(spot), urlFor));
});

// DELETE /spots/:id/photos/:photoId -> 204. Removes the row and the file; only the Member who posted it.
photosRouter.delete('/:id/photos/:photoId', requireAuth, async (req, res) => {
    const photoId = requireUuid(req.params.photoId, 'photo');
    const spot = await findSpot(req.params.id);
    await deletePhoto(supabase, spot.id, photoId, req.userId);
    res.status(204).end();
});
