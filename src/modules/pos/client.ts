'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/db/supabase-browser';
import type { VatConfig } from '@/lib/money';
import type { BlockedItem } from './food-safety';
import type { OutboxOp, Transport } from './outbox';

/** Typed wrappers over the Phase 1 RPCs and reads the POS/KDS surfaces need (ADR 0013). */

export interface Branch {
  id: string;
  name: string;
}
export interface StaffMember {
  id: string;
  display_name: string;
  role: string;
}
export interface Channel {
  id: string;
  name: string;
  kind: string;
}
export interface DiningTable {
  id: string;
  name: string;
}
export interface Station {
  id: string;
  name: string;
}
export interface ReasonCode {
  id: string;
  code: string;
  label: string;
  label_bn: string | null;
  requires_manager_approval: boolean;
}
export interface MenuModifier {
  id: string;
  name: string;
  name_bn: string | null;
  price_poisha: number;
}
export interface ModifierGroup {
  id: string;
  name: string;
  name_bn: string | null;
  min_select: number;
  max_select: number;
  modifiers: MenuModifier[];
}
export interface ItemVariant {
  id: string;
  name: string;
  name_bn: string | null;
  price_delta_poisha: number;
  /** A branch price set for this exact variant; otherwise the base price plus the delta. */
  branch_price_poisha: number | null;
  is_available: boolean;
}
export interface MenuItem {
  id: string;
  category_id: string | null;
  name: string;
  name_bn: string | null;
  base_price_poisha: number;
  branch_price_poisha: number | null;
  is_available: boolean;
  is_combo: boolean;
  /** Path in the public menu-photos bucket (ADR 0031); null = no photo. */
  photo_path: string | null;
  variants: ItemVariant[];
  modifier_groups: ModifierGroup[];
}
export interface MenuCategory {
  id: string;
  name: string;
  name_bn: string | null;
  items: MenuItem[];
}

export interface OrderRow {
  id: string;
  order_status: string;
  payment_status: string;
  order_number: number | null;
  invoice_no: string | null;
  provisional_receipt_no: string | null;
  net_poisha: number;
  vat_poisha: number;
  service_charge_poisha: number;
  discount_poisha: number;
  /** The discount without its VAT: net_poisha + this is the bill before the discount. Missing on rows saved before 2026-12-18. */
  discount_net_poisha?: number;
  total_poisha: number;
  channel_id: string;
  table_id: string | null;
  customer_id: string | null;
  placed_at: string;
}

export interface OrderLine {
  id: string;
  menu_item_id: string | null;
  name_snapshot: string;
  quantity: number;
  unit_price_poisha: number;
  total_poisha: number;
  status: 'active' | 'voided';
  kot_sent_at: string | null;
  station_id: string | null;
  notes: string | null;
}

export interface ShiftRow {
  id: string;
  status: 'open' | 'closed';
  opening_float_poisha: number;
  expected_cash_poisha: number | null;
  counted_cash_poisha: number | null;
  over_short_poisha: number | null;
  opened_at: string;
}

const n = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0));

