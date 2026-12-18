-- GF Auto Sales Championship: aggregate-only RPC for the dashboard.
-- Customer rows remain protected by the existing CRM RLS policies.

create or replace function private.gf_sales_championship_stats(p_period text default 'month')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role;
  v_now_local timestamp without time zone;
  v_start_local timestamp without time zone;
  v_end_local timestamp without time zone;
  v_start_at timestamp with time zone;
  v_end_at timestamp with time zone;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid and p.active = true;

  if v_role is null or v_role not in (
    'owner'::public.app_role,
    'manager'::public.app_role,
    'sales'::public.app_role,
    'finance'::public.app_role,
    'delivery'::public.app_role
  ) then
    raise exception 'Active employee access required' using errcode = '42501';
  end if;

  if p_period is null or p_period not in ('today', 'week', 'month') then
    raise exception 'Unsupported championship period' using errcode = '22023';
  end if;

  v_now_local := now() at time zone 'Africa/Abidjan';
  v_start_local := case p_period
    when 'today' then date_trunc('day', v_now_local)
    when 'week' then date_trunc('week', v_now_local)
    else date_trunc('month', v_now_local)
  end;
  v_end_local := case p_period
    when 'today' then v_start_local + interval '1 day'
    when 'week' then v_start_local + interval '1 week'
    else v_start_local + interval '1 month'
  end;
  v_start_at := v_start_local at time zone 'Africa/Abidjan';
  v_end_at := v_end_local at time zone 'Africa/Abidjan';

  return (
    with eligible_teams as (
      select t.id, t.name
      from public.sales_teams t
      where t.active = true
        and t.name in ('A组', 'B组', 'C组')
    ),
    eligible_sellers as (
      select distinct
        t.id as team_id,
        t.name as team_name,
        p.id as salesperson_id,
        p.full_name
      from eligible_teams t
      join public.sales_team_members tm on tm.team_id = t.id
      join public.profiles p on p.id = tm.profile_id
      where p.active = true
        and p.role = 'sales'::public.app_role
    ),
    seller_totals as (
      select
        s.team_id,
        s.team_name,
        s.salesperson_id,
        s.full_name,
        count(distinct c.id)::integer as sales
      from eligible_sellers s
      left join public.customers c
        on c.assigned_to = s.salesperson_id
       and c.stage in ('deposit', 'won', 'delivered')
       and c.dead_at is null
       and coalesce(c.deposit_at, c.signed_at, c.created_at) >= v_start_at
       and coalesce(c.deposit_at, c.signed_at, c.created_at) < v_end_at
       and (
         not exists (
           select 1 from public.orders o
           where o.customer_id = c.id and o.status = 'cancelled'
         )
         or exists (
           select 1 from public.orders o
           where o.customer_id = c.id and o.status in ('reserved', 'confirmed', 'delivered')
         )
       )
      group by s.team_id, s.team_name, s.salesperson_id, s.full_name
    ),
    team_totals as (
      select
        t.id,
        t.name,
        count(distinct c.id)::integer as sales
      from eligible_teams t
      left join eligible_sellers s on s.team_id = t.id
      left join public.customers c
        on c.assigned_to = s.salesperson_id
       and c.stage in ('deposit', 'won', 'delivered')
       and c.dead_at is null
       and coalesce(c.deposit_at, c.signed_at, c.created_at) >= v_start_at
       and coalesce(c.deposit_at, c.signed_at, c.created_at) < v_end_at
       and (
         not exists (
           select 1 from public.orders o
           where o.customer_id = c.id and o.status = 'cancelled'
         )
         or exists (
           select 1 from public.orders o
           where o.customer_id = c.id and o.status in ('reserved', 'confirmed', 'delivered')
         )
       )
      group by t.id, t.name
    )
    select jsonb_build_object(
      'period', p_period,
      'period_start', v_start_local::date,
      'period_end', (v_end_local - interval '1 second')::date,
      'teams', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', tt.id, 'name', tt.name, 'sales', tt.sales)
          order by tt.sales desc, tt.name
        )
        from team_totals tt
      ), '[]'::jsonb),
      'salespeople', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', st.salesperson_id,
            'name', st.full_name,
            'team', st.team_name,
            'sales', st.sales
          )
          order by st.sales desc, st.full_name
        )
        from seller_totals st
      ), '[]'::jsonb)
    )
  );
end;
$function$;

revoke all on function private.gf_sales_championship_stats(text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.gf_sales_championship_stats(text) to authenticated;

create or replace function public.get_sales_championship(p_period text default 'month')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select private.gf_sales_championship_stats(p_period);
$function$;

revoke all on function public.get_sales_championship(text) from public, anon;
grant execute on function public.get_sales_championship(text) to authenticated;

comment on function public.get_sales_championship(text) is
  'Returns only A/B/C team and salesperson sales aggregates for the requested period; never returns customer records.';
