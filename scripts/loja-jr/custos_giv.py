"""Livro gerencial da JR MAT, sem históricos, favorecidos ou dados pessoais."""
import csv
import io
import json
import subprocess
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

# O movimento pertence a uma única linha, mesmo quando as duas datas diferem.
# O centro 02 (pessoal) fica fora da extração. A receita não compensa despesas.
SQL = """SELECT m.nr_movto AS movimento, m.cd_centro_custo AS centro,
    CONVERT(varchar(10),m.dt_movto,120) AS dia,
    CONVERT(varchar(10),m.dt_referencia,120) AS referencia,
    m.cd_tipo_despesa AS codigo, d.ds_tipo_despesa AS conta,
    d.id_tipo_despesa AS natureza, g.ds_tipo_despesa_grupo AS grupo,
    m.vl_movto AS valor
FROM DBA.centro_custo_movto m
JOIN DBA.tipo_despesa d ON d.cd_tipo_despesa=m.cd_tipo_despesa
LEFT JOIN DBA.tipo_despesa_grupo g ON g.cd_tipo_despesa_grupo=d.cd_tipo_despesa_grupo
WHERE m.cd_empresa=1 AND m.cd_centro_custo IN ('01','03','04')
  AND d.id_operacao='D' AND m.dt_movto<'{end}'
  AND (m.dt_movto>='{start}' OR m.dt_referencia>='{start}')
ORDER BY m.dt_movto,m.nr_movto"""

def convert(source, start, through):
    accounts, rows, seen = {}, [], set()
    for r in csv.DictReader(io.StringIO(source, newline="")):
        mid, center = r["movimento"].strip(), r["centro"].strip()
        if not mid or mid in seen or center not in ("01", "03", "04"):
            raise ValueError("Movimento de despesa inválido ou repetido")
        seen.add(mid)
        day = date.fromisoformat(r["dia"])
        ref = date.fromisoformat(r["referencia"]) if r["referencia"] else None
        if day > through or (day < start and not (ref and start <= ref <= through)):
            continue
        code = str(int(r["codigo"]))
        accounts[code] = dict(name=r["conta"].strip(), nature=r["natureza"].strip(),
                              group=r["grupo"].strip())
        amount = Decimal(r["valor"]) * 100
        if not amount.is_finite() or amount != amount.to_integral_value():
            raise ValueError("Valor de despesa inválido")
        rows.append(dict(id=mid, center=center, account=code, date=day.isoformat(),
                         reference=ref.isoformat() if ref else None, cost=int(amount)))
    if not rows:
        raise ValueError("Extração de despesas vazia")
    return dict(start=start.isoformat(), through=through.isoformat(), accounts=accounts, rows=rows,
                updatedAt=datetime.now(timezone.utc).isoformat())


def extrair(cliente, through):
    start = date(through.year - 1, 1, 1)
    with TemporaryDirectory() as tmp:
        sql = Path(tmp) / "despesas.sql"
        sql.write_text(SQL.format(start=start, end=through+timedelta(days=1)), encoding="utf-8")
        result = subprocess.run([str(cliente), "--sql", str(sql)], capture_output=True,
                                encoding="utf-8", check=True, timeout=100)
    return convert(result.stdout, start, through)


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cliente", type=Path, required=True)
    p.add_argument("--destino", type=Path, required=True)
    args = p.parse_args()
    result = extrair(args.cliente.resolve(), date.today())
    args.destino.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Movimentos:",len(result["rows"]), "Contas:",len(result["accounts"]), "Até:",result["through"])
