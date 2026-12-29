/** More words than anyone types to find something, and few enough to keep a query quick. */
const MOST_WORDS = 12;

/** The words of a search, ready for `like`, in which % and _ would otherwise stand for any character. */
export const wordsOf = (search: string): string[] =>
  [...new Set(search.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MOST_WORDS).map((word) => word.replace(/[\\%_]/g, '\\$&'));
