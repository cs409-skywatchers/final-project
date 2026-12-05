// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changePasswordSchema, editAccountSchema, fieldsFrom } from '../src/accountSchemas.js';

const fields = (schema, body) => {
    const r = schema.safeParse(body);
    return r.success ? null : fieldsFrom(r.error);
};

test('a new username is trimmed and 3 to 30 characters', () => {
    assert.equal(editAccountSchema.parse({ username: '  nightowl ' }).username, 'nightowl');
    assert.deepEqual(fields(editAccountSchema, { username: 'ab' }), { username: 'Use 3 to 30 characters.' });
    assert.deepEqual(fields(editAccountSchema, { username: 'x'.repeat(31) }), { username: 'Use 3 to 30 characters.' });
    assert.deepEqual(fields(editAccountSchema, {}), { username: 'Enter a username.' });
});

test('a password change needs the current password and a new one of 8+ characters', () => {
    assert.equal(fields(changePasswordSchema, { currentPassword: 'old-password', newPassword: 'new-password' }), null);
    assert.deepEqual(fields(changePasswordSchema, { newPassword: 'new-password' }), { currentPassword: 'Enter your current password.' });
    assert.deepEqual(fields(changePasswordSchema, { currentPassword: 'old-password', newPassword: 'short' }), { newPassword: 'Use at least 8 characters.' });
    assert.deepEqual(fields(changePasswordSchema, { currentPassword: 'old-password', newPassword: 'é'.repeat(37) }), { newPassword: 'That password is too long.' });
});

test('the new password must differ from the current one', () => {
    assert.deepEqual(fields(changePasswordSchema, { currentPassword: 'same-password', newPassword: 'same-password' }),
        { newPassword: 'Pick a password different from your current one.' });
});
