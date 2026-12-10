import { BadRequestException } from '@nestjs/common';
export const internalRoles = new Set(
  'manutencao manutentor supervisor supervisor_apoio gestor ceo compras engenharia topografia orcamento administrativo financeiro contabilidade ti juridico consultor rh vendas ssma qualidade almoxarifado licitacao licitacao_gestor usina_icara loja_jr admin'.split(
    ' ',
  ),
);
export function invalid(reason: string): never {
  throw new BadRequestException(reason);
}
export function day(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value))
    return invalid('Data inválida.');
  const d = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== value)
    return invalid('Data inválida.');
  return d;
}
export function field(value: unknown, max: number, required = true) {
  if (value == null && !required) return '';
  if (
    typeof value !== 'string' ||
    (required && !value.trim()) ||
    value.length > max
  )
    return invalid('Confira os campos do documento.');
  return value.trim();
}
// Original PDF + ordered JPEG view pages. Only the uploader handles the original.
export const MAX_SGI_PDF = 30 * 1024 * 1024;
// Separate budget for the read-only previews; not part of the original PDF limit.
export const MAX_SGI_PACKAGE = 60 * 1024 * 1024;
export function unpack(data: Buffer) {
  if (data.length > MAX_SGI_PACKAGE)
    return invalid('Pacote de leitura muito grande.');
  const parts: Buffer[] = [];
  let i = 0;
  while (i < data.length) {
    if (i + 4 > data.length || parts.length >= 101)
      return invalid('Arquivo inválido ou acima de 100 páginas.');
    const n = data.readUInt32BE(i);
    i += 4;
    if (!n || i + n > data.length) return invalid('Arquivo incompleto.');
    parts.push(data.subarray(i, i + n));
    i += n;
  }
  const [pdf, ...pages] = parts;
  if (pdf && pdf.length > MAX_SGI_PDF)
    return invalid('Selecione um PDF de até 30 MB.');
  if (
    !pdf ||
    pdf.subarray(0, 5).toString() !== '%PDF-' ||
    !pages.length ||
    pages.some(
      (p) =>
        p.length < 4 ||
        p.readUInt16BE(0) !== 0xffd8 ||
        p.readUInt16BE(p.length - 2) !== 0xffd9,
    )
  )
    return invalid(
      'O envio precisa conter um PDF e suas páginas para leitura.',
    );
  return { pdf, pages };
}
