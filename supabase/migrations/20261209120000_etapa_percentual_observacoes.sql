-- Percentual de evolução e observações por etapa (ata de 27/11): o
-- acompanhamento deixa de ser só "concluída ou não" e passa a contar o
-- progresso parcial das etapas em andamento. O prazo da etapa já era
-- opcional no banco (prazo date, sem not null).

alter table sumi_etapa
  add column if not exists percentual smallint not null default 0
    check (percentual between 0 and 100),
  add column if not exists observacoes text not null default '';

-- Etapas já concluídas passam a contar como 100%.
update sumi_etapa set percentual = 100 where situacao = 'completed' and percentual = 0;
