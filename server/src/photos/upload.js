import multer from 'multer';
import { ApiError } from '../errors.js';

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // same limit as the `photos` bucket

const parser = multer({
    storage: multer.memoryStorage(), // the file stays in memory (<= 10 MB) until we hand it to Storage
    limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
}).single('file');

const invalidFile = (message) => new ApiError(422, 'invalid_field', 'Check the photo.', { file: message });

export function readUpload(req, res) {
    return new Promise((resolve, reject) => {
        parser(req, res, (err) => {
            if (!err) return resolve();
            if (err.code === 'LIMIT_FILE_SIZE') return reject(invalidFile('Photos can be up to 10 MB.'));
            if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT')
                return reject(invalidFile('Send one photo in the "file" field.'));
            reject(new ApiError(400, 'bad_request', 'Could not read the upload.'));
        });
    });
}

export function sniffImage(buffer) {
    if (!buffer || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg', contentType: 'image/jpeg' };
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
        return { ext: 'png', contentType: 'image/png' };
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
        return { ext: 'webp', contentType: 'image/webp' };
    return null;
}