import { normalizedName } from '../production-control/production-control.catalog';
import { invalid } from './sgi.rules';

// Explicit, confirmed identities used by the Produção de Obras selector.
const aliases: Record<string, string> = {
  'GABRIEL BURIGO': 'GABRIEL GUISLON BURIGO',
  'EDUARDO RECH': 'EDUARDO RODRIGUES RECH',
};
function canonical(name: string) {
  const key = normalizedName(name);
  return Object.hasOwn(aliases, key) ? aliases[key] : name.trim();
}
export function workAuthors(engineers: string[]) {
  const names = new Map<string, string>();
  for (const name of engineers) {
    const display = canonical(name);
    const key = normalizedName(display);
    if (key && !names.has(key)) names.set(key, display);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
export function documentAuthor(
  input: string,
  options: string[],
  previous?: string,
) {
  if (!input) return '';
  const match = options.find(
    (n) => normalizedName(n) === normalizedName(canonical(input)),
  );
  if (match) return match;
  if (previous && input === previous) return previous;
  return invalid('Selecione um autor do catálogo de Obras.');
}