export async function fetchBranches(sb: SupabaseClient, orgId: string): Promise<Branch[]> {
  const { data, error } = await sb
    .from('branches')
    .select('id, name')
    .eq('org_id', orgId)
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function registerAndClaimDevice(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  name: string,
): Promise<string> {
  const { data: reg, error: e1 } = await sb.rpc('register_device', {
    p_org: orgId,
    p_branch: branchId,
    p_name: name,
  });
  if (e1) throw e1;
  const { device_id, pairing_code } = reg as { device_id: string; pairing_code: string };
  const { data: ok, error: e2 } = await sb.rpc('claim_device', {
    p_device: device_id,
    p_code: pairing_code,
  });
  if (e2) throw e2;
  if (!ok) throw new Error('device pairing failed');
  return device_id;
}

export async function fetchActiveStaff(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
): Promise<StaffMember[]> {
  const { data, error } = await sb
    .from('staff')
    .select('id, display_name, role')
    .eq('org_id', orgId)
    .eq('branch_id', branchId)
    .eq('is_active', true)
    .order('display_name');
  if (error) throw error;
  return data ?? [];
}

export type StaffSessionResult =
  | { ok: true; session_id: string }
  | { ok: false; reason: string; attempts_left?: number; locked_until?: string };

export async function startStaffSession(
  sb: SupabaseClient,
  deviceId: string,
  staffId: string,
  pin: string,
): Promise<StaffSessionResult> {
  const { data, error } = await sb.rpc('start_staff_session', {
    p_device: deviceId,
    p_staff: staffId,
    p_pin: pin,
  });
  if (error) throw error;
  return data as StaffSessionResult;
}

export async function endStaffSession(sb: SupabaseClient, sessionId: string): Promise<void> {
  const { error } = await sb.rpc('end_staff_session', { p_session: sessionId });
  if (error) throw error;
}

export async function fetchChannels(sb: SupabaseClient, orgId: string): Promise<Channel[]> {
  const { data, error } = await sb
    .from('channels')
    .select('id, name, kind')
    .eq('org_id', orgId)
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function fetchTables(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
): Promise<DiningTable[]> {
  const { data, error } = await sb
    .from('dining_tables')
    .select('id, name')
    .eq('org_id', orgId)
    .eq('branch_id', branchId)
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function fetchStations(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
): Promise<Station[]> {
  const { data, error } = await sb
    .from('stations')
    .select('id, name')
    .eq('org_id', orgId)
    .eq('branch_id', branchId)
    .eq('is_active', true)
    .order('sort_order');
  if (error) throw error;
  return data ?? [];
}

export async function fetchReasonCodes(
  sb: SupabaseClient,
  orgId: string,
  kind: 'void' | 'discount' | 'refund',
): Promise<ReasonCode[]> {
  const { data, error } = await sb
    .from('reason_codes')
    .select('id, code, label, label_bn, requires_manager_approval')
    .eq('org_id', orgId)
    .eq('kind', kind)
    .eq('is_active', true)
    .order('label');
  if (error) throw error;
  return data ?? [];
}

/** The branch menu, shaped for the POS grid: categories -> items -> modifier groups -> modifiers. */
export async function fetchMenu(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
): Promise<MenuCategory[]> {
  const [
    { data: categories, error: ce },
    { data: items, error: ie },
    { data: prices, error: pe },
    { data: variants, error: ve },
  ] = await Promise.all([
    sb
      .from('menu_categories')
      .select('id, name, name_bn, sort_order')
      .eq('org_id', orgId)
      .eq('is_active', true)
      .order('sort_order'),
    sb
      .from('menu_items')
      .select('id, category_id, name, name_bn, base_price_poisha, is_combo, is_active, photo_path')
      .eq('org_id', orgId)
      .eq('is_active', true),
    sb
      .from('branch_item_prices')
      // Only priced overrides (has_price_override) affect what the item costs; an availability-only
      // row (86) with no price should never shadow the base price.
      .select('menu_item_id, variant_id, price_poisha, is_available, has_price_override')
      .eq('org_id', orgId)
      .eq('branch_id', branchId),
    sb
      .from('item_variants')
      .select('id, menu_item_id, name, name_bn, price_delta_poisha')
      .eq('org_id', orgId)
      .eq('is_active', true)
      .order('sort_order'),
  ]);
  if (ce) throw ce;
  if (ie) throw ie;
  if (pe) throw pe;
  if (ve) throw ve;

  const itemIds = (items ?? []).map((i) => i.id as string);
  const { data: groupLinks, error: gle } =
    itemIds.length > 0
      ? await sb
          .from('menu_item_modifier_groups')
          .select('menu_item_id, modifier_group_id')
          .in('menu_item_id', itemIds)
      : { data: [] as { menu_item_id: string; modifier_group_id: string }[], error: null };
  if (gle) throw gle;
  const groupIds = [...new Set((groupLinks ?? []).map((g) => g.modifier_group_id as string))];
  const [{ data: groups, error: ge }, { data: mods, error: me }] = await Promise.all([
    groupIds.length > 0
      ? sb
          .from('modifier_groups')
          .select('id, name, name_bn, min_select, max_select')
          .in('id', groupIds)
          .eq('is_active', true)
      : Promise.resolve({
          data: [] as {
            id: string;
            name: string;
            name_bn: string | null;
            min_select: number;
            max_select: number;
          }[],
          error: null,
        }),
    groupIds.length > 0
      ? sb
          .from('modifiers')
          .select('id, group_id, name, name_bn, price_poisha')
          .in('group_id', groupIds)
          .eq('is_active', true)
          .order('sort_order')
      : Promise.resolve({
          data: [] as {
            id: string;
            group_id: string;
            name: string;
            name_bn: string | null;
            price_poisha: number;
          }[],
          error: null,
        }),
  ]);
  if (ge) throw ge;
  if (me) throw me;

  const priceByItem = new Map<string, { price: number | null; available: boolean }>();
  const priceByVariant = new Map<string, { price: number | null; available: boolean }>();
  for (const p of prices ?? []) {
    if (p.variant_id) {
      priceByVariant.set(p.variant_id as string, {
        price: p.has_price_override ? n(p.price_poisha) : null,
        available: p.is_available as boolean,
      });
      continue;
    }
    priceByItem.set(p.menu_item_id as string, {
      price: p.has_price_override ? n(p.price_poisha) : null,
      available: p.is_available as boolean,
    });
  }
  const variantsByItem = new Map<string, ItemVariant[]>();
  for (const v of variants ?? []) {
    const arr = variantsByItem.get(v.menu_item_id as string) ?? [];
    const override = priceByVariant.get(v.id as string);
    arr.push({
      id: v.id as string,
      name: v.name as string,
      name_bn: v.name_bn as string | null,
      price_delta_poisha: n(v.price_delta_poisha),
      branch_price_poisha: override?.price ?? null,
      is_available: override ? override.available : true,
    });
    variantsByItem.set(v.menu_item_id as string, arr);
  }
  const modsByGroup = new Map<string, MenuModifier[]>();
  for (const m of mods ?? []) {
    const arr = modsByGroup.get(m.group_id as string) ?? [];
    arr.push({
      id: m.id as string,
      name: m.name as string,
      name_bn: m.name_bn as string | null,
      price_poisha: n(m.price_poisha),
    });
    modsByGroup.set(m.group_id as string, arr);
  }
  const groupsByItem = new Map<string, ModifierGroup[]>();
  for (const link of groupLinks ?? []) {
    const g = (groups ?? []).find((x) => x.id === link.modifier_group_id);
    if (!g) continue;
    const arr = groupsByItem.get(link.menu_item_id as string) ?? [];
    arr.push({
      id: g.id,
      name: g.name,
      name_bn: g.name_bn,
      min_select: g.min_select,
      max_select: g.max_select,
      modifiers: modsByGroup.get(g.id) ?? [],
    });
    groupsByItem.set(link.menu_item_id as string, arr);
  }

  const itemsByCategory = new Map<string | null, MenuItem[]>();
  for (const it of items ?? []) {
    const branchPrice = priceByItem.get(it.id as string);
    const entry: MenuItem = {
      id: it.id as string,
      category_id: it.category_id as string | null,
      name: it.name as string,
      name_bn: it.name_bn as string | null,
      base_price_poisha: n(it.base_price_poisha),
      branch_price_poisha: branchPrice?.price ?? null,
      is_available: branchPrice ? branchPrice.available : true,
      is_combo: it.is_combo as boolean,
      photo_path: it.photo_path as string | null,
      variants: variantsByItem.get(it.id as string) ?? [],
      modifier_groups: groupsByItem.get(it.id as string) ?? [],
    };
    const key = it.category_id as string | null;
    const arr = itemsByCategory.get(key) ?? [];
    arr.push(entry);
    itemsByCategory.set(key, arr);
  }

  return (categories ?? []).map((c) => ({
    id: c.id as string,
    name: c.name as string,
    name_bn: c.name_bn as string | null,
    items: itemsByCategory.get(c.id as string) ?? [],
  }));
}

/** Dishes that cannot be sold right now for food safety (ADR 0043). */
export async function fetchBlockedItems(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  atIso: string,
): Promise<BlockedItem[]> {
  const { data, error } = await sb.rpc('food_safety_blocked_items', {
    p_org: orgId,
    p_branch: branchId,
    p_now: atIso,
  });
  if (error) throw error;
  return (data ?? []) as BlockedItem[];
}

export interface CartLine {
  menu_item_id: string;
  quantity: number;
  variant_id?: string;
  modifier_ids?: string[];
  note?: string;
  /** The price this device believes it is charging; the server logs a mismatch and charges its own price. */
  client_unit_price_poisha?: number;
}

export async function submitOrder(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    idempotencyKey: string;
    deviceId: string;
    staffId: string;
    channelId: string;
    tableId: string | null;
    lines: CartLine[];
    /** When the order was rung up; differs from the server's clock for orders synced after an outage. */
    placedAt?: string | null;
    /** Set only when this order was created offline, before the server assigned a real invoice number. */
    provisionalReceiptNo?: string | null;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('submit_order', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order_id: args.orderId,
      p_idempotency_key: args.idempotencyKey,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_channel: args.channelId,
      p_table: args.tableId,
      p_guests: null,
      p_placed_at: args.placedAt ?? null,
      p_lines: args.lines,
      p_provisional_receipt_no: args.provisionalReceiptNo ?? null,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

/** A second (or later) round on an order already placed. Idempotent per batch key. */
export async function addOrderItems(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    batchKey: string;
    deviceId: string;
    staffId: string;
    lines: CartLine[];
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('add_order_items', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_batch_key: args.batchKey,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_lines: args.lines,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

export async function sendToKitchen(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  orderId: string,
  deviceId: string,
  staffId: string,
) {
  const { error } = await sb.rpc('send_to_kitchen', {
    p_org: orgId,
    p_branch: branchId,
    p_order: orderId,
    p_device: deviceId,
    p_staff: staffId,
  });
  if (error) throw error;
}

export async function recordPayment(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    method: string;
    amountPoisha: number;
    reference: string | null;
    idempotencyKey: string;
    deviceId: string;
    staffId: string;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('record_payment', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_method: args.method,
      p_amount: args.amountPoisha,
      p_reference: args.reference,
      p_idempotency_key: args.idempotencyKey,
      p_device: args.deviceId,
      p_staff: args.staffId,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

export type ApprovalAction =
  'void_after_kot' | 'refund' | 'discount' | 'close_shift' | 'cancel_order';

export type ApprovalResult =
  | { ok: true; approval_id: string }
  | { ok: false; reason: string; attempts_left?: number; locked_until?: string };

/** A manager (or the owner) types their PIN on this device for one action. Single-use, 2-minute expiry. */
export async function approveAction(
  sb: SupabaseClient,
  deviceId: string,
  approverStaffId: string,
  pin: string,
  action: ApprovalAction,
): Promise<ApprovalResult> {
  const { data, error } = await sb
    .rpc('approve_action', {
      p_device: deviceId,
      p_approver_staff: approverStaffId,
      p_pin: pin,
      p_action: action,
    })
    .single();
  if (error) throw error;
  return data as ApprovalResult;
}

export async function applyOrderDiscount(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    percentBps: number;
    reasonCodeId: string;
    note: string | null;
    deviceId: string;
    staffId: string;
    approvalId?: string | null;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('apply_order_discount', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_percent_bps: args.percentBps,
      p_reason_code: args.reasonCodeId,
      p_reason_note: args.note,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_approval: args.approvalId ?? null,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

/** A customer's secret code (ADR 0038): the server knows the percent, the limit and the end date. */
export async function applyDiscountCode(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    code: string;
    deviceId: string;
    staffId: string;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('apply_discount_code', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_code: args.code,
      p_device: args.deviceId,
      p_staff: args.staffId,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

/** Why a code was refused: the server's message when it is about the code itself, else null. */
export function discountCodeProblem(error: unknown): 'notFound' | 'expired' | 'usedUp' | null {
  const message =
    typeof error === 'object' && error !== null
      ? String((error as { message?: string }).message)
      : '';
  if (message.includes('code_not_found')) return 'notFound';
  if (message.includes('code_expired')) return 'expired';
  if (message.includes('code_used_up')) return 'usedUp';
  return null;
}

export async function voidOrderItem(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderItemId: string;
    reasonCodeId: string;
    note: string | null;
    deviceId: string;
    staffId: string;
    approvalId?: string | null;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('void_order_item', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order_item: args.orderItemId,
      p_reason_code: args.reasonCodeId,
      p_reason_note: args.note,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_approval: args.approvalId ?? null,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

export async function cancelOrder(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    reasonCodeId: string;
    note: string | null;
    deviceId: string;
    staffId: string;
    approvalId?: string | null;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('cancel_order', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_reason_code: args.reasonCodeId,
      p_reason_note: args.note,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_approval: args.approvalId ?? null,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

export async function refundOrder(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    method: string;
    amountPoisha: number;
    reasonCodeId: string;
    note: string | null;
    idempotencyKey: string;
    deviceId: string;
    staffId: string;
    approvalId: string;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('refund_order', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_method: args.method,
      p_amount: args.amountPoisha,
      p_reason_code: args.reasonCodeId,
      p_reason_note: args.note,
      p_idempotency_key: args.idempotencyKey,
      p_device: args.deviceId,
      p_staff: args.staffId,
      p_approval: args.approvalId,
    })
    .single();
  if (error) throw error;
  return data as OrderRow;
}

export async function attachCustomer(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    phone: string;
    name: string | null;
    marketingConsent: boolean | null;
    deviceId: string;
    staffId: string;
  },
): Promise<string> {
  const { data, error } = await sb
    .rpc('attach_customer', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_phone: args.phone,
      p_name: args.name,
      p_marketing_consent: args.marketingConsent,
      p_device: args.deviceId,
      p_staff: args.staffId,
    })
    .single();
  if (error) throw error;
  return data as string;
}

/** The cashier scanned a customer's member-card QR (ADR 0042): the server finds the customer by its token. */
export async function attachMemberCard(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    token: string;
    deviceId: string;
    staffId: string;
  },
): Promise<string> {
  const { data, error } = await sb
    .rpc('attach_member_card', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_token: args.token,
      p_device: args.deviceId,
      p_staff: args.staffId,
    })
    .single();
  if (error) throw error;
  return data as string;
}

/** Whether the owner switched the member card on: the till then offers "Scan card" (ADR 0042). */
export async function fetchMemberCardOn(sb: SupabaseClient, orgId: string): Promise<boolean> {
  const { data, error } = await sb
    .from('loyalty_settings')
    .select('is_on')
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw error;
  return data?.is_on === true;
}

/** The member on a bill as the till shows them; every number is the server's (ADR 0042). */
export interface TillMember {
  is_on: boolean;
  name: string | null;
  points?: number;
  used_here?: number;
  usable?: number;
  usable_worth_poisha?: number;
  used_worth_poisha?: number;
  point_value_poisha?: number;
  min_redeem_points?: number;
  discount_on?: boolean;
  discount_bps?: number;
  token?: string;
}

export async function fetchTillMember(
  sb: SupabaseClient,
  args: { orgId: string; branchId: string; orderId: string },
): Promise<TillMember | null> {
  const { data, error } = await sb.rpc('member_for_till', {
    p_org: args.orgId,
    p_branch: args.branchId,
    p_order: args.orderId,
  });
  if (error) throw error;
  if (!data) return null;
  const m = data as Record<string, unknown>;
  const num = (v: unknown) => (v === undefined || v === null ? undefined : Number(v));
  return {
    ...(m as unknown as TillMember),
    points: num(m.points),
    used_here: num(m.used_here),
    usable: num(m.usable),
    usable_worth_poisha: num(m.usable_worth_poisha),
    used_worth_poisha: num(m.used_worth_poisha),
    point_value_poisha: num(m.point_value_poisha),
    min_redeem_points: num(m.min_redeem_points),
    discount_bps: num(m.discount_bps),
  };
}

/** Use a member's points as money off this bill; 0 gives back points already used on it. */
export async function redeemPoints(
  sb: SupabaseClient,
  args: {
    orgId: string;
    branchId: string;
    orderId: string;
    points: number;
    deviceId: string;
    staffId: string;
  },
): Promise<OrderRow> {
  const { data, error } = await sb
    .rpc('redeem_points', {
      p_org: args.orgId,
      p_branch: args.branchId,
      p_order: args.orderId,
      p_points: args.points,
      p_device: args.deviceId,
      p_staff: args.staffId,
    })
    .single();
  if (error) throw error;
  return toOrderRow(data as Record<string, unknown>);
}

/** Why the member step was refused, when the server said so in words the cashier can act on. */
export function memberProblem(
  error: unknown,
): 'cardNotFound' | 'notEnough' | 'tooFew' | 'moreThanBill' | null {
  const message =
    typeof error === 'object' && error !== null
      ? String((error as { message?: string }).message)
      : '';
  if (message.includes('card_not_found')) return 'cardNotFound';
  if (message.includes('points_not_enough')) return 'notEnough';
  if (message.includes('points_too_few')) return 'tooFew';
  if (message.includes('points_more_than_bill')) return 'moreThanBill';
  return null;
}

export async function fetchOrderItems(
  sb: SupabaseClient,
  orgId: string,
  orderId: string,
): Promise<OrderLine[]> {
  const { data, error } = await sb
    .from('order_items')
    .select(
      'id, menu_item_id, name_snapshot, quantity, unit_price_poisha, total_poisha, status, kot_sent_at, station_id, notes',
    )
    .eq('org_id', orgId)
    .eq('order_id', orderId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []).map(
    (r) =>
      ({
        ...r,
        unit_price_poisha: n(r.unit_price_poisha),
        total_poisha: n(r.total_poisha),
      }) as OrderLine,
  );
}

export async function fetchOpenShift(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  deviceId: string,
): Promise<ShiftRow | null> {
  const { data, error } = await sb
    .from('shifts')
    .select(
      'id, status, opening_float_poisha, expected_cash_poisha, counted_cash_poisha, over_short_poisha, opened_at',
    )
    .eq('org_id', orgId)
    .eq('branch_id', branchId)
    .eq('device_id', deviceId)
    .eq('status', 'open')
    .order('opened_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as ShiftRow | null;
}

export async function openShift(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  deviceId: string,
  staffId: string,
  openingFloat: number,
): Promise<ShiftRow> {
  const { data, error } = await sb
    .rpc('open_shift', {
      p_org: orgId,
      p_branch: branchId,
      p_device: deviceId,
      p_staff: staffId,
      p_opening_float: openingFloat,
    })
    .single();
  if (error) throw error;
  return data as ShiftRow;
}

export async function closeShift(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  shiftId: string,
  countedCash: number,
  deviceId: string,
  staffId: string,
  approvalId?: string | null,
): Promise<ShiftRow> {
  const { data, error } = await sb
    .rpc('close_shift', {
      p_org: orgId,
      p_branch: branchId,
      p_shift: shiftId,
      p_counted_cash: countedCash,
      p_device: deviceId,
      p_staff: staffId,
      p_approval: approvalId ?? null,
    })
    .single();
  if (error) throw error;
  return data as ShiftRow;
}

const ORDER_COLUMNS =
  'id, order_status, payment_status, order_number, invoice_no, provisional_receipt_no, net_poisha, vat_poisha, service_charge_poisha, discount_poisha, discount_net_poisha, total_poisha, channel_id, table_id, customer_id, placed_at';

function toOrderRow(r: Record<string, unknown>): OrderRow {
  return {
    ...(r as unknown as OrderRow),
    net_poisha: n(r.net_poisha),
    vat_poisha: n(r.vat_poisha),
    service_charge_poisha: n(r.service_charge_poisha),
    discount_poisha: n(r.discount_poisha),
    discount_net_poisha: n(r.discount_net_poisha),
    total_poisha: n(r.total_poisha),
  };
}

export async function fetchOrder(
  sb: SupabaseClient,
  orgId: string,
  orderId: string,
): Promise<OrderRow | null> {
  const { data, error } = await sb
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('org_id', orgId)
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw error;
  return data ? toOrderRow(data) : null;
}

/** The branch's most recent orders, newest first, for the till's order list. */
export async function fetchRecentOrders(
  sb: SupabaseClient,
  orgId: string,
  branchId: string,
  limit = 60,
): Promise<OrderRow[]> {
  const { data, error } = await sb
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('org_id', orgId)
    .eq('branch_id', branchId)
    .order('placed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map(toOrderRow);
}

/** What has been paid and refunded on an order, for split payments and the refund limit. */
export async function fetchOrderMoney(
  sb: SupabaseClient,
  orgId: string,
  orderId: string,
): Promise<{ paidPoisha: number; refundedPoisha: number }> {
  const [{ data: pays, error: pe }, { data: refunds, error: re }] = await Promise.all([
    sb.from('payments').select('amount_poisha').eq('org_id', orgId).eq('order_id', orderId),
    sb.from('refunds').select('amount_poisha').eq('org_id', orgId).eq('order_id', orderId),
  ]);
  if (pe) throw pe;
  if (re) throw re;
  return {
    paidPoisha: (pays ?? []).reduce((s, p) => s + n(p.amount_poisha), 0),
    refundedPoisha: (refunds ?? []).reduce((s, r) => s + n(r.amount_poisha), 0),
  };
}

export interface ReceiptInfo {
  orgName: string;
  legalName: string | null;
  bin: string | null;
  address: string | null;
  phone: string | null;
  footer: string | null;
  /** The restaurant's currency and time zone (ADR 0062); absent in a snapshot saved before them. */
  currency?: string;
  timezone?: string;
  country?: string;
}

export async function fetchReceiptInfo(sb: SupabaseClient, orgId: string): Promise<ReceiptInfo> {
  const [{ data: org, error: oe }, { data: rs, error: re }, { data: place }] = await Promise.all([
    sb.from('organizations').select('name').eq('id', orgId).single(),
    sb
      .from('org_receipt_settings')
      .select('legal_name, bin, address, phone, footer')
      .eq('org_id', orgId)
      .maybeSingle(),
    sb.from('org_settings').select('currency, timezone, country').eq('org_id', orgId).maybeSingle(),
  ]);
  if (oe) throw oe;
  if (re) throw re;
  return {
    orgName: org.name as string,
    legalName: (rs?.legal_name as string | null) ?? null,
    bin: (rs?.bin as string | null) ?? null,
    address: (rs?.address as string | null) ?? null,
    phone: (rs?.phone as string | null) ?? null,
    footer: (rs?.footer as string | null) ?? null,
    currency: (place?.currency as string | undefined) ?? 'BDT',
    timezone: (place?.timezone as string | undefined) ?? 'Asia/Dhaka',
    country: (place?.country as string | undefined) ?? 'BD',
  };
}

export async function fetchVatConfig(sb: SupabaseClient, orgId: string): Promise<VatConfig> {
  const { data, error } = await sb
    .from('org_settings')
    .select('price_includes_vat, vat_rate_bps, service_charge_bps, vat_on_service_charge')
    .eq('org_id', orgId)
    .single();
  if (error) throw error;
  return {
    priceIncludesVat: data.price_includes_vat as boolean,
    vatRateBps: data.vat_rate_bps as number,
    serviceChargeBps: data.service_charge_bps as number,
    vatOnServiceCharge: data.vat_on_service_charge as boolean,
  };
}

/**
 * The outbox's transport: each queued operation is one idempotent RPC. A kitchen send that already
 * went through (its response was lost) is refused with "nothing new to send"; that is success here.
 */
export function posTransport(sb: SupabaseClient): Transport {
  return async (op: OutboxOp) => {
    switch (op.kind) {
      case 'submit_order':
        return submitOrder(sb, op.args);
      case 'send_to_kitchen':
        try {
          await sendToKitchen(
            sb,
            op.args.orgId,
            op.args.branchId,
            op.args.orderId,
            op.args.deviceId,
            op.args.staffId,
          );
        } catch (e) {
          const message = (e as { message?: unknown }).message;
          if (typeof message === 'string' && message.includes('nothing new to send to the kitchen'))
            return null;
          throw e;
        }
        return null;
      case 'record_payment':
        return recordPayment(sb, op.args);
    }
  };
}

/** Postgres raises insufficient_privilege (42501) for RLS refusals and explicit role checks alike. */
export function needsApproval(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: string }).code === '42501'
  );
}

export { createClient };
