"""Lançamentos do Fechamento de Caixa sintético da JR MAT, caixa 2."""
import csv
import io
import os
import subprocess
import tempfile
from decimal import Decimal
from pathlib import Path


def consultar_pagamentos(cliente, inicio, fim_exclusivo):
    modelo = Path(__file__).with_suffix(".sql").read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory() as temp:
        consulta = Path(temp) / "pagamentos.sql"
        consulta.write_text(modelo.format(inicio=inicio, fim_exclusivo=fim_exclusivo), encoding="utf-8")
        resultado = subprocess.run(
            [str(cliente), "--sql", str(consulta)], capture_output=True, check=True,
            encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
    lancamentos = []
    for r in csv.DictReader(io.StringIO(resultado.stdout, newline="")):
        centavos = Decimal(r["valor"]) * 100
        if centavos != int(centavos):
            raise ValueError("Conferir precisão do lançamento " + r["referencia"])
        lancamentos.append(dict(
            date=r["dia"], method=r["modalidade"].strip(), kind=r["tipo"].strip(),
            reference=r["referencia"], series=r["serie"].strip(), document=r["documento"],
            receipt=r["recebimento"], amount=int(centavos), canceled=r["cancelado"] or None,
            description=r["descricao"].strip(),
        ))
    return lancamentos
