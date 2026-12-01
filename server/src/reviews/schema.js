import { z } from 'zod';

const rating = (what) =>
    z
        .number({ error: `Rate ${what} from 1 to 5.` })
        .int(`Rate ${what} from 1 to 5.`)
        .min(1, `Rate ${what} from 1 to 5.`)
        .max(5, `Rate ${what} from 1 to 5.`);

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
});