import jwt from 'jsonwebtoken';
import { ApiError } from '../errors.js';

export function requireAuth(req, _res, next) {
    const header = req.get('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new ApiError(401, 'unauthorized', 'Log in to continue.');
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        req.userId = payload.sub;
        next();
    } catch {
        throw new ApiError(401, 'unauthorized', 'Your session has expired. Log in again.');
    }
}