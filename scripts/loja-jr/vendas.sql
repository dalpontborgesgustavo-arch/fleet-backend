SELECT m.dia, m.tipo, m.serie, m.nr_pedido AS documento, m.item, m.movimento,
       m.cd_cliente, m.cd_empresa_cliente, m.cd_produto AS produto, p.ds_produto AS descricao,
       p.cd_categoria_moda AS categoria, c.ds_categoria_moda AS nome_categoria,
       m.quantidade, m.valor, m.custo
FROM (
    SELECT pv.cd_empresa, pv.nr_pedido, pv.serie, i.cd_produto,
           CONVERT(varchar(10), pv.dt_emissao, 120) AS dia, 'Venda' AS tipo,
           i.complemento AS item, CAST(NULL AS integer) AS movimento,
           pv.cd_cliente, pv.cd_empresa_cliente, i.qt_produto AS quantidade,
           ROUND((i.qt_produto * i.vl_unitario - i.vl_desconto + i.vl_acrescimo)
               + pv.vl_acrescimo_total *
                 ((i.qt_produto * i.vl_unitario - i.vl_desconto + i.vl_acrescimo)
                 / NULLIF(pv.vl_total - pv.vl_acrescimo_total, 0)), 2) AS valor,
           ROUND(i.qt_produto * i.vl_custo, 2) AS custo
    FROM DBA.pedido_venda pv
    JOIN DBA.pedido_venda_item i ON i.cd_empresa = pv.cd_empresa
        AND i.serie = pv.serie AND i.nr_pedido = pv.nr_pedido
    WHERE pv.cd_empresa = 1 AND pv.id_situacao = 'CX'
        AND pv.nr_pedido_internet IS NULL
        AND pv.dt_emissao >= '{inicio}' AND pv.dt_emissao < '{fim_exclusivo}'
    UNION ALL
    SELECT d.cd_empresa, d.nr_documento, d.serie_documento, d.cd_produto,
           CONVERT(varchar(10), d.dt_movto, 120),
           CASE WHEN d.id_operacao = 'C' THEN 'Devolução' ELSE 'Débito de crédito' END,
           NULL, d.nr_movto, d.cd_cliente, d.cd_empresa_cliente,
           CASE WHEN d.id_operacao = 'C' THEN -d.qt_produto ELSE d.qt_produto END,
           CASE WHEN d.id_operacao = 'C' THEN -d.vl_movto ELSE d.vl_movto END,
           ROUND(CASE WHEN d.id_operacao = 'C' THEN -d.qt_produto ELSE d.qt_produto END * d.vl_custo, 2)
    FROM DBA.cliente_movto_credito d
    WHERE d.cd_empresa = 1 AND d.cd_produto IS NOT NULL
        AND d.dt_movto >= '{inicio}' AND d.dt_movto < '{fim_exclusivo}'
) m
JOIN DBA.cliente cli ON cli.cd_empresa = m.cd_empresa_cliente AND cli.cd_cliente = m.cd_cliente
JOIN DBA.produto p ON p.cd_produto = m.cd_produto
JOIN DBA.fornecedor f ON f.cd_fornecedor = p.cd_fornecedor
LEFT JOIN DBA.categoria_moda c ON c.cd_categoria_moda = p.cd_categoria_moda
ORDER BY m.dia, m.serie, m.nr_pedido, m.cd_produto, m.item, m.movimento
