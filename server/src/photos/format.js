import { cameraSettings } from '../spots/format.js';

/** The Supabase Storage bucket that holds uploaded photo files. */
export const PHOTO_BUCKET = 'photos';

export function toPhoto(row, spotKey, urlFor) {
    return {
        id: row.id,
        spotId: spotKey,
        kind: row.kind,
        cameraSettings: cameraSettings(row),
        caption: row.caption ?? null,
        lens: row.lens ?? null,
        takenAt: row.taken_at ?? null,
        author: row.users ? { id: row.users.id, username: row.users.username } : { id: null, username: 'Former member' },
        createdAt: row.created_at,
        url: row.storage_path ? urlFor(row.storage_path) : null,
    };
}