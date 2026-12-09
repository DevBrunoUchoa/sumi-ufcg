-- Notificações dentro do sistema (ata de 27/11): a SEPLAN só ficava sabendo
-- do cancelamento de uma etapa ao puxar um relatório. Cada cancelamento
-- gera um registro aqui, criado pelo backend ao salvar o plano; os
-- administradores veem a lista no sino do cabeçalho.
--
-- A leitura é por usuário (sumi_notificacao_lida): a notificação é uma só,
-- cada administrador marca a sua como lida.

create table if not exists sumi_notificacao (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('etapa_cancelada')),
  texto text not null,
  criada_em timestamptz not null default now(),
  autor_id uuid,
  autor_nome text not null default '',
  plano_id uuid,
  no_plano_id uuid references sumi_no_plano (id) on delete cascade,
  acao_id uuid
);

create index if not exists sumi_notificacao_criada_idx on sumi_notificacao (criada_em desc);

create table if not exists sumi_notificacao_lida (
  usuario_id uuid not null references sumi_usuario (id) on delete cascade,
  notificacao_id uuid not null references sumi_notificacao (id) on delete cascade,
  lida_em timestamptz not null default now(),
  primary key (usuario_id, notificacao_id)
);

-- Mesma regra das demais tabelas (20261028120000_rls_sumi.sql): só o backend,
-- com a service role, acessa; RLS ligada sem policies nega o resto.
alter table sumi_notificacao enable row level security;
alter table sumi_notificacao_lida enable row level security;

do $$
declare
  tabela text;
  papel text;
begin
  foreach tabela in array array['sumi_notificacao', 'sumi_notificacao_lida'] loop
    foreach papel in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = papel) then
        execute format('revoke all on table public.%I from %I', tabela, papel);
      end if;
    end loop;
  end loop;
end $$;
