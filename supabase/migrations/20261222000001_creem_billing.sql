-- Paying by card on Creem switches a plan on by itself (ADR 0074). Same rules as Polar (ADR 0071): only the
-- service role may call it, the same news twice writes nothing, every change is audited. The Creem customer id
-- is kept in the audit row, so the Billing page can open that customer's Creem portal.
create function public.creem_set_subscription(p_org uuid, p_plan text, p_status public.subscription_status,
                                               p_period_end date, p_ref text, p_customer text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_plan uuid;
  v_before jsonb;
  v_last public.subscriptions;
  v_end timestamptz;
begin
  if not exists (select 1 from public.organizations o where o.id = p_org) then
    return 'unknown_org';
  end if;
  select id into v_plan from public.plans where code = p_plan and is_active;
  if v_plan is null then
    raise exception 'unknown plan' using errcode = 'invalid_parameter_value';
  end if;
  v_end := p_period_end::timestamp at time zone 'Asia/Dhaka';
  select s.* into v_last from public.subscriptions s where s.org_id = p_org order by s.created_at desc, s.id limit 1;
  if v_last.id is not null and v_last.plan_id = v_plan and v_last.status = p_status
     and v_last.current_period_end is not distinct from v_end then
    return 'same';
  end if;
  v_before := case when v_last.id is null then null else to_jsonb(v_last) end;
  insert into public.subscriptions (org_id, plan_id, status, branches_count, pilot_discount_bps, current_period_end)
  values (p_org, v_plan, p_status, greatest(1, (select count(*) from public.branches b where b.org_id = p_org)::integer),
          0, v_end);
  perform private.write_audit(p_org, null, 'subscription.creem', 'subscription', p_org::text, v_before,
    jsonb_build_object('plan', p_plan, 'status', p_status, 'period_end', p_period_end, 'creem', p_ref,
                       'customer', p_customer),
    'creem');
  return 'set';
end $$;

revoke execute on function public.creem_set_subscription(uuid, text, public.subscription_status, date, text, text)
  from public, anon, authenticated;
grant execute on function public.creem_set_subscription(uuid, text, public.subscription_status, date, text, text)
  to service_role;

comment on function public.creem_set_subscription is 'Creem webhook (service role only) sets an org''s plan/status; idempotent; audited. ADR 0074.';
