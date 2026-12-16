-- ADR 0069: posters and videos (Growth) are off until the owner switches them on in Settings → Features.
-- A restaurant that already uses them keeps them: a connected page, a post made, or the autopilot on.
update public.org_settings s
   set enabled_features = array_append(s.enabled_features, 'growth')
 where not ('growth' = any (s.enabled_features))
   and (
     exists (select 1 from public.social_accounts a where a.org_id = s.org_id)
     or exists (select 1 from public.social_posts p where p.org_id = s.org_id)
     or exists (select 1 from public.social_settings g where g.org_id = s.org_id and g.autopilot)
   );
