import { documentAuthor, workAuthors } from './sgi-authors';

it('unifica somente identidades confirmadas, preservando homônimos', () => {
  const names = workAuthors([
    'Gabriel Búrigo',
    'GABRIEL GUISLON BURIGO',
    'Eduardo Rech',
    'EDUARDO RODRIGUES RECH',
    'Maria Silva',
    'Maria Souza',
    '  ',
  ]);
  expect(names).toEqual([
    'EDUARDO RODRIGUES RECH',
    'GABRIEL GUISLON BURIGO',
    'Maria Silva',
    'Maria Souza',
  ]);
  expect(documentAuthor('Eduardo Rech', names)).toBe('EDUARDO RODRIGUES RECH');
  expect(() => documentAuthor('Maria', names)).toThrow();
});
it('permite manter apenas o autor legado da revisão desse documento', () => {
  expect(documentAuthor('Autor anterior', [], 'Autor anterior')).toBe(
    'Autor anterior',
  );
  expect(documentAuthor('', [])).toBe('');
  expect(() => documentAuthor('Autor anterior', [])).toThrow();
});
