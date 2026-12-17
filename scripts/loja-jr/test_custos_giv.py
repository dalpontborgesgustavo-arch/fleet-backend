import unittest
from datetime import date
from custos_giv import convert


class TestExpenses(unittest.TestCase):
    def batch(self, data):
        header = "movimento,centro,dia,referencia,codigo,conta,natureza,grupo,valor\n"
        return convert(header + data, date(2025, 1, 1), date(2026, 12, 17))

    def test_sinais_centavos_e_referencia_independente(self):
        result = self.batch("5,01,2026-11-02,2026-10-31,8,Energia ,V,Despesas,-5.0100\n"
                            "8,04,2026-12-01,,8,Energia,V,Despesas,12.00")
        self.assertEqual([r["cost"] for r in result["rows"]], [-501, 1200])
        self.assertEqual(result["rows"][0]["reference"], "2026-10-31")
        self.assertIsNone(result["rows"][1]["reference"])
        self.assertEqual(result["accounts"]["8"]["name"], "Energia")

    def test_rejeita_dados_invalidos(self):
        line = "4,01,2026-11-02,2026-11-01,4,Folha,F,Despesas,5.00\n"
        for data in ["", line + line, line.replace(",01,", ",02,"), line.replace("5.00","5.003")]:
            with self.assertRaises(ValueError):
                self.batch(data)
