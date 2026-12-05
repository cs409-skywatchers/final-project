// The text that goes with a photo: its caption, the lens, and when it was taken. No database in this file.
import { z } from 'zod';

const text = (max) =>
    z
        .string({ error: 'Must be text.' })
        .trim()
        .max(max, `Use at most ${max} characters.`)
        .nullish()
        .transform((v) => v || null);

const HOUR_MS = 3_600_000;

/** When the photo was taken (photos.taken_at), from the camera's clock; an ISO date-time. Not in the future. */
const takenAt = z
    .string({ error: 'Use a date and time.' })
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || !Number.isNaN(Date.parse(v)), 'Use a date and time.')
    .refine((v) => v === null || (Date.parse(v) <= Date.now() + 26 * HOUR_MS && Date.parse(v) >= Date.parse('1990-01-01')), 'That date is out of range.');

/** The multipart text fields of POST /spots/:id/photos beside file, kind and cameraSettings. */
export const photoMetaSchema = z.object({
    caption: text(280),
    lens: text(120),
    takenAt,
});

/** PATCH /spots/:id/photos/:photoId: every field optional; only the fields sent change. */
export const photoEditSchema = z
    .object({
        caption: text(280),
        lens: text(120),
        kind: z.enum(['night', 'daytime'], { error: 'Choose night or daytime.' }),
        cameraSettings: z.string({ error: 'Must be text.' }).nullish(),
    })
    .partial();

/** A checked photo meta body -> columns. taken_at is stored as given (the camera's local clock, read as UTC). */
export const metaColumns = (meta) => ({ caption: meta.caption, lens: meta.lens, taken_at: meta.takenAt });
