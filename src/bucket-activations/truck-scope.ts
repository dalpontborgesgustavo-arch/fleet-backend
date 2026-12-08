export const truckUser = 'c883823e-1c14-4579-a8a2-4565d6f4a1be';
export function truckIdentity(value: unknown) {
  const match =
    /^(?:FROTA\s*0*(\d+)\s*[-–:]\s*)?([A-Z]{3})[-\s]?(\d)([A-J\d])(\d{2})$/.exec(
      String(value ?? '')
        .trim()
        .toUpperCase(),
    );
  if (!match) return null;
  const mid = /\d/.test(match[4])
    ? String.fromCharCode(65 + Number(match[4]))
    : match[4];
  return {
    plate: match[2] + match[3] + mid + match[5],
    fleet: match[1] ? String(Number(match[1])) : null,
  };
}
export type Truck = { plate: string; fleet: string };
export function truckCatalog(
  rows: {
    plate: string;
    fleet: string | null;
    tipoFrota: string | null;
    active: boolean;
  }[],
): Truck[] {
  const unique = new Map<string, Truck | null>();
  for (const row of rows) {
    const p = truckIdentity(row.plate);
    if (!p) continue;
    const isTruck = row.active && row.tipoFrota === 'Caminhões';
    unique.set(
      p.plate,
      !unique.has(p.plate) && isTruck
        ? {
            plate: p.plate,
            fleet: String(row.fleet ?? '').replace(/^0+(?=\d)/, ''),
          }
        : null,
    );
  }
  return [...unique.values()].filter((x): x is Truck => x !== null);
}
export function truckMatch(value: unknown, trucks: Truck[]) {
  const p = truckIdentity(value);
  return (
    !!p &&
    trucks.some((t) => t.plate === p.plate && (!p.fleet || p.fleet === t.fleet))
  );
}
