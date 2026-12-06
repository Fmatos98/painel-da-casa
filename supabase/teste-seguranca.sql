-- ============================================================
-- teste-seguranca.sql — confere se as regras de segurança (RLS)
-- funcionam. Rode no SQL Editor do Supabase. Não muda nenhum dado.
--
-- Ele "finge" ser duas pessoas logadas:
--   1) alguém de FORA da casa (um id inventado)
--   2) um MEMBRO da casa (o primeiro que entrou)
-- e conta quantas linhas cada um consegue ver.
-- Esperado: a pessoa de fora vê 0 em tudo; o membro vê tudo da casa.
-- ============================================================

-- 1) Pessoa de fora
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
set role authenticated;
select set_config('teste.fora', format('casas=%s membros=%s itens=%s',
  (select count(*) from public.casas), (select count(*) from public.membros), (select count(*) from public.itens)), false);
reset role;

-- 2) Membro da casa
select set_config('request.jwt.claims',
  json_build_object('sub', (select user_id from public.membros order by entrou_em limit 1), 'role', 'authenticated')::text, false);
set role authenticated;
select set_config('teste.membro', format('casas=%s membros=%s itens=%s',
  (select count(*) from public.casas), (select count(*) from public.membros), (select count(*) from public.itens)), false);
reset role;
select set_config('request.jwt.claims', '', false);

-- 3) Resultado (comparando com o que existe de verdade no banco)
select
  current_setting('teste.fora') as pessoa_de_fora,
  current_setting('teste.membro') as membro_da_casa,
  format('casas=%s membros=%s itens=%s',
    (select count(*) from public.casas), (select count(*) from public.membros), (select count(*) from public.itens)) as tudo_no_banco,
  (select string_agg(coalesce(raw_user_meta_data ->> 'nome', '?')
     || case when email_confirmed_at is null then ' (e-mail não confirmado)' else '' end, ', ')
   from auth.users) as contas;
