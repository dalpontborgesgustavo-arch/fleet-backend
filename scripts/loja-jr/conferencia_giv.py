"""Relatório operacional de títulos da JR MAT. Somente consultas SELECT; valores em centavos."""
import csv, io, os, subprocess, tempfile
from collections import defaultdict
from decimal import Decimal
from datetime import timedelta
from pathlib import Path

def rows(cliente, sql):
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'conferencia.sql'; f.write_text(sql,encoding='utf-8')
        p=subprocess.run([str(cliente),'--sql',str(f)],capture_output=True,check=True,encoding='utf-8',env={**os.environ,'PYTHONIOENCODING':'utf-8'})
    return [{k:(v or '').strip() for k,v in r.items()} for r in csv.DictReader(io.StringIO(p.stdout))]

def cent(v):
    c=Decimal(v)*100
    if c!=int(c):raise ValueError('Valor GIV com fração de centavo')
    return int(c)
def dinheiro(c):return f'{c/100:,.2f}'.replace(',','@').replace('.',',').replace('@','.')
def dia(d):return '/'.join(d.split('-')[::-1])

def extrair(cliente,inicio,fim):
    a,b=inicio.isoformat(),fim.isoformat()
    nf=rows(cliente,f"""SELECT CONVERT(VARCHAR(10),n.dt_emissao,120) AS dia,n.serie,n.nr_nota AS doc,n.vl_total_nota AS valor,n.cd_condicao_pagto AS cond,p.ds_condicao_pagto AS nome,CASE WHEN EXISTS (SELECT 1 FROM DBA.titulo_receber t WHERE t.cd_empresa=n.cd_empresa AND t.serie=n.serie AND t.nr_titulo=n.nr_nota AND t.cd_pessoa=n.cd_cliente AND CAST(t.dt_emissao AS DATE)=CAST(n.dt_emissao AS DATE) AND t.cd_forma_pagamento=21 AND t.id_situacao<>'CA') THEN 1 ELSE 0 END AS carne FROM DBA.nota_fiscal_saida n LEFT JOIN DBA.condicao_pagto p ON p.cd_condicao_pagto=n.cd_condicao_pagto WHERE n.cd_empresa=1 AND n.nr_caixa=2 AND n.id_situacao<>'CA' AND n.dt_emissao>='{a}' AND n.dt_emissao<'{b}' ORDER BY n.dt_emissao,n.serie,n.nr_nota""")
    rb=rows(cliente,f"""SELECT CONVERT(VARCHAR(10),t.dt_pagto,120) AS dia,t.nr_recebimento AS recibo,t.nr_caixa_baixa AS caixa,t.serie,t.nr_titulo AS doc,t.nr_parcela AS parcela,t.cd_forma_pagamento AS origem,t.id_situacao AS situacao,t.vl_pago AS pago FROM DBA.titulo_receber t WHERE t.cd_empresa=1 AND t.cd_forma_pagamento IN (21,23) AND t.dt_pagto>='{a}' AND t.dt_pagto<'{b}' AND t.id_situacao IN ('BA','BP') AND t.nr_recebimento>0 AND t.vl_pago>0 ORDER BY t.dt_pagto,t.nr_recebimento,t.serie,t.nr_titulo,t.nr_parcela""")
    formas=rows(cliente,f"""SELECT CONVERT(VARCHAR(10),c.dt_emissao,120) AS dia,c.nr_recebimento AS recibo,c.nr_caixa AS caixa,CASE WHEN UPPER(TRIM(a.ds_administradora))='PIX' THEN 'PIX' WHEN a.id_tipo_cartao='C' THEN 'Cartão de crédito' WHEN a.id_tipo_cartao='D' THEN 'Cartão de débito' WHEN a.id_tipo_cartao='P' THEN 'Cartão parcelado' ELSE 'Outro cartão' END AS meio FROM DBA.cartao c LEFT JOIN DBA.cartao_administradora a ON a.cd_administradora=c.cd_administradora WHERE c.cd_empresa=1 AND c.dt_emissao>='{a}' AND c.dt_emissao<'{b}' AND c.nr_recebimento>0 UNION ALL SELECT CONVERT(VARCHAR(10),h.dt_emissao,120),h.nr_recebimento,h.nr_caixa,'Cheque' FROM DBA.cheque h WHERE h.cd_empresa=1 AND h.dt_emissao>='{a}' AND h.dt_emissao<'{b}' AND h.nr_recebimento>0 UNION ALL SELECT CONVERT(VARCHAR(10),m.dt_movto,120),m.nr_recebimento,m.nr_caixa,'Dinheiro' FROM DBA.caixa_movto m WHERE m.cd_empresa=1 AND m.id_tipo_movto='RB' AND m.cd_forma_pagamento=1 AND m.id_operacao='E' AND m.dt_movto>='{a}' AND m.dt_movto<'{b}' AND m.nr_recebimento>0""")
    meios=defaultdict(set)
    for r in formas:meios[(r['dia'],r['recibo'],r['caixa'])].add(r['meio'])
    sec=[];tot=[]
    def add(name,cols,values,flags,total):
        sec.append(dict(title=name,columns=cols,rows=values,flags=flags))
        tot.append(dict(name=name,giv=total,excel=None))
    for name,items in [('Cobrar na entrega',[r for r in nf if r['cond']=='103']),('Carnês',[r for r in nf if r['carne']=='1'])]:
        add(name,['Emissão','Série/nota','Condição','Valor da nota (R$)'],[[dia(r['dia']),r['serie']+'/'+r['doc'],r['nome'],dinheiro(cent(r['valor']))] for r in items],[None]*len(items),sum(cent(r['valor']) for r in items))
    vals=[];flags=[]
    for r in rb:
        ms=meios.get((r['dia'],r['recibo'],r['caixa']),set())
        vals.append([dia(r['dia']),r['recibo'],r['caixa'] or 'Não informado',r['serie']+'/'+r['doc'],r['parcela'],'Carnê' if r['origem']=='21' else 'Cobrar na entrega',r['situacao'],dinheiro(cent(r['pago'])),', '.join(sorted(ms)) or 'Não confirmado'])
        flags.append(not ms or not r['caixa'])
    add('Recebimentos',['Data da baixa','Recibo','Caixa','Série/título','Parcela','Origem','Situação','Pago (R$)','Meios observados no recibo'],vals,flags,sum(cent(r['pago']) for r in rb))
    return dict(schema=1,month=a[:7],asOf=(fim-timedelta(days=1)).isoformat(),deliveryDocuments=[r['serie']+'/'+r['doc'] for r in nf if r['cond']=='103'],totals=tot,sections=sec,notes=['Emissão: caixa 2, notas não canceladas. Cobrar na entrega: condição 103. Carnê: valor integral das notas com título forma 21; não inclui boleto só por ter sido vendido a prazo.','Recebimentos: valores pagos nas parcelas de entrega e carnê, situações BA e BP com recibo. Todos os caixas entram, inclusive os sem identificação. O meio é observado no recibo, sem rateio presumido. Devoluções, cancelamentos e renegociações não são contados como recebimento.'])
