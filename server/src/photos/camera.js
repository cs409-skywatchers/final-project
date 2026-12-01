import { ApiError } from '../errors.js';

const EMPTY = { camera_model: null, focal_length_mm: null, aperture: null, shutter_seconds: null, iso: null };

const invalid = (message) =>
    new ApiError(422, 'invalid_field', 'Check the camera settings.', { cameraSettings: message });

const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;

/** Parts split on "·" or "|". Anything unrecognised becomes the camera model. Throws a 422 for bad numbers. */
export function parseCameraSettings(text) {
    const raw = (text ?? '').trim();
    if (!raw) return { ...EMPTY };
    if (raw.length > 200) throw invalid('Use 200 characters or fewer.');

    const result = { ...EMPTY };
    const leftovers = [];
    for (const part of raw.split(/\s*[·|]\s*/)) {
        if (!part) continue;
        let m;
        if ((m = part.match(/^(\d+(?:\.\d+)?)\s*mm$/i))) result.focal_length_mm = Number(m[1]);
        else if ((m = part.match(/^f\s*\/?\s*(\d+(?:\.\d+)?)$/i))) result.aperture = Number(m[1]);
        else if ((m = part.match(/^iso\s*(\d+)$/i))) result.iso = Number(m[1]);
        else if ((m = part.match(/^(\d+)\s*\/\s*(\d+(?:\.\d+)?)\s*s(?:ec)?$/i)))
            result.shutter_seconds = Number(m[1]) / Number(m[2]);
        else if ((m = part.match(/^(\d+(?:\.\d+)?)\s*(?:s|sec|")$/i))) result.shutter_seconds = Number(m[1]);
        else leftovers.push(part);
    }
    if (leftovers.length) result.camera_model = leftovers.join(' ');

    const { focal_length_mm: f, aperture: a, shutter_seconds: s, iso } = result;
    if (f !== null && !inRange(f, 1, 5000)) throw invalid('Focal length must be between 1 and 5000 mm.');
    if (a !== null && !inRange(a, 0.5, 64)) throw invalid('Aperture must be between f/0.5 and f/64.');
    if (s !== null && !inRange(s, 0.000001, 3600)) throw invalid('Shutter speed must be between 1/1,000,000 s and 1 hour.');
    if (iso !== null && !inRange(iso, 1, 6400000)) throw invalid('ISO must be between 1 and 6,400,000.');
    return result;
}