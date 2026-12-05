import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { signToken } from '../auth.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { deleteAccount } from '../deletion.js';
import { changePasswordSchema, editAccountSchema, fieldsFrom, newPassword, username } from '../accountSchemas.js';

export const authRouter = Router();
export const meRouter = Router();

const signupSchema = z.object({
    username,
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
    password: newPassword,
});

const loginSchema = z.object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
    password: z.string().min(1, 'Enter your password.'),
});


// bcrypt hash of 'not-a-real-password' at cost 12. It's a constant because Workers forbid
// random numbers (the salt) while the module loads, so hashSync can't run at the top level.
const DUMMY_HASH = '$2b$12$zN0zd7SPKQleO1Jy8gFzauXDtfHlX.Y42ErWrvjJocqk6wuc7.niO';

authRouter.post('/signup', async (req, res) => {
    const parsed = signupSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { username, email, password } = parsed.data;
    const password_hash = await bcrypt.hash(password, 12);

    const { data, error } = await supabase
        .from('users')
        .insert({ username, email, password_hash })
        .select('id, username, email')
        .single();

    if (error) {
        if (error.code === '23505') {
            const field = error.message.includes('username') ? 'username' : 'email';
            const message = field === 'username' ? 'That username is taken.' : 'An account with that email already exists.';
            throw new ApiError(409, 'conflict', message, { [field]: message });
        }
        throw error;
    }
    res.status(201).json({ token: signToken(data.id), member: data });
});

authRouter.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { email, password } = parsed.data;

    const { data: user, error } = await supabase
        .from('users')
        .select('id, username, email, password_hash')
        .eq('email', email)
        .maybeSingle();
    if (error) throw error;

    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new ApiError(401, 'invalid_credentials', 'Wrong email or password.');

    const { password_hash, ...member } = user;
    res.json({ token: signToken(user.id), member });
});

meRouter.get('/', requireAuth, async (req, res) => {
    const { data: member, error } = await supabase
        .from('users')
        .select('id, username, email')
        .eq('id', req.userId)
        .maybeSingle();
    if (error) throw error;
    if (!member) throw new ApiError(401, 'unauthorized', 'Log in to continue.');
    res.json(member);
});

const deleteAccountSchema = z.object({ password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.') });

// DELETE /me { password } -> 204. Deletes the Member with their Reviews, Photos, Field updates
// and Saved spots. Spots they added stay, credited to "Former member".
meRouter.delete('/', requireAuth, async (req, res) => {
    const parsed = deleteAccountSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    await deleteAccount(supabase, req.userId, parsed.data.password);
    res.status(204).end();
});

const TAKEN = 'That username is taken.';

// PATCH /me { username } -> Member. 409 { username } when another Member has it.
meRouter.patch('/', requireAuth, async (req, res) => {
    const parsed = editAccountSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { data, error } = await supabase
        .from('users')
        .update({ username: parsed.data.username })
        .eq('id', req.userId)
        .select('id, username, email')
        .maybeSingle();
    if (error) {
        if (error.code === '23505') throw new ApiError(409, 'conflict', TAKEN, { username: TAKEN });
        throw error;
    }
    if (!data) throw new ApiError(401, 'unauthorized', 'Log in to continue.');
    res.json(data);
});

// PUT /me/password { currentPassword, newPassword } -> 204. 422 { currentPassword } when it is wrong.
meRouter.put('/password', requireAuth, async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
    }
    const { currentPassword, newPassword: next } = parsed.data;
    const { data: user, error } = await supabase.from('users').select('password_hash').eq('id', req.userId).maybeSingle();
    if (error) throw error;
    if (!user) throw new ApiError(401, 'unauthorized', 'Log in to continue.');
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
        const wrong = 'That password is not right.';
        throw new ApiError(422, 'invalid_field', wrong, { currentPassword: wrong });
    }
    const update = await supabase.from('users').update({ password_hash: await bcrypt.hash(next, 12) }).eq('id', req.userId);
    if (update.error) throw update.error;
    res.status(204).end();
});
