-- Faster metrics, same numbers (ADR 0072).
--
-- 1. private.org_cutoff(p_org) and private.org_tz(p_org) answer the same thing for a whole query, but written
--    bare inside a WHERE or SELECT they run once per row (0.12 ms each, over thousands of rows). Wrapped in a
--    scalar subquery Postgres runs them once. Rewritten in place, so nothing else in these functions can change.
-- 2. private.m_stock_moves opened up a dish's recipe again for every day the dish sold; now once per recipe.

do $$
declare
  f record;
  v_old text;
  v_new text;
  v_count integer := 0;
begin
  for f in
    select p.oid, n.nspname || '.' || p.proname as name
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'private' and p.proname in ('m_branch_league', 'm_ticket_times', 'm_item_qty', 'm_sales',
                                                    'm_sales_split', 'm_forecast', 'detect_cash_share',
                                                    'detect_over_short'))
        or (n.nspname = 'public' and p.proname = 'metric_ratings')
  loop
    v_old := pg_catalog.pg_get_functiondef(f.oid);
    v_new := replace(replace(replace(replace(v_old,
               '(select private.org_cutoff(p_org))', 'private.org_cutoff(p_org)'),
               '(select private.org_tz(p_org))', 'private.org_tz(p_org)'),
               'private.org_cutoff(p_org)', '(select private.org_cutoff(p_org))'),
               'private.org_tz(p_org)', '(select private.org_tz(p_org))');
    if v_new = v_old then
      raise exception 'nothing to rewrite in %', f.name;
    end if;
    execute v_new;
    v_count := v_count + 1;
  end loop;
  if v_count <> 9 then
    raise exception 'expected 9 functions, rewrote %', v_count;
  end if;
end $$;

create or replace function private.m_stock_moves(p_org uuid, p_branches uuid[], p_from date, p_to date)
returns table (branch_id uuid, business_date date, ingredient_id uuid, kind text, qty numeric, value_poisha bigint)
language sql
stable
security definer
set search_path to ''
as $$
  with sold_r as materialized (
    select s.branch_id, s.business_date, s.recipe_id, sum(s.portions) as qty
      from private.m_sold_for_stock(p_org, p_branches, p_from, p_to) s
     group by 1, 2, 3
  ), item_waste as materialized (
    select w.branch_id, w.business_date, sum(w.qty_portions) as qty,
           private.active_recipe(p_org, w.menu_item_id, null) as recipe_id
      from public.waste_logs w
     where w.org_id = p_org and w.branch_id = any (p_branches) and w.business_date between p_from and p_to
       and w.ingredient_id is null and w.menu_item_id is not null and w.qty_portions is not null
     group by w.branch_id, w.business_date, w.menu_item_id
  ), exploded as materialized (
    -- What one portion of each recipe uses, worked out once however many days it sold.
    select r.recipe_id, e.ingredient_id, e.qty
      from (select recipe_id from sold_r where recipe_id is not null
            union
            select recipe_id from item_waste where recipe_id is not null) r
      cross join lateral private.recipe_explode(p_org, r.recipe_id) e
  )
  select r.branch_id, r.business_date, e.ingredient_id, 'usage'::text, sum(r.qty * e.qty), null::bigint
    from sold_r r join exploded e on e.recipe_id = r.recipe_id
   group by 1, 2, 3
  union all
  select w.branch_id, w.business_date, w.ingredient_id, 'waste', sum(w.qty_base), null
    from public.waste_logs w
   where w.org_id = p_org and w.branch_id = any (p_branches) and w.business_date between p_from and p_to
     and w.ingredient_id is not null and w.qty_base is not null
   group by 1, 2, 3
  union all
  select r.branch_id, r.business_date, e.ingredient_id, 'waste', sum(r.qty * e.qty), null
    from item_waste r join exploded e on e.recipe_id = r.recipe_id
   group by 1, 2, 3
  union all
  select p.branch_id, p.purchased_on, pl.ingredient_id, 'purchase', sum(pl.qty_base), sum(pl.line_total_poisha)::bigint
    from public.purchases p
    join public.purchase_lines pl on pl.org_id = p.org_id and pl.purchase_id = p.id
   where p.org_id = p_org and p.branch_id = any (p_branches) and p.status = 'confirmed'
     and p.purchased_on between p_from and p_to
   group by 1, 2, 3
  union all
  select t.from_branch_id, t.sent_on, tl.ingredient_id, 'transfer_out', sum(tl.qty_base_sent), null
    from public.transfers t
    join public.transfer_lines tl on tl.org_id = t.org_id and tl.transfer_id = t.id
   where t.org_id = p_org and t.from_branch_id = any (p_branches)
     and t.status in ('sent', 'received', 'disputed') and t.sent_on between p_from and p_to
   group by 1, 2, 3
  union all
  select t.to_branch_id, t.received_on, tl.ingredient_id, 'transfer_in', sum(coalesce(tl.qty_base_received, 0)), null
    from public.transfers t
    join public.transfer_lines tl on tl.org_id = t.org_id and tl.transfer_id = t.id
   where t.org_id = p_org and t.to_branch_id = any (p_branches)
     and t.status in ('received', 'disputed') and t.received_on between p_from and p_to
   group by 1, 2, 3
$$;
