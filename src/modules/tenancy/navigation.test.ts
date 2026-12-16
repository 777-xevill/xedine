import { describe, expect, it } from 'vitest';
import {
  buildNavigation,
  FEATURE_KEYS,
  FEATURE_LINKS,
  groupNavigation,
  groupSettings,
  parseFeatures,
} from './navigation';

const keys = (links: { key: string }[]) => links.map((l) => l.key);

describe('navigation (ADR 0024)', () => {
  it('groups the sidebar into plain sections and never drops a link', () => {
    const nav = buildNavigation({ slug: 'd', roles: ['owner'], enabled: [...FEATURE_KEYS] });
    const all = [...nav.core, ...nav.more];
    const groups = groupNavigation(all);
    expect(groups.map((g) => g.section)).toEqual([
      'top',
      'daily',
      'money',
      'customers',
      'restaurant',
    ]);
    expect(keys(groups.flatMap((g) => g.links)).sort()).toEqual(keys(all).sort());
    expect(keys(groups[1]!.links)).toEqual([
      'stock',
      'recipes',
      'foodSafety',
      'dailyChecks',
      'purchases',
      'plan',
    ]);
  });

  it('an owner with nothing switched on sees only the core sections', () => {
    const nav = buildNavigation({ slug: 'demo', roles: ['owner'], enabled: [] });
    // Dish ingredients is core (ADR 0037): stock goes down by what is written there. Food safety, daily
    // checks and complaints too (ADR 0043): a stopped ingredient takes dishes off the till either way.
    expect(keys(nav.core)).toEqual([
      'home',
      'stock',
      'recipes',
      'foodSafety',
      'dailyChecks',
      'sales',
      'leaks',
      'menu',
      'nutrition',
      'tableQr',
      'complaints',
    ]);
    // Posters and videos are off until the owner switches them on (ADR 0069).
    expect(keys(nav.settings)).not.toContain('social');
    expect(nav.more).toEqual([]);
    expect(keys(nav.apps)).toEqual(['pos', 'kds']);
    expect(nav.canChat).toBe(true);
    expect(nav.core[0]).toEqual({ key: 'home', href: '/demo', exact: true });
  });

  it('switching a feature on adds its links, still filtered by role', () => {
    const owner = buildNavigation({
      slug: 'd',
      roles: ['owner'],
      enabled: ['recipes', 'customers'],
    });
    expect(keys(owner.more)).toEqual(['menuProfit', 'customers', 'campaigns']);
    // Menu profit shows money: a manager never gets the link, even with the feature on — but always
    // has Dish ingredients, because the manager writes it for the chef.
    const manager = buildNavigation({ slug: 'd', roles: ['manager'], enabled: ['recipes'] });
    expect(keys(manager.more)).toEqual([]);
    expect(keys(manager.core)).toContain('recipes');
  });

  it('posters and videos, and their settings, come with one switch (ADR 0069)', () => {
    const owner = buildNavigation({ slug: 'd', roles: ['owner'], enabled: ['growth'] });
    expect(keys(owner.more)).toEqual(['growth']);
    expect(keys(owner.settings)).toContain('social');
    const manager = buildNavigation({ slug: 'd', roles: ['manager'], enabled: ['growth'] });
    expect(keys(manager.more)).toEqual(['growth']);
    expect(keys(manager.settings)).not.toContain('social');
  });

  it('a module that is a role’s whole job stays in that role’s core list', () => {
    const purchaser = buildNavigation({ slug: 'd', roles: ['purchaser'], enabled: [] });
    expect(keys(purchaser.core)).toEqual(['home', 'stock', 'purchases', 'plan']);
    expect(purchaser.canChat).toBe(false);
    expect(purchaser.apps).toEqual([]);
    const kitchen = buildNavigation({ slug: 'd', roles: ['kitchen'], enabled: ['planning'] });
    expect(keys(kitchen.core)).toEqual([
      'home',
      'stock',
      'recipes',
      'foodSafety',
      'dailyChecks',
      'plan',
    ]);
    expect(kitchen.more).toEqual([]);
  });

  it('money sections never appear for roles that cannot see money', () => {
    for (const role of ['manager', 'cashier', 'kitchen', 'purchaser'] as const) {
      const nav = buildNavigation({ slug: 'd', roles: [role], enabled: [...FEATURE_KEYS] });
      const all = keys([...nav.core, ...nav.more, ...nav.settings]);
      for (const money of ['leaks', 'menuProfit', 'benchmarks', 'billing', 'usage', 'costs'])
        expect(all, `${role} → ${money}`).not.toContain(money);
    }
  });

  it('owner-only settings stay owner-only', () => {
    const manager = buildNavigation({ slug: 'd', roles: ['manager'], enabled: [] });
    expect(keys(manager.settings)).toEqual(['staff', 'branchSetup', 'discountCodes']);
    const cashier = buildNavigation({ slug: 'd', roles: ['cashier'], enabled: [] });
    expect(cashier.settings).toEqual([]);
  });

  it('every feature switch turns on at least one link, and unknown values are dropped', () => {
    for (const f of FEATURE_KEYS) expect(FEATURE_LINKS[f].length, f).toBeGreaterThan(0);
    expect(parseFeatures(['branches', 'nope', 42])).toEqual(['branches']);
    expect(parseFeatures(null)).toEqual([]);
  });
});

describe('settings panel groups', () => {
  it('puts every owner settings link in exactly one group, in a fixed order', () => {
    const links = buildNavigation({ slug: 'x', roles: ['owner'], enabled: [] }).settings;
    const groups = groupSettings(links);
    expect(groups.map((g) => g.group)).toEqual(['restaurant', 'people', 'money', 'growth']);
    expect(groups.flatMap((g) => keys(g.links)).sort()).toEqual(keys(links).sort());
  });

  it('a manager sees only the groups that hold their links', () => {
    const links = buildNavigation({ slug: 'x', roles: ['manager'], enabled: [] }).settings;
    const groups = groupSettings(links);
    expect(groups.flatMap((g) => keys(g.links)).sort()).toEqual(
      ['branchSetup', 'discountCodes', 'staff'].sort(),
    );
    expect(groups.map((g) => g.group)).toEqual(['restaurant', 'people', 'money']);
  });
});
