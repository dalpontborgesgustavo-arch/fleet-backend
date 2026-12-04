SELECT CONVERT(varchar(10), v.dt_emissao, 120) AS dia, i.cd_funcionario AS vendedor,
       'Venda' AS tipo, v.serie AS serie, v.nr_pedido AS documento,
       i.complemento AS item, CAST(NULL AS integer) AS movimento, i.cd_produto AS produto,
       p.ds_produto AS descricao, i.qt_produto AS quantidade,
       CAST(i.qt_produto * i.vl_unitario - i.vl_desconto + i.vl_acrescimo +
           COALESCE(v.vl_acrescimo_total * (((i.qt_produto * i.vl_unitario - i.vl_desconto + i.vl_acrescimo)
               / NULLIF(v.vl_total - v.vl_acrescimo_total, 0)) * 100) / 100, 0) AS decimal(12,6)) AS valor
FROM DBA.pedido_venda v
JOIN DBA.pedido_venda_item i ON i.cd_empresa = v.cd_empresa AND i.serie = v.serie AND i.nr_pedido = v.nr_pedido

JOIN DBA.produto p ON p.cd_produto = i.cd_produto
JOIN DBA.marca ma ON ma.cd_marca = p.cd_marca
JOIN DBA.condicao_pagto cp ON cp.cd_condicao_pagto = v.cd_condicao_pagto
JOIN DBA.cliente c ON c.cd_empresa = v.cd_empresa_cliente AND c.cd_cliente = v.cd_cliente
WHERE v.cd_empresa = 1 AND v.id_situacao = 'CX' AND v.id_assistencia IS NOT NULL
  AND p.id_tipo_produto IS NOT NULL AND c.id_tipo_cliente IS NOT NULL
  AND v.dt_emissao >= '{inicio}' AND v.dt_emissao < '{fim}'
UNION ALL
SELECT CONVERT(varchar(10), d.dt_movto, 120), d.cd_funcionario,
       CASE WHEN d.id_operacao = 'C' THEN 'Devolução' ELSE 'Débito de crédito' END,
       d.serie_documento, d.nr_documento, NULL, d.nr_movto, d.cd_produto, p.ds_produto,
       CASE WHEN d.id_operacao = 'C' THEN -d.qt_produto ELSE d.qt_produto END,
       CASE WHEN d.id_operacao = 'C' THEN -d.vl_movto ELSE d.vl_movto END
FROM DBA.cliente_movto_credito d

JOIN DBA.produto p ON p.cd_produto = d.cd_produto
JOIN DBA.marca ma ON ma.cd_marca = p.cd_marca
JOIN DBA.cliente c ON c.cd_empresa = d.cd_empresa_cliente AND c.cd_cliente = d.cd_cliente
WHERE d.cd_empresa = 1 AND d.id_assistencia IS NOT NULL AND p.id_tipo_produto IS NOT NULL
  AND c.id_tipo_cliente IS NOT NULL AND d.dt_movto >= '{inicio}' AND d.dt_movto < '{fim}'
ORDER BY 1,4,5,8,6,7
