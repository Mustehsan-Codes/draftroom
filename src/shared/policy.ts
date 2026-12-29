/** The single source of truth for who may do what. The API, the interface and the tests all read this table. */

export const SHARE_ROLES = ['editor', 'commenter', 'viewer'] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];

export const ROLES = ['owner', ...SHARE_ROLES] as const;
export type Role = (typeof ROLES)[number];

const PERMISSIONS = {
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
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof PERMISSIONS;
export const ACTIONS = Object.keys(PERMISSIONS) as Action[];

export function can(role: Role | null | undefined, action: Action): boolean {
  return role != null && (PERMISSIONS[action] as readonly Role[]).includes(role);
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  editor: 'Editor',
  commenter: 'Commenter',
  viewer: 'Viewer',
};

export const ROLE_DESCRIPTIONS: Record<ShareRole, string> = {
  editor: 'Can edit, comment and see history',
  commenter: 'Can comment and suggest changes',
  viewer: 'Can read and export',
};
