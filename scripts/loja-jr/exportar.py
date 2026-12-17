"""Extração mensal da JR MAT. Usa o cliente de leitura do GIV instalado no Windows."""
import argparse
import calendar
import csv
import io
import json
import os
import subprocess
import tempfile
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from pagamentos import consultar_pagamentos
from promocoes import consultar_promocoes

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("mes", help="Mês em AAAA-MM")
parser.add_argument("--cliente", type=Path, required=True, help="Caminho do giv.cmd")
parser.add_argument("--destino", type=Path, required=True, help="Diretório privado das extrações")
args = parser.parse_args()
inicio = date.fromisoformat(args.mes + "-01")
ultimo = min(date(inicio.year, inicio.month, calendar.monthrange(inicio.year, inicio.month)[1]), date.today())
if ultimo < inicio:
    parser.error("O mês solicitado ainda não começou.")

sql = Path(__file__).with_name("vendas.sql").read_text(encoding="utf-8").format(
    inicio=inicio.isoformat(), fim_exclusivo=(ultimo + timedelta(days=1)).isoformat()
)
atualizado = datetime.now(timezone.utc).isoformat()
with tempfile.TemporaryDirectory() as temp:
    consulta = Path(temp) / "vendas.sql"
    consulta.write_text(sql, encoding="utf-8")
    result = subprocess.run([str(args.cliente.resolve()), "--sql", str(consulta)],
                            capture_output=True, encoding="utf-8", check=True)
clientes = {}
linhas = []
def centavos(valor):
    return int((Decimal(valor) * 100).to_integral_exact())

for row in csv.DictReader(io.StringIO(result.stdout, newline="")):
    chave_cliente = (row["cd_empresa_cliente"], row["cd_cliente"])
    linhas.append(dict(
        date=row["dia"], kind=row["tipo"].strip(), series=row["serie"].strip(),
        document=row["documento"], item=row["item"].strip(), movement=row["movimento"],
        product=row["produto"].strip(), description=row["descricao"].strip(),
        category=row["categoria"] or "0", categoryName=row["nome_categoria"].strip() or "Sem categoria",
        customer=clientes.setdefault(chave_cliente, len(clientes) + 1),
        quantity=float(Decimal(row["quantidade"])), revenue=centavos(row["valor"]),
        cost=centavos(row["custo"]) if row["custo"] else None,
    ))
promocoes = consultar_promocoes(args.cliente.resolve(), inicio, ultimo + timedelta(days=1))
snapshot = dict(month=args.mes, through=ultimo.isoformat(), updatedAt=atualizado,
                rows=linhas, promotions=promocoes,
                payments=consultar_pagamentos(args.cliente.resolve(), inicio, ultimo + timedelta(days=1)))
# Releia também referências antigas ajustadas após o fechamento. O painel
# consome o livro da carga mais nova e não soma cópias de meses diferentes.
if args.mes == date.today().strftime("%Y-%m"):
    try:
        from custos_giv import extrair as extrair_custos
        snapshot["costLedger"] = extrair_custos(args.cliente.resolve(), ultimo)
    except (ImportError, OSError, ValueError, KeyError, ArithmeticError, subprocess.SubprocessError) as exc:
        print("Custos GIV indisponíveis nesta carga: " + type(exc).__name__, file=__import__("sys").stderr)
if args.mes >= "2026-12":
    try:
        from conferencia_giv import extrair as extrair_conferencia
        snapshot["conferenciaGiv"] = extrair_conferencia(args.cliente.resolve(), inicio, ultimo + timedelta(days=1))
    except (ImportError, OSError, ValueError, KeyError, ArithmeticError, subprocess.SubprocessError) as exc:
        print("Conferência GIV indisponível nesta carga: " + type(exc).__name__, file=__import__("sys").stderr)
args.destino.mkdir(parents=True, exist_ok=True)
with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.destino, delete=False) as output:
    json.dump(snapshot, output, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
try:
    os.replace(output.name, args.destino / (args.mes + ".json"))
finally:
    Path(output.name).unlink(missing_ok=True)
print(f"{args.mes}: {len(linhas)} lançamentos até {ultimo:%d/%m/%Y}")
