# Documentos SGI — implantação

Código e revisão identificam uma publicação. O cadastro não presume aprovação: a decisão é registrada por usuário individual com permissão. O leitor recebe apenas imagens paginadas da última revisão aprovada, sem URL pública do PDF. Não há promessa de impedir fotografias da tela.

Antes de ativar a API, fazer backup no alvo confirmado e ensaiar a migração aditiva separadamente. Não executar a cadeia histórica de migrações em bloco. A coluna nova inicia falsa para todas as contas. A implantação não importa arquivos do Nextcloud, não concede acesso nem fabrica aprovações.

Para ensaio local: em PostgreSQL descartável `sgi_rehearsal`, criar tabela de fixture `"User" ("id" text primary key, "name" text not null)`, aplicar `20261203150000_sgi_documentos/migration.sql`, gerar Prisma e compilar. Executar `node scripts/sgi/rehearse.cjs` com a URL do banco local descartável. O ensaio recusa banco remoto, nome inesperado ou catálogo já preenchido.

Depois do gate Linux: testar acesso anônimo negado, catálogo vazio como leitor e upload negado a leitor. Para homologação funcional com PDF real, liberar somente a conta indicada por administrador. Em caso de falha voltar para o runtime anterior; preservar o cadastro e o histórico das revisões, sem DROP de tabelas e sem apagar arquivos.
