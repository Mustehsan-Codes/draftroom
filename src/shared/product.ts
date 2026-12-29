export const PRODUCT = {
  name: 'Draftroom',
  tagline: 'A shared document editor for writing, reviewing and sharing with a team.',
} as const;

/** Published on purpose: these accounts exist so a reviewer can try every role without registering. */
export const DEMO_PASSWORD = 'draftroom-demo';

export const DEMO_PEOPLE = [
  { name: 'Nadia Rahman', email: 'nadia@draftroom.test', role: 'owner', color: '#1F5C4A', about: 'Product lead. Owns the sample documents.' },
  { name: 'Tom Becker', email: 'tom@draftroom.test', role: 'editor', color: '#2F5FA8', about: 'Developer. Can edit what Nadia shares.' },
  { name: 'Grace Okafor', email: 'grace@draftroom.test', role: 'commenter', color: '#9A4B1E', about: 'Operations. Can comment and suggest.' },
  { name: 'Luis Ortega', email: 'luis@draftroom.test', role: 'viewer', color: '#7A3E86', about: 'Client contact. Can read and export.' },
] as const;

/** Cursor and avatar colors. Each keeps white text readable. */
export const PERSON_COLORS = ['#1F5C4A', '#2F5FA8', '#9A4B1E', '#7A3E86', '#A3324A', '#4A6B12', '#1B6C80', '#6A4A2F'] as const;

export const LIMITS = {
  title: 200,
  comment: 4000,
  suggestion: 2000,
  updateBytes: 1024 * 1024,
  importBytes: 4 * 1024 * 1024,
  /** About 150,000 words. Longer documents would be slow to open and edit in a browser. */
  importCharacters: 1_000_000,
  importsPerHour: 30,
  pageSize: 24,
} as const;
