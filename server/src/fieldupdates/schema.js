// The body of POST /spots/:id/field-updates (contract: FieldUpdateRequest). No database in this file.
import { z } from 'zod';

// The contract's FieldUpdateKind; migration 005 enforces the same list on status_updates.kind.
export const FIELD_UPDATE_KINDS = ['road_access', 'new_lighting', 'gate_closure', 'weather_ground', 'other'];

export const fieldUpdateSchema = z.object({
    kind: z.enum(FIELD_UPDATE_KINDS, { error: `Choose one of: ${FIELD_UPDATE_KINDS.join(', ')}.` }),
    // status_updates.message holds 1 to 280 characters.
    text: z
        .string({ error: 'Write the update.' })
        .trim()
        .min(1, 'Write the update.')
        .max(280, 'Use at most 280 characters.'),
});