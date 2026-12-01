import { supabase } from '../db.js';
import { ApiError } from '../errors.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveSpotId(key) {
    const bySource = await supabase.from('spots').select('id').eq('source_id', key).maybeSingle();
    if (bySource.error) throw bySource.error;
    if (bySource.data) return bySource.data.id;

    if (UUID.test(key)) {
        const byId = await supabase.from('spots').select('id').eq('id', key).maybeSingle();
        if (byId.error) throw byId.error;
        if (byId.data) return byId.data.id;
    }
    throw new ApiError(404, 'not_found', 'No such spot.');
}