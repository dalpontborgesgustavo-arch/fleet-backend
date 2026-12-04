# Imposto gerencial da Usina de Içara

O faturamento continua pela balança. O custo de imposto usa 7,73% dos itens de asfalto sem frete nas notas conciliadas de venda direta do mês de emissão. Pedidos externos, isoladamente, não comprovam o fornecimento. Sem fechamento, estima-se sobre os valores das pesagens ativas e finalizadas de saída de asfalto com origem VEN no conjunto INTERNAL_REVENUE. A carga exige FIN no veículo e na pesagem; não contar cancelamentos. Sem cobertura de balança, não presumir zero.

## Fechamento por notas

Usar somente o levantamento fiscal completo validado pelo Faturamento. Não fechar com notas parciais, chaves de pedido ou valores estimados. O arquivo JSON contém companyId, unitId, month (AAAA-MM), asOf (instante de fechamento), reference (referência da conferência), kind INVOICES_CLOSED, complete true, controlCount, controlTotal (valor independente, sem frete e sem notas canceladas) e lines (uma por chave de NF-e e item). Cada linha informa invoiceKey, line, issueDate, classification, netExFreight e, para DIRECT_ASPHALT, linkEvidence. Outras classificações: JR_WORK, OWN, OTHER e CANCELLED. Concilie devoluções e consulte o Faturamento antes de fechar um mês com estornos não representados.

Validar primeiro com `node scripts/usina/import-direct-sale-close.cjs arquivo.json` e conferir base e contagem. Somente após aprovação, executar o mesmo comando no ambiente da API com `--apply`. Nenhum arquivo fiscal deve ser incluído no Git. A revisão é imutável; uma nova revisão REOPENED com referência, competência e asOf posterior reabre o mês e volta à balança sem apagar histórico. Uma base confirmada zero requer fechamento explícito. A consulta pública do relatório não divulga chaves de NF-e.
