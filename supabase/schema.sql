-- ============================================================
-- schema.sql — estrutura do banco do Painel da Casa no Supabase.
-- Rode uma vez no SQL Editor do Supabase.
--
-- Ideia: cada "casa" tem membros (vocês dois). Todo dado do app
-- (gasto, conta, meta, viagem, compromisso, categoria) é uma linha
-- da tabela "itens", marcada com a casa a que pertence.
-- As regras de segurança (RLS) garantem que só membros da casa
-- leem ou mudam as linhas dela.
-- ============================================================

-- ---------- Tabelas ----------
create table if not exists public.casas (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Nossa casa',
  codigo_convite text not null unique default upper(substr(md5(random()::text), 1, 6)),
  criado_em timestamptz not null default now()
);

create table if not exists public.membros (
  casa_id uuid not null references public.casas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  entrou_em timestamptz not null default now(),
  primary key (casa_id, user_id)
);

create table if not exists public.itens (
  casa_id uuid not null references public.casas (id) on delete cascade,
  id text not null,
  lista text not null check (lista in ('lancamentos', 'categorias', 'contasFixas', 'metas', 'viagens', 'compromissos')),
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (casa_id, id)
);

-- ---------- Segurança: liga o RLS (sem regra = ninguém acessa) ----------
alter table public.casas enable row level security;
alter table public.membros enable row level security;
alter table public.itens enable row level security;

-- Quem não fez login (anon) não recebe permissão nenhuma.
revoke all on public.casas, public.membros, public.itens from anon;
grant select on public.casas, public.membros to authenticated;
grant select, insert, update, delete on public.itens to authenticated;

-- A pessoa logada é membro desta casa?
create or replace function public.eh_membro(casa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.casa_id = casa and m.user_id = (select auth.uid())
  );
$$;

drop policy if exists "membros veem a casa" on public.casas;
create policy "membros veem a casa" on public.casas
  for select to authenticated using (public.eh_membro(id));

drop policy if exists "membros veem os membros" on public.membros;
create policy "membros veem os membros" on public.membros
  for select to authenticated using (public.eh_membro(casa_id));

drop policy if exists "membros mexem nos itens" on public.itens;
create policy "membros mexem nos itens" on public.itens
  for all to authenticated
  using (public.eh_membro(casa_id))
  with check (public.eh_membro(casa_id));

-- ---------- Ações especiais (rodam com permissão controlada) ----------
-- Cria uma casa e coloca quem criou como membro.
create or replace function public.criar_casa(nome_casa text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  nova uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro';
  end if;
  insert into public.casas (nome) values (coalesce(nullif(trim(nome_casa), ''), 'Nossa casa'))
    returning id into nova;
  insert into public.membros (casa_id, user_id) values (nova, auth.uid());
  return nova;
end;
$$;

-- Entra numa casa existente usando o código de convite.
create or replace function public.entrar_na_casa(codigo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  achada uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro';
  end if;
  select id into achada from public.casas where codigo_convite = upper(trim(codigo));
  if achada is null then
    raise exception 'Código de convite não encontrado';
  end if;
  insert into public.membros (casa_id, user_id) values (achada, auth.uid())
    on conflict do nothing;
  return achada;
end;
$$;

revoke execute on function public.criar_casa(text), public.entrar_na_casa(text), public.eh_membro(uuid) from public, anon;
grant execute on function public.criar_casa(text), public.entrar_na_casa(text), public.eh_membro(uuid) to authenticated;

-- ---------- Tempo real: avisa os aparelhos quando um item muda ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'itens'
  ) then
    alter publication supabase_realtime add table public.itens;
  end if;
end;
$$;
