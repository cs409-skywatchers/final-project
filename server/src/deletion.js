// Deleting a Member's own Review, a Spot they added, or their whole account.
// Each function takes the Supabase client as `db`, so tests can pass a fake one.
//
// The foreign keys in 001_initial_schema.sql do the cascading:
//   - deleting a spot deletes its reviews, photos, field updates and saves;
//   - deleting a user deletes their reviews, photos, field updates and saves,
//     and keeps the spots they added (created_by becomes null, shown as "Former member").
// Photo files live in Storage, which no foreign key reaches, so they are removed here.
import bcrypt from 'bcryptjs';
import { ApiError } from './errors.js';
import { PHOTO_BUCKET } from './photos/format.js';

/** Removes photo files after their rows are gone. A failure leaves only unreachable files, so it is logged, not thrown. */
async function removeFiles(db, paths) {
    const files = paths.filter(Boolean);
    if (!files.length) return;
    const { error } = await db.storage.from(PHOTO_BUCKET).remove(files);
    if (error) console.error('Could not remove photo files', files, error);
}

/** DELETE /spots/:id/reviews/mine. Photos posted with the Review stay (photos.review_id becomes null). */
export async function deleteReview(db, spotUuid, userId) {
    const { data, error } = await db.from('reviews').delete().eq('spot_id', spotUuid).eq('user_id', userId).select('id');
    if (error) throw error;
    if (!data.length) throw new ApiError(404, 'not_found', "You haven't reviewed this Spot.");
}

/** DELETE /spots/:id/photos/:photoId. Only the Member who posted it; removes the file too. 404 otherwise. */
export async function deletePhoto(db, spotUuid, photoId, userId) {
    const { data, error } = await db
        .from('photos')
        .delete()
        .eq('id', photoId)
        .eq('spot_id', spotUuid)
        .eq('user_id', userId)
        .select('storage_path');
    if (error) throw error;
    if (!data.length) throw new ApiError(404, 'not_found', 'You have no photo with that id here.');
    await removeFiles(db, data.map((p) => p.storage_path));
}

/** DELETE /spots/:id/field-updates/:updateId. Only the Member who posted it. 404 otherwise. */
export async function deleteFieldUpdate(db, spotUuid, updateId, userId) {
    const { data, error } = await db
        .from('status_updates')
        .delete()
        .eq('id', updateId)
        .eq('spot_id', spotUuid)
        .eq('user_id', userId)
        .select('id');
    if (error) throw error;
    if (!data.length) throw new ApiError(404, 'not_found', 'You have no field update with that id here.');
}

const SPOT_REFUSALS = {
    not_found: [404, 'not_found', 'No such spot.'],
    forbidden: [403, 'forbidden', 'Only the member who added this Spot can delete it.'],
    conflict: [409, 'conflict', "Other members have posted reviews, photos or field updates here, so this Spot can't be deleted."],
};

/**
 * DELETE /spots/:id. Only the Member who added the Spot, and only while nobody else has
 * posted a Review, Photo or Field update there, so deleting never removes another Member's posts.
 * The checks and the delete run in one transaction (migration 007_delete_member_spot.sql).
 */
export async function deleteSpot(db, spotUuid, userId) {
    const { data, error } = await db.rpc('delete_member_spot', { spot_uuid: spotUuid, member: userId });
    if (error) throw error;
    if (data.status !== 'deleted') {
        const refusal = SPOT_REFUSALS[data.status];
        if (!refusal) throw new Error(`delete_member_spot returned ${data.status}`);
        throw new ApiError(...refusal);
    }
    await removeFiles(db, data.paths);
}

/** DELETE /me. The password is asked again so a borrowed, logged-in device can't delete the account. */
export async function deleteAccount(db, userId, password) {
    const { data: user, error } = await db.from('users').select('id, password_hash').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!user) throw new ApiError(401, 'unauthorized', 'Log in to continue.');
    if (!(await bcrypt.compare(password, user.password_hash))) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', { password: 'That password is not right.' });
    }

    const photos = await db.from('photos').select('storage_path').eq('user_id', userId);
    if (photos.error) throw photos.error;

    const deleted = await db.from('users').delete().eq('id', userId).select('id');
    if (deleted.error) throw deleted.error;
    await removeFiles(db, photos.data.map((p) => p.storage_path));
}
