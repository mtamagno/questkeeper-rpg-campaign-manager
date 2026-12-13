import { type LocalizedText } from '@guild/models/language.model';

/** Old archives can use placeholder sentences. Partial profiles may omit facets entirely. */
export function hasProfileText(value?: LocalizedText): boolean {
  return Object.values(value ?? {}).some(
    (text) =>
      typeof text === 'string' &&
      text.trim().length > 0 &&
      !/not yet recorded|non ancora registrat/i.test(text),
  );
}
