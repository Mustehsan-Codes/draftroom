/** Only paths on this site, so a crafted link can't send someone elsewhere after they sign in. */
export function safeReturnPath(value: unknown): string {
  return typeof value === 'string' && /^\/[^/\\]/.test(value) ? value : '/documents';
}
