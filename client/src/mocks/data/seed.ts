import type { Member } from '../../api/contract'

/** Already registered, so signing up with this email or username shows the taken-name errors. */
export const SEED_MEMBER: Member & { password: string } = {
  id: 'member-seed', username: 'stargazer', email: 'stargazer@example.com', password: 'demo-password',
}
