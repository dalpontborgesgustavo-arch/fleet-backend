// Aethos introduced separate item IDs for aggregate receipts measured in tonnes.
// Keep the source ID in the ledger; group it only when calculating the report.
export const TONNE_AGGREGATE_CANONICAL: Readonly<Record<number, number>> = {
  17788: 111, 17610: 1465, 17684: 968, 17805: 968, 17806: 968,
};
export const isTonneUnit = (value: unknown) =>
  ['TN', 'T', 'TON', 'TONELADA', 'TONELADAS'].includes(String(value ?? '').trim().toUpperCase());
