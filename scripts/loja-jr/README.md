# Indicadores da JR MAT

## Custos da Loja

A carga do mês atual inclui `costLedger` com o ano anterior e o atual até o corte do GIV. Leia somente a carga mais recente: um movimento pode ter datas de movimento e de referência diferentes. Não una os livros de dois meses. O ledger usa apenas movimentos de despesa da empresa 1 nos centros 01, 03 e 04, com sinal original em centavos. Não inclui favorecido, histórico livre ou dados do centro pessoal. Se a leitura falhar, a ausência do livro significa indisponibilidade, nunca despesa zero.

Na SERVER-TW, extraia o pacote com `exportar.py`, `custos_giv.py`, `atualizar-custos.ps1` e `Atualizar custos Loja.cmd` e rode o CMD como administrador, depois da atualização de conferência. O instalador confere os arquivos, preserva o exportador anterior e não modifica credenciais ou agendamento. Teste local: `python -B -m unittest discover -s scripts/loja-jr -p test_custos_giv.py`.

## Ranking de vendedores

Execute `python exportar_ranking.py --cliente CAMINHO_DO_GIV_CMD --destino PASTA_PRIVADA --vendedores NOMES.json`. O mapa privado associa o código ao nome exibido pelo GIV. Sem nome conhecido, o painel identifica o vendedor pelo código do lançamento. A opção `--ate AAAA-MM-DD` define o último dia do ano atual. A consulta inclui o ano anterior completo. O índice e os detalhes usam as mesmas linhas. A quantidade é armazenada em décimos de milésimo de unidade e o valor em centavos. Devoluções aparecem com sinal negativo.

No servidor, publique a pasta da versão em `JR_LOJA_VENDAS_DIR/ranking` e depois substitua `ranking/indice.json` por renomeação atômica. Preserve as versões ainda consultadas por usuários que abriram o relatório antes da atualização.

## Vendas por categoria

A API lê extrações privadas por mês em `JR_LOJA_VENDAS_DIR`. O padrão é `.jr/loja-vendas` na pasta pessoal da conta do serviço. Manter essa pasta fora do diretório de arquivos públicos e limitar a leitura à conta da API e aos responsáveis pela atualização.

O perfil Loja JR recebe acesso pelo cadastro de usuário. Para liberar um proprietário com perfil CEO, registrar o identificador do cadastro autorizado em uma lista JSON de strings chamada `acessos.json`, no mesmo diretório privado. A API confere o usuário ativo e essa lista também ao abrir cada mês. A ausência do arquivo mantém os proprietários sem acesso.

No computador com o cliente GIV e a VPN conectada, gerar o mês em um diretório privado:

```powershell
python exportar.py 2026-09 --cliente "C:\Users\gusta\Documents\Codex\jr-giv\giv.cmd" --destino "$env:LOCALAPPDATA\JR\GIV\indicadores\vendas"
```

Cada execução relê o mês completo até a data atual. Falha na consulta preserva a extração anterior. Para atualizar o servidor, transferir o JSON pelo canal administrativo da JR a um arquivo temporário no mesmo diretório privado e renomeá-lo para AAAA-MM.json após concluir a transferência. O leitor abre o arquivo a cada requisição. A tela mostra a data da extração. Os JSONs contêm dados comerciais reais e ficam fora de Git e dos arquivos estáticos do site.

## Ranking de vendedores

O ranking usa o usuário de consulta do GIV e o mapa privado de nomes conferidos na loja. Ao atualizar esse mapa, mantenha também os vendedores dos anos anteriores. Para atualizar os dados pela VPN:

```powershell
python scripts/loja-jr/exportar_ranking.py --cliente "$HOME\Documents\Codex\jr-giv\giv.cmd" --destino "$env:LOCALAPPDATA\JR\GIV\indicadores\ranking" --vendedores "$env:LOCALAPPDATA\JR\GIV\vendedores.json"
```

A quantidade está em décimos de milésimo de unidade (10.000 por unidade). O campo `revenueScale` informa a escala monetária: 1.000.000 por real para preservar as seis casas do GIV antes de somar. Publique a pasta da versão no diretório privado `ranking` da API antes de substituir o `indice.json` por renomeação atômica. Mantenha as versões anteriores disponíveis para consultas que já abriram o gráfico.

## Margem das promoções

A extração mensal inclui as vigências disponíveis no cadastro de preços da JR MAT para os produtos ativos. O GIV mantém a vigência atualmente cadastrada por produto e tabela. Uma promoção antiga substituída no cadastro só pode ser recuperada de uma extração ou relatório preservado da época. Conserve a versão anterior ao atualizar um mês fechado.

O painel usa as linhas de venda faturadas dentro de cada vigência, com o faturamento do item e o custo registrado na venda. A margem é a soma do lucro bruto dividida pela soma das vendas. A opção sem cimento filtra pelo grupo de produto do GIV. Movimentos de crédito e estoque ficam fora dessa visão de vendas.

## Vendas por forma de pagamento

A extração traz os lançamentos do Fechamento de Caixa sintético da JR MAT, caixa 2. Cada linha contém a referência no GIV e o valor daquela modalidade em centavos. Abertura e retiradas para o cofre ficam fora do gráfico. O dinheiro inclui troco e devoluções em espécie com sinal negativo. O crédito de devolução usado para pagar uma venda aparece na modalidade Devolução. PIX e cartões usam os valores individuais da administradora. O crediário desconsidera as notas canceladas até o fim do período consultado. Os recebimentos de títulos entram na data em que passaram pelo caixa. O controle semanal de pedidos a cobrar na entrega tem origem separada.
