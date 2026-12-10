"""Prepara o arquivo privado de uma conferência revisada; não altera vendas ou baixas."""
import argparse, json, re
from datetime import date
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path

class Report(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self.names, self.texts = [], [], []
        self.tag, self.buf = None, []
    def handle_starttag(self, tag, attrs):
        if tag == 'table': self.tables.append([])
        if tag == 'tr': self.tables[-1].append([])
        if tag in ('td','th','p','summary'): self.tag, self.buf = tag, []
    def handle_data(self, data):
        if self.tag: self.buf.append(data)
    def handle_endtag(self, tag):
        if tag != self.tag: return
        value=''.join(self.buf).strip()
        if tag in ('td','th'): self.tables[-1][-1].append(value)
        elif tag=='summary': self.names.append(value)
        elif tag=='p': self.texts.append(value)
        self.tag=None

def amount(v):
    return int(Decimal(v.replace('.','').replace(',','.'))*100)
def transform(html, month, asof):
    r=Report();r.feed(html);r.close()
    if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',month): raise ValueError('Mês inválido')
    date.fromisoformat(asof)
    if len(r.tables)!=8 or len(r.names)!=6: raise ValueError('Estrutura inesperada do relatório')
    totals=[]
    for label,_,x,_,g,d in r.tables[0][1:]:
        if amount(g)-amount(x)!=amount(d): raise ValueError('Diferença inválida')
        totals.append(dict(name=label.rstrip('³'),excel=amount(x),giv=amount(g)))
    sections=[]
    for i,(title,table) in enumerate(zip(r.names,r.tables[2:])):
        headers,*rows=table
        if not headers or any(len(row)!=len(headers) for row in rows): raise ValueError('Tabela inválida')
        def flag(row):
            if i in (0,2): return not row[4].startswith('Compatível por')
            if i in (1,3): return not row[-1].isdigit()
            if i==4: return True if row[-1]=='Não confirmado' else None
            return True  # Planilha de recebimentos sem chave de parcela
        sections.append(dict(title=title,columns=headers,rows=rows,flags=list(map(flag,rows))))
    scope=r.tables[1][1:]
    notes=r.texts[1:]+['Baixas por caixa: '+ '; '.join(f'{c}: {n} parcela(s), R$ {v}' for c,n,v in scope)+'.']
    return dict(schema=1,month=month,asOf=asof,totals=totals,sections=sections,notes=notes)
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for a in ('relatorio','mes','apurado','saida'):p.add_argument(a)
    a=p.parse_args()
    obj=transform(Path(a.relatorio).read_text(encoding='utf-8'),a.mes,a.apurado)
    Path(a.saida).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
