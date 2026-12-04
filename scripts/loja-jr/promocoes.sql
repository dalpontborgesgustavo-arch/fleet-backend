SELECT p.cd_produto AS produto,p.ds_produto AS descricao,m.ds_marca AS marca,
       CASE WHEN UPPER(TRIM(g.ds_grupo)) IN ('CIMENTO','CIMENTOS') THEN 1 ELSE 0 END AS cimento,
       CONVERT(varchar(10),t.dt_promocao_inicio,120) AS inicio,
       CONVERT(varchar(10),t.dt_promocao_fim,120) AS fim,
       t.vl_promocao AS vista,t.vl_promocao_aprazo AS prazo
FROM DBA.empresa e
JOIN DBA.tabela_preco_item t ON t.cd_tabela_preco=e.cd_tabela_preco
JOIN DBA.produto p ON p.cd_produto=t.cd_produto
LEFT JOIN DBA.marca m ON m.cd_marca=p.cd_marca
LEFT JOIN DBA.grupo_moda g ON g.cd_grupo=p.cd_grupo_moda
WHERE e.cd_empresa=1 AND p.id_situacao='L'
  AND t.dt_promocao_inicio < '{fim_exclusivo}' AND t.dt_promocao_fim >= '{inicio}'
  AND (t.vl_promocao > 0 OR t.vl_promocao_aprazo > 0)
ORDER BY p.cd_produto,t.dt_promocao_inicio,t.dt_promocao_fim
