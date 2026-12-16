/**
 * ADR 0024: Settings → Features. The switches live on org_settings, so they inherit its RLS (every
 * member reads, only the owner writes) and its audit trigger. Presentation only — no access change.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { addMember, admin, asUser, closePool, createOrg } from './harness';

afterAll(closePool);

describe('enabled features (org_settings.enabled_features)', () => {
  it('starts empty, so a new restaurant sees only the core sections', async () => {
    const org = await createOrg();
    const [row] = await admin<{ enabled_features: string[] }>(
      'select enabled_features from public.org_settings where org_id = $1',
      [org.id],
    );
    expect(row!.enabled_features).toEqual([]);
  });

  it('the owner switches features on, and the change is audited', async () => {
    const org = await createOrg();
    await asUser(
      org.owner,
      (s) =>
        s.q(
          `update public.org_settings set enabled_features = '{recipes,reviews}' where org_id = $1`,
          [org.id],
        ),
      { commit: true },
    );
    const [row] = await admin<{ after: { enabled_features: string[] } }>(
      `select after from public.audit_log where org_id = $1 and action = 'org_settings.update'`,
      [org.id],
    );
    expect(row!.after.enabled_features).toEqual(['recipes', 'reviews']);
  });

  it('posters and videos stay on only for restaurants that already use them (ADR 0069)', async () => {
    const fresh = await createOrg();
    const visited = await createOrg();
    const posting = await createOrg();
    const connected = await createOrg();
    // Only opening the page makes a settings row: that is not using it.
    await admin('insert into public.social_settings (org_id) values ($1)', [visited.id]);
    await admin('insert into public.social_settings (org_id, autopilot) values ($1, true)', [
      posting.id,
    ]);
    await admin(
      `insert into public.social_accounts (org_id, platform, external_id, name) values ($1, 'facebook', '123', 'Page')`,
      [connected.id],
    );
    const sql = readFileSync(
      join(process.cwd(), 'supabase/migrations/20261217000001_growth_switch.sql'),
      'utf8',
    );
    await admin(sql);
    await admin(sql);
    const features = async (id: string) =>
      (
        await admin<{ enabled_features: string[] }>(
          'select enabled_features from public.org_settings where org_id = $1',
          [id],
        )
      )[0]!.enabled_features;
    expect(await features(fresh.id)).toEqual([]);
    expect(await features(visited.id)).toEqual([]);
    expect(await features(posting.id)).toEqual(['growth']);
    expect(await features(connected.id)).toEqual(['growth']);
  });

  it('a manager can read the switches but cannot change them', async () => {
    const org = await createOrg();
    const manager = await addMember(org, 'manager', [org.branchIds[0]!]);
    const seen = await asUser(manager, (s) =>
      s.q<{ enabled_features: string[] }>(
        'select enabled_features from public.org_settings where org_id = $1',
        [org.id],
      ),
    );
    expect(seen).toHaveLength(1);
    const changed = await asUser(manager, (s) =>
      s.q(
        `update public.org_settings set enabled_features = '{customers}' where org_id = $1 returning 1`,
        [org.id],
      ),
    );
    expect(changed).toHaveLength(0);
  });
});
