# Indicadores da JR MAT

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
