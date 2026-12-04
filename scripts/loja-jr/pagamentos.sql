SELECT CONVERT(VARCHAR(10), m.dt_movto, 120) AS dia,
       CASE m.cd_forma_pagamento WHEN 1 THEN 'dinheiro' WHEN 3 THEN 'crediario'
            WHEN 12 THEN 'devolucao' ELSE 'forma-' + CAST(m.cd_forma_pagamento AS VARCHAR(12)) END AS modalidade,
       CASE WHEN m.id_operacao='S' AND UPPER(m.historico) LIKE '%TROCO%' THEN 'Troco'
            WHEN m.id_operacao='S' THEN 'Saída'
            WHEN m.id_tipo_movto='RB' THEN 'Recebimento de título'
            WHEN m.cd_forma_pagamento=12 THEN 'Crédito de devolução utilizado'
            ELSE 'Venda' END AS tipo,
       m.nr_movto AS referencia, m.serie AS serie, m.nr_documento AS documento,
       m.nr_recebimento AS recebimento,
       CASE WHEN m.id_operacao='S' THEN -m.vl_movto ELSE m.vl_movto END AS valor,
       CASE WHEN m.cd_forma_pagamento=3 AND n.id_situacao='CA'
            THEN CONVERT(VARCHAR(10),n.dt_cancela,120) END AS cancelado,
       f.ds_forma_pagamento AS descricao
FROM DBA.caixa_movto m
LEFT JOIN DBA.forma_pagamento f ON f.cd_forma_pagamento=m.cd_forma_pagamento
LEFT JOIN DBA.nota_fiscal_saida n ON m.cd_forma_pagamento=3 AND n.cd_empresa=m.cd_empresa_doc
     AND n.serie=m.serie AND n.nr_nota=m.nr_documento
WHERE m.cd_empresa=1 AND m.nr_caixa=2 AND m.dt_movto>='{inicio}' AND m.dt_movto<'{fim_exclusivo}'
  AND COALESCE(m.id_cofre,'N')='N' AND m.cd_forma_pagamento<>6
  AND (m.id_tipo_movto IN ('PV','RB') OR (m.cd_forma_pagamento=1 AND m.id_operacao='S'))
UNION ALL
SELECT CONVERT(VARCHAR(10),c.dt_emissao,120),
       CASE WHEN UPPER(TRIM(a.ds_administradora))='PIX' THEN 'pix'
            WHEN a.id_tipo_cartao='C' THEN 'credito' WHEN a.id_tipo_cartao='D' THEN 'debito'
            WHEN a.id_tipo_cartao='P' THEN 'parcelado' ELSE 'outro-cartao' END,
       'Recebimento',c.nr_controle,c.serie_titulo,c.nr_titulo,c.nr_recebimento,c.vl_cartao,NULL,a.ds_administradora
FROM DBA.cartao c
LEFT JOIN DBA.cartao_administradora a ON a.cd_administradora=c.cd_administradora
WHERE c.cd_empresa=1 AND c.nr_caixa=2 AND c.dt_emissao>='{inicio}' AND c.dt_emissao<'{fim_exclusivo}'
UNION ALL
SELECT CONVERT(VARCHAR(10),h.dt_emissao,120),
       CASE WHEN CAST(h.dt_vencto AS DATE)>CAST(h.dt_emissao AS DATE) THEN 'cheque-prazo' ELSE 'cheque-vista' END,
       'Recebimento',h.nr_controle,h.serie_titulo,h.nr_titulo,h.nr_recebimento,h.vl_cheque,NULL,'Cheque'
FROM DBA.cheque h
WHERE h.cd_empresa=1 AND h.nr_caixa=2 AND h.dt_emissao>='{inicio}' AND h.dt_emissao<'{fim_exclusivo}'
ORDER BY 1,2,4
