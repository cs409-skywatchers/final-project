import { z } from 'zod';

const rating = (what) =>
    z
        .number({ error: `Rate ${what} from 1 to 5.` })
        .int(`Rate ${what} from 1 to 5.`)
        .min(1, `Rate ${what} from 1 to 5.`)
        .max(5, `Rate ${what} from 1 to 5.`);

const DAY_MS = 86_400_000;

/** "2026-02-31" is not a day: a real one survives a round trip through Date. */
const realDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** An optional calendar date, "YYYY-MM-DD", from 1990 until tomorrow. "" and null become null. */
export const visitDate = z
    .string({ error: 'Use a date like 2026-08-14.' })
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || realDate(v), 'Use a date like 2026-08-14.')
    .refine((v) => v === null || (v >= '1990-01-01' && Date.parse(`${v}T00:00:00Z`) <= Date.now() + DAY_MS), "The date can't be in the future.");

export const reviewSchema = z.object({
    accessibility: rating('accessibility'),
    darkness: rating('darkness'),
    safety: rating('safety'),

    text: z
        .string({ error: 'Must be text.' })
        .trim()
        .max(2000, 'Use at most 2000 characters.')
        .nullish()
        .transform((v) => v ?? ''),

    cameraSettings: z.string({ error: 'Must be text.' }).nullish(),

    // The night they went (reviews.visited_on), "YYYY-MM-DD". Not in the future; a day of slack for time zones.
    visitedOn: visitDate,
});