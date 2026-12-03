-- Respostas parciais do formulário /aplicacao (análise de abandono).
-- Tabela separada de aplicacoes_identidade de propósito: o bot lê aplicacoes_identidade
-- e chamaria quem não terminou. Uma linha por sessão, atualizada a cada etapa.
-- O anon não lê nem grava direto na tabela; só chama a função abaixo.

create table public.aplicacoes_parciais (
  sessao uuid primary key,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  etapa text,
  etapa_num int,
  progresso_max int not null default 0,
  finalizou boolean not null default false,
  nome text,
  whatsapp text,
  respostas jsonb not null default '{}'::jsonb,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  user_agent text
);
comment on table public.aplicacoes_parciais is 'Respostas parciais do formulario /aplicacao, uma linha por sessao. O bot NAO le esta tabela.';
alter table public.aplicacoes_parciais enable row level security;
create index aplicacoes_parciais_atualizado_idx on public.aplicacoes_parciais (atualizado_em desc);

create or replace function public.salvar_aplicacao_parcial(
  p_sessao uuid, p_etapa text, p_etapa_num int, p_progresso int, p_finalizou boolean,
  p_respostas jsonb, p_utm jsonb default '{}'::jsonb, p_user_agent text default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_sessao is null or char_length(coalesce(p_etapa, '')) > 40
     or p_progresso < 0 or p_progresso > 100
     or jsonb_typeof(p_respostas) <> 'object' or pg_column_size(p_respostas) > 16000
     or pg_column_size(coalesce(p_utm, '{}'::jsonb)) > 2000 then
    raise exception 'payload invalido';
  end if;
  insert into aplicacoes_parciais as a (sessao, etapa, etapa_num, progresso_max, finalizou, nome, whatsapp,
    respostas, utm_source, utm_medium, utm_campaign, utm_content, user_agent)
  values (p_sessao, p_etapa, p_etapa_num, p_progresso, coalesce(p_finalizou, false),
    left(p_respostas->>'nome', 120), left(p_respostas->>'whatsapp', 40), p_respostas,
    left(p_utm->>'utm_source', 200), left(p_utm->>'utm_medium', 200),
    left(p_utm->>'utm_campaign', 200), left(p_utm->>'utm_content', 200), left(p_user_agent, 500))
  on conflict (sessao) do update set
    atualizado_em = now(),
    etapa = excluded.etapa,
    etapa_num = excluded.etapa_num,
    progresso_max = greatest(a.progresso_max, excluded.progresso_max),
    finalizou = a.finalizou or excluded.finalizou,
    nome = coalesce(nullif(excluded.nome, ''), a.nome),
    whatsapp = coalesce(nullif(excluded.whatsapp, ''), a.whatsapp),
    respostas = excluded.respostas;
end $$;

revoke all on function public.salvar_aplicacao_parcial(uuid, text, int, int, boolean, jsonb, jsonb, text) from public;
grant execute on function public.salvar_aplicacao_parcial(uuid, text, int, int, boolean, jsonb, jsonb, text) to anon, authenticated;

-- Funil (exemplo): até onde as pessoas chegaram
-- select etapa_num, etapa, count(*) from aplicacoes_parciais where not finalizou group by 1, 2 order by 1;
