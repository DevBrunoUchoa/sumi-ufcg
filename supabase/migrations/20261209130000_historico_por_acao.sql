-- Histórico por ação (ata de 27/11): cada registro da linha do tempo do item
-- pode apontar para a ação a que se refere. Sem chave estrangeira de
-- propósito: o histórico é regravado a cada salvamento do item e uma
-- ação removida não deve apagar nem bloquear registros antigos (ficam como
-- "geral da iniciativa" na tela).

alter table sumi_historico
  add column if not exists acao_id uuid;

create index if not exists sumi_historico_acao_idx on sumi_historico (acao_id);
