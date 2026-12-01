import { supabase } from '../db.js';
import { ApiError } from '../errors.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findSpot(key) {
    const bySource = await supabase.from('spots').select('id, source_id').eq('source_id', key).maybeSingle();
    if (bySource.error) throw bySource.error;
    if (bySource.data) return bySource.data;

    if (UUID.test(key)) {
        const byId = await supabase.from('spots').select('id, source_id').eq('id', key).maybeSingle();
        if (byId.error) throw byId.error;
        if (byId.data) return byId.data;
    }
    throw new ApiError(404, 'not_found', 'No such spot.');
}

export async function resolveSpotId(key) {
    return (await findSpot(key)).id;
}