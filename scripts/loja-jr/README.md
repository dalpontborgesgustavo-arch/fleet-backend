# Vendas por categoria da JR MAT

A API lê extrações privadas por mês em `JR_LOJA_VENDAS_DIR`. O padrão é `.jr/loja-vendas` na pasta pessoal da conta do serviço. Manter essa pasta fora do diretório de arquivos públicos e limitar a leitura à conta da API e aos responsáveis pela atualização.

No computador com o cliente GIV e a VPN conectada, gerar o mês em um diretório privado:

```powershell
python exportar.py 2026-09 --cliente "C:\Users\gusta\Documents\Codex\jr-giv\giv.cmd" --destino "$env:LOCALAPPDATA\JR\GIV\indicadores\vendas"
```

Cada execução relê o mês completo até a data atual. Falha na consulta preserva a extração anterior. Para atualizar o servidor, transferir o JSON pelo canal administrativo da JR a um arquivo temporário no mesmo diretório privado e renomeá-lo para AAAA-MM.json após concluir a transferência. O leitor abre o arquivo a cada requisição. A tela mostra a data da extração. Os JSONs contêm dados comerciais reais e ficam fora de Git e dos arquivos estáticos do site.
