import { describe, expect, test } from 'vitest';
import { ACTIONS, can, ROLES, type Action, type Role } from '@/shared/policy';

/** Written out separately from the policy, so an accidental change there fails here. */
const EXPECTED: Record<Action, Role[]> = {
  view: ['owner', 'editor', 'commenter', 'viewer'],
  edit: ['owner', 'editor'],
  comment: ['owner', 'editor', 'commenter'],
  resolveAnyComment: ['owner', 'editor'],
  decideSuggestion: ['owner', 'editor'],
  viewHistory: ['owner', 'editor'],
  restoreVersion: ['owner'],
  rename: ['owner'],
  manageAccess: ['owner'],
  delete: ['owner'],
};

describe('permission policy', () => {
  test.each(ACTIONS.flatMap((action) => ROLES.map((role) => [role, action] as const)))('%s, %s', (role, action) => {
    expect(can(role, action)).toBe(EXPECTED[action].includes(role));
  });

  test('someone without a role may do nothing', () => {
    expect(ACTIONS.some((action) => can(null, action) || can(undefined, action))).toBe(false);
  });
});
