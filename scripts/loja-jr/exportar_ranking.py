"""Exporta o ranking JR MAT em leitura. Publique o índice depois dos arquivos da versão."""
import argparse
import calendar
import csv
import io
import json
import os
import subprocess
import tempfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

def query(client, sql, work):
    source = work / "consulta.sql"
    source.write_text(sql, encoding="utf-8")
    result = subprocess.run([str(client), "--sql", str(source)], capture_output=True, check=True,
                            encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    return list(csv.DictReader(io.StringIO(result.stdout, newline="")))

def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")

def export(client, output, through, directory):
    base_year = through.year - 1
    query_template = Path(__file__).with_name("ranking.sql").read_text(encoding="utf-8")
    output.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)
    version = now.strftime("%Y%m%dT%H%M%S%fZ")
    totals = defaultdict(lambda: [0, 0, 0])
    labels = json.loads(directory.read_text(encoding="utf-8-sig")) if directory else {}
    names = {}
    with tempfile.TemporaryDirectory(dir=output) as temp:
        work = Path(temp)
        payload = work / version
        payload.mkdir()
        flags = query(client, "SELECT id_desconsidera_frete_ranking_vendedor AS frete FROM DBA.empresa WHERE cd_empresa=1", work)
        if not flags or flags[0]["frete"] == "S":
            raise ValueError("Conferir a regra de frete da JR MAT no relatório de vendedores.")
        holidays = query(client, f"SELECT DISTINCT CONVERT(varchar(10),dt_feriado,120) AS dia FROM DBA.feriado WHERE YEAR(dt_feriado) BETWEEN {base_year} AND {through.year} ORDER BY dia", work)
        for year in (base_year, through.year):
            sellers = defaultdict(list)
            for month in range(1, 13):
                first = date(year, month, 1)
                if first > through:
                    break
                end = min(date(year, month, calendar.monthrange(year, month)[1]), through) + timedelta(days=1)
                for row in query(client, query_template.format(inicio=first, fim=end), work):
                    seller = row["vendedor"].strip() or "sem"
                    names[seller] = labels.get(seller) or ("Sem vendedor" if seller == "sem" else f"Vendedor {seller}")
                    q = int(Decimal(row["quantidade"]) * 10000)
                    value = int(Decimal(row["valor"]) * 1_000_000)
                    day = row["dia"]
                    if not first.isoformat() <= day < end.isoformat():
                        raise ValueError("Data fora do período")
                    sales = totals[(day, seller)]
                    sales[0] += q
                    sales[1] += value
                    sales[2] += 1
                    sellers[seller].append(dict(date=day, kind=row["tipo"].strip(),
                        document=" ".join(filter(None,[row["serie"].strip(), row["documento"]])),
                        item=row["item"].strip(), movement=row["movimento"], product=row["produto"],
                        description=row["descricao"].strip(), quantity=q, revenue=value))
            for seller, entries in sellers.items():
                dump(payload / f"{year}-{seller}.json", entries)
            print(year, sum(map(len, sellers.values())), "lançamentos", flush=True)
        summary = dict(version=version, through=through.isoformat(), updatedAt=now.isoformat(), revenueScale=1_000_000,
                       holidays=[r["dia"] for r in holidays], sellers=names,
                       days=[dict(date=d, seller=s, quantity=t[0], revenue=t[1], count=t[2])
                             for (d,s),t in sorted(totals.items())])
        dump(work / "indice.json", summary)
        os.rename(payload, output / version)
        os.replace(work / "indice.json", output / "indice.json")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cliente", required=True, type=Path)
    parser.add_argument("--destino", required=True, type=Path)
    parser.add_argument("--ate", type=date.fromisoformat, default=date.today())
    parser.add_argument("--vendedores", type=Path, help="Mapa privado de código e nome conforme cadastro GIV")
    args = parser.parse_args()
    if args.ate > date.today():
        parser.error("Data futura")
    export(args.cliente.resolve(), args.destino.resolve(), args.ate, args.vendedores)
