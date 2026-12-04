"""Consulta as vigências promocionais dos produtos ativos na tabela da JR MAT."""
import csv
import io
import os
import subprocess
import tempfile
from decimal import Decimal
from pathlib import Path


def consultar_promocoes(cliente, inicio, fim_exclusivo):
    sql = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory() as temp:
        arquivo = Path(temp) / "promocoes.sql"
        arquivo.write_text(sql.format(inicio=inicio, fim_exclusivo=fim_exclusivo), encoding="utf-8")
        resultado = subprocess.run(
            [str(cliente), "--sql", str(arquivo)], capture_output=True, check=True,
            encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
    produtos = {}
    for linha in csv.DictReader(io.StringIO(resultado.stdout, newline="")):
        codigo = linha["produto"].strip()
        if codigo in produtos or linha["inicio"] > linha["fim"]:
            raise ValueError(f"Conferir as vigências promocionais do produto {codigo}.")
        produtos[codigo] = dict(
            name=linha["descricao"].strip(), brand=linha["marca"].strip() or "Sem marca",
            cement=linha["cimento"] == "1", start=linha["inicio"], end=linha["fim"],
            cashPrice=str(Decimal(linha["vista"])) if linha["vista"] else None,
            termPrice=str(Decimal(linha["prazo"])) if linha["prazo"] else None,
        )
    return produtos
