import { z } from 'zod';

// What a Member's account fields must look like: signup, the username change and the password change share them.
export const username = z.string({ error: 'Enter a username.' }).trim().min(3, 'Use 3 to 30 characters.').max(30, 'Use 3 to 30 characters.');
export const newPassword = z
    .string({ error: 'Enter a new password.' })
    .min(8, 'Use at least 8 characters.')
    .refine((p) => Buffer.byteLength(p) <= 72, 'That password is too long.');

/** PATCH /me { username } */
export const editAccountSchema = z.object({ username });

/** PUT /me/password { currentPassword, newPassword }: the new one must differ from the current one. */
export const changePasswordSchema = z
    .object({
        currentPassword: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.'),
        newPassword,
    })
    .refine((b) => b.newPassword !== b.currentPassword, {
        path: ['newPassword'],
        message: 'Pick a password different from your current one.',
    });

// zod issues -> the contract's { fieldName: message } map (first message per field)
export function fieldsFrom(error) {
    const fields = {};
    for (const issue of error.issues) {
        const key = issue.path[0];
        if (key !== undefined && !(key in fields)) fields[key] = issue.message;
    }
    return fields;
}
