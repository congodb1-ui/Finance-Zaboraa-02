import { callGeminiFlash, isAIError } from '../ai/gemini-client';
import { maskForAI } from '../ai/pii-mask';
import { getAccounts } from '../actions/accounts';
import { getRules, createRule, updateRule, deleteRule } from '../actions/rules';
import { getAllTransactions } from '../actions/transactions';
import { findFirstMatchingRule } from '../rules-engine';
import type { Account } from '../../types/accounts';
import type { Category } from '../../types/categories';
import type { AccountScope, Transaction, TransactionRule } from '../../types/transactions';
import {
  ALLOWED_CATEGORIES,
  INCOME_CATEGORY_SET,
  ensureStandardCategories,
  normalizeToAllowedCategory,
  type AllowedCategoryName,
} from './constants';
import {
  formatCleanMerchantName,
  groupTransactionsByMerchant,
  normalizeMerchantKey,
  type MerchantGroup,
} from './merchant';
import { extractRuleScopeMetadata } from './rules-scope';

export type NeedsDecisionReason =
  | 'person_name'
  | 'mixed_personal_business'
  | 'uncertain_other'
  | 'low_confidence'
  | 'ai_unavailable'
  | 'transfer_review';

export interface AutoCategorizeSuggestionItem {
  id: string; // `${merchant_key}|${direction}`
  merchant_key: string;
  display_name: string;
  direction: 'debit' | 'credit';
  count: number;
  total_amount: number;
  avg_amount: number;
  min_amount: number;
  max_amount: number;
  cadence: MerchantGroup['cadence'];
  account_ids: string[];
  account_summaries: MerchantGroup['account_summaries'];
  account_purposes: string[];
  has_personal: boolean;
  has_business: boolean;
  is_person_name: boolean;
  is_self_transfer_candidate: boolean;
  suggested_category: AllowedCategoryName;
  confidence: number;
  is_transfer: boolean;
  needs_decision: boolean;
  decision_reasons: NeedsDecisionReason[];
  account_scope: AccountScope;
  scoped_account_id: string | null;
  approved: boolean;
  decision_resolved: boolean;
  existing_matched_rule_id: string | null;
  transaction_ids: string[];
  ai_reasoning?: string;
}

export interface AutoCategorizeAnalysis {
  generated_at: string;
  empty: boolean;
  total_transactions: number;
  eligible_transactions: number;
  manual_protected_count: number;
  uncategorized_count: number;
  unique_merchants: number;
  items: AutoCategorizeSuggestionItem[];
}

export interface AppliedBatchSummary {
  id: string;
  status: 'draft' | 'applied' | 'reverted';
  applied_at: string;
  reverted_at?: string | null;
  rules_created: number;
  rules_reused: number;
  transactions_categorized: number;
  manual_skipped: number;
  created_rule_ids: string[];
}

export interface AutoCategorizeState {
  draft: AutoCategorizeAnalysis | null;
  latest_applied_batch: AppliedBatchSummary | null;
  categories: Category[];
  accounts: Account[];
  total_transactions: number;
}

interface StoredTransactionSnapshot {
  transaction_id: string;
  old_category_id: string | null;
  old_txn_type: Transaction['txn_type'];
  old_is_transfer: boolean;
  old_is_self_transfer: boolean;
}

function isMissingTableError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('auto_categorize_batches') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function isMissingColumnError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `batch-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Fallback persistence inside ai_settings.feature_toggles.__auto_cat_state
 * when remote Supabase has not yet executed 20261118000000_auto_categorization.sql.
 */
async function readFallbackState(
  supabase: any,
  userId: string
): Promise<{ draft: AutoCategorizeAnalysis | null; batches: any[] }> {
  const { data } = await supabase
    .from('ai_settings')
    .select('feature_toggles')
    .eq('user_id', userId)
    .maybeSingle();

  const ft =
    data?.feature_toggles && typeof data.feature_toggles === 'object'
      ? data.feature_toggles
      : {};
  const state = (ft as any).__auto_cat_state;
  if (!state || typeof state !== 'object') {
    return { draft: null, batches: [] };
  }
  return {
    draft: state.draft || null,
    batches: Array.isArray(state.batches) ? state.batches : [],
  };
}

async function writeFallbackState(
  supabase: any,
  userId: string,
  updater: (cur: { draft: AutoCategorizeAnalysis | null; batches: any[] }) => {
    draft: AutoCategorizeAnalysis | null;
    batches: any[];
  }
): Promise<void> {
  const { data } = await supabase
    .from('ai_settings')
    .select('ai_enabled, feature_toggles')
    .eq('user_id', userId)
    .maybeSingle();

  const existingFt =
    data?.feature_toggles && typeof data.feature_toggles === 'object'
      ? { ...data.feature_toggles }
      : {};
  const current =
    (existingFt as any).__auto_cat_state && typeof (existingFt as any).__auto_cat_state === 'object'
      ? {
          draft: (existingFt as any).__auto_cat_state.draft || null,
          batches: Array.isArray((existingFt as any).__auto_cat_state.batches)
            ? (existingFt as any).__auto_cat_state.batches
            : [],
        }
      : { draft: null, batches: [] };

  const next = updater(current);
  (existingFt as any).__auto_cat_state = {
    draft: next.draft,
    batches: next.batches.slice(0, 10),
  };

  await supabase.from('ai_settings').upsert(
    {
      user_id: userId,
      ai_enabled: typeof data?.ai_enabled === 'boolean' ? data.ai_enabled : true,
      feature_toggles: existingFt,
    },
    { onConflict: 'user_id' }
  );
}

/**
 * Collects IDs of all transactions whose category was manually edited by the user
 * (tracked via audit_log), so manual categories are NEVER overwritten by AI/rules/revert.
 */
export async function getManualLockedTransactionIds(
  supabase: any,
  userId: string
): Promise<Set<string>> {
  const locked = new Set<string>();
  try {
    const PAGE_SIZE = 1000;
    let from = 0;
    while (true) {
      const q = supabase
        .from('audit_log')
        .select('record_id, action, new_data')
        .eq('user_id', userId)
        .eq('table_name', 'transactions')
        .eq('action', 'update');
      const { data, error } =
        typeof q.range === 'function' ? await q.range(from, from + PAGE_SIZE - 1) : await q;
      if (error || !data || data.length === 0) break;

      for (const row of data) {
        const nd = row.new_data as Record<string, any> | null;
        if (!nd) continue;
        // Manual edit if explicitly tagged manual_category: true OR legacy user update with category_id & no ai_batch_id
        if (nd.manual_category === true || (nd.category_id && !nd.ai_batch_id && !nd.ai_revert)) {
          if (row.record_id) locked.add(String(row.record_id));
        }
      }

      if (typeof q.range !== 'function' || data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
  } catch {
    // Non-blocking if audit_log unavailable
  }
  return locked;
}

function parseJsonArraySafe(rawText: string): any[] {
  const cleaned = (rawText || '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  if (!cleaned) return [];
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start !== -1 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1));
        return Array.isArray(sliced) ? sliced : [];
      } catch {
        return [];
      }
    }
    return [];
  }
}

function buildSanitizedMerchantPromptItem(group: MerchantGroup, idx: number, profileName?: string) {
  const maskedName = maskForAI(group.display_name, profileName) || 'Merchant';
  return {
    idx,
    merchant: maskedName,
    count: group.count,
    avg_amount: Math.round(group.avg_amount * 100) / 100,
    total_amount: Math.round(group.total_amount * 100) / 100,
    cadence: group.cadence,
    direction: group.direction,
    account_purposes: group.account_purposes,
  };
}

export function determineNeedsDecisionAndApproval(params: {
  group: MerchantGroup;
  suggestedCategory: AllowedCategoryName;
  confidence: number;
  aiFailed: boolean;
  isTransferSuggested: boolean;
}): {
  needs_decision: boolean;
  decision_reasons: NeedsDecisionReason[];
  approved: boolean;
  decision_resolved: boolean;
  account_scope: AccountScope;
  scoped_account_id: string | null;
} {
  const { group, suggestedCategory, confidence, aiFailed, isTransferSuggested } = params;
  const reasons: NeedsDecisionReason[] = [];

  if (group.is_person_name) {
    reasons.push('person_name');
  }
  if (group.has_personal && group.has_business) {
    reasons.push('mixed_personal_business');
  }
  if (suggestedCategory === 'Other') {
    reasons.push('uncertain_other');
  }
  if (aiFailed) {
    reasons.push('ai_unavailable');
  } else if (confidence < 0.75) {
    reasons.push('low_confidence');
  }
  if (group.is_self_transfer_candidate || isTransferSuggested) {
    if (!reasons.includes('transfer_review')) {
      reasons.push('transfer_review');
    }
  }

  const needsDecision = reasons.length > 0;

  let defaultScope: AccountScope = 'all_accounts';
  let scopedAccountId: string | null = null;
  if (group.has_personal && !group.has_business) {
    defaultScope = 'personal_only';
  } else if (group.has_business && !group.has_personal) {
    defaultScope = 'business_only';
  } else if (group.account_ids.length === 1) {
    defaultScope = 'this_account';
    scopedAccountId = group.account_ids[0];
  }

  return {
    needs_decision: needsDecision,
    decision_reasons: reasons,
    // High-confidence clean merchants start auto-checked for quick review,
    // while Needs-Decision items NEVER start auto-approved until user explicitly decides.
    approved: !needsDecision && confidence >= 0.75,
    decision_resolved: !needsDecision,
    account_scope: defaultScope,
    scoped_account_id: scopedAccountId,
  };
}

/**
 * Loads current saved draft, latest applied batch, accounts, categories, and tx count.
 */
export async function getAutoCategorizeState(
  supabase: any,
  userId: string
): Promise<AutoCategorizeState> {
  const [{ standardCategories }, accounts, countRes] = await Promise.all([
    ensureStandardCategories(supabase, userId),
    getAccounts(supabase),
    supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
  ]);

  let draft: AutoCategorizeAnalysis | null = null;
  let latestApplied: AppliedBatchSummary | null = null;

  try {
    const [{ data: draftRow, error: draftErr }, { data: appliedRow, error: appliedErr }] =
      await Promise.all([
        supabase
          .from('auto_categorize_batches')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'draft')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('auto_categorize_batches')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'applied')
          .order('applied_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if ((draftErr && isMissingTableError(draftErr)) || (appliedErr && isMissingTableError(appliedErr))) {
      const fb = await readFallbackState(supabase, userId);
      draft = fb.draft;
      const appBatch = fb.batches.find((b: any) => b.status === 'applied') || null;
      if (appBatch) {
        latestApplied = {
          id: appBatch.id,
          status: appBatch.status,
          applied_at: appBatch.applied_at,
          reverted_at: appBatch.reverted_at || null,
          rules_created: appBatch.applied_summary?.rules_created ?? 0,
          rules_reused: appBatch.applied_summary?.rules_reused ?? 0,
          transactions_categorized: appBatch.applied_summary?.transactions_categorized ?? 0,
          manual_skipped: appBatch.applied_summary?.manual_skipped ?? 0,
          created_rule_ids: Array.isArray(appBatch.created_rule_ids)
            ? appBatch.created_rule_ids
            : [],
        };
      }
    } else {
      if (draftRow?.analysis_json) {
        draft = draftRow.analysis_json as AutoCategorizeAnalysis;
      }
      if (appliedRow) {
        latestApplied = {
          id: appliedRow.id,
          status: appliedRow.status,
          applied_at: appliedRow.applied_at,
          reverted_at: appliedRow.reverted_at || null,
          rules_created: appliedRow.applied_summary?.rules_created ?? 0,
          rules_reused: appliedRow.applied_summary?.rules_reused ?? 0,
          transactions_categorized: appliedRow.applied_summary?.transactions_categorized ?? 0,
          manual_skipped: appliedRow.applied_summary?.manual_skipped ?? 0,
          created_rule_ids: Array.isArray(appliedRow.created_rule_ids)
            ? appliedRow.created_rule_ids
            : [],
        };
      }
    }
  } catch {
    const fb = await readFallbackState(supabase, userId);
    draft = fb.draft;
  }

  return {
    draft,
    latest_applied_batch: latestApplied,
    categories: standardCategories,
    accounts,
    total_transactions: countRes?.count ?? 0,
  };
}

/**
 * Persists a reviewed draft (without touching real transactions).
 */
export async function saveAutoCategorizeDraft(
  supabase: any,
  userId: string,
  analysis: AutoCategorizeAnalysis
): Promise<AutoCategorizeAnalysis> {
  const nowIso = new Date().toISOString();
  try {
    const { data: existingDraft, error: findErr } = await supabase
      .from('auto_categorize_batches')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'draft')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (findErr && isMissingTableError(findErr)) {
      await writeFallbackState(supabase, userId, (cur) => ({
        ...cur,
        draft: analysis,
      }));
      return analysis;
    }

    if (existingDraft?.id) {
      const { error: updErr } = await supabase
        .from('auto_categorize_batches')
        .update({
          analysis_json: analysis,
          updated_at: nowIso,
        })
        .eq('id', existingDraft.id)
        .eq('user_id', userId);
      if (updErr && isMissingTableError(updErr)) {
        await writeFallbackState(supabase, userId, (cur) => ({ ...cur, draft: analysis }));
      }
    } else {
      const { error: insErr } = await supabase.from('auto_categorize_batches').insert({
        user_id: userId,
        status: 'draft',
        analysis_json: analysis,
      });
      if (insErr && isMissingTableError(insErr)) {
        await writeFallbackState(supabase, userId, (cur) => ({ ...cur, draft: analysis }));
      }
    }
  } catch {
    await writeFallbackState(supabase, userId, (cur) => ({
      ...cur,
      draft: analysis,
    }));
  }
  return analysis;
}

/**
 * Step 1 + 2: Scans ALL user transactions (paginated, no 1000-row cap),
 * groups variants into canonical merchants sorted by spend DESC,
 * respects manual category locks, classifies unmatched merchants in PII-masked
 * chunks via Gemini, applies deterministic Needs-Your-Decision guardrails,
 * and saves the analysis as a reviewable Draft without modifying any transactions.
 */
export async function analyzeHistoricalTransactions(
  supabase: any,
  userId: string,
  profileName?: string
): Promise<AutoCategorizeAnalysis> {
  const [{ standardCategories, byId: catById }, accounts, rules, allTxns, manualLockedIds] =
    await Promise.all([
      ensureStandardCategories(supabase, userId),
      getAccounts(supabase),
      getRules(supabase),
      getAllTransactions(supabase),
      getManualLockedTransactionIds(supabase, userId),
    ]);

  if (allTxns.length === 0) {
    const emptyAnalysis: AutoCategorizeAnalysis = {
      generated_at: new Date().toISOString(),
      empty: true,
      total_transactions: 0,
      eligible_transactions: 0,
      manual_protected_count: 0,
      uncategorized_count: 0,
      unique_merchants: 0,
      items: [],
    };
    await saveAutoCategorizeDraft(supabase, userId, emptyAnalysis);
    return emptyAnalysis;
  }

  const grouped = groupTransactionsByMerchant({
    transactions: allTxns,
    accounts,
    rules,
    manualLockedTxIds: manualLockedIds,
    ownerName: profileName,
  });

  // Partition merchants into: already matched by existing scoped rule vs needs AI classification
  const aiTargetGroups: MerchantGroup[] = [];
  const itemByKey = new Map<string, AutoCategorizeSuggestionItem>();

  for (const group of grouped.merchants) {
    const id = `${group.merchant_key}|${group.direction}`;
    if (group.existing_matched_rule_id && group.existing_rule_category_id) {
      const cat = catById.get(group.existing_rule_category_id);
      const allowedCat = normalizeToAllowedCategory(cat?.name);
      const matchedRule = rules.find((r) => r.id === group.existing_matched_rule_id);
      const ruleMeta = matchedRule ? extractRuleScopeMetadata(matchedRule) : null;
      const isTxfr =
        Boolean(ruleMeta?.is_transfer_rule) ||
        matchedRule?.set_txn_type === 'transfer' ||
        allowedCat === 'Family Transfer';

      const guard = determineNeedsDecisionAndApproval({
        group,
        suggestedCategory: allowedCat,
        confidence: 1,
        aiFailed: false,
        isTransferSuggested: isTxfr,
      });

      itemByKey.set(id, {
        id,
        merchant_key: group.merchant_key,
        display_name: group.display_name,
        direction: group.direction,
        count: group.count,
        total_amount: group.total_amount,
        avg_amount: group.avg_amount,
        min_amount: group.min_amount,
        max_amount: group.max_amount,
        cadence: group.cadence,
        account_ids: group.account_ids,
        account_summaries: group.account_summaries,
        account_purposes: group.account_purposes,
        has_personal: group.has_personal,
        has_business: group.has_business,
        is_person_name: group.is_person_name,
        is_self_transfer_candidate: group.is_self_transfer_candidate,
        suggested_category: allowedCat,
        confidence: 1,
        is_transfer: isTxfr,
        needs_decision: guard.needs_decision,
        decision_reasons: guard.decision_reasons,
        account_scope: ruleMeta?.account_scope || guard.account_scope,
        scoped_account_id: ruleMeta?.scoped_account_id ?? guard.scoped_account_id,
        approved: guard.approved,
        decision_resolved: guard.decision_resolved,
        existing_matched_rule_id: group.existing_matched_rule_id,
        transaction_ids: group.transaction_ids,
        ai_reasoning: 'Matched existing rule',
      });
    } else {
      aiTargetGroups.push(group);
    }
  }

  // Batch unmatched merchants into chunks of 35 using ONLY sanitized merchant-level summaries
  const CHUNK_SIZE = 35;
  for (let i = 0; i < aiTargetGroups.length; i += CHUNK_SIZE) {
    const chunk = aiTargetGroups.slice(i, i + CHUNK_SIZE);
    const sanitizedSummaries = chunk.map((g, idx) =>
      buildSanitizedMerchantPromptItem(g, idx, profileName)
    );

    const prompt = `You are categorizing Indian bank transaction merchants for personal, family, and business accounting.
You MUST assign each merchant strictly to ONE of these 13 exact categories:
${ALLOWED_CATEGORIES.map((c, n) => `${n + 1}. ${c}`).join('\n')}

Rules:
- NEVER invent a new category name. If uncertain, pick "Other" with confidence <= 0.5.
- For credit inflows from clients/consulting/invoices, prefer "Business Income". For salary, prefer "Salary / Income".
- For chemists/medical/hospitals/pharmacies, use "Pharmacy / Health".
- For supermarkets/kirana/bakeries/restaurants/food, use "Food & Groceries".
- For petrol pumps/fuel/HPCL/BPCL/IOCL, use "Fuel / Petrol".
- For electricity (MSEDCL/Mahavitaran), internet, gas, rent, maintenance, use "Rent & Utilities".
- For bank fees/charges/SMS charges/penalties, use "Bank Charges".
- If a merchant appears to be a self-transfer or family transfer (e.g., "Wasim Saving", own account, family), set is_transfer=true and category="Family Transfer".
- If unsure about a personal name, use category="Other" and low confidence (<0.5).

Return ONLY a valid JSON array with one entry per input idx:
[
  { "idx": 0, "category": "<exact allowed category>", "confidence": 0.92, "is_transfer": false }
]

Sanitized Merchant Summaries:
${JSON.stringify(sanitizedSummaries)}`;

    const resultByIdx = new Map<
      number,
      { category: AllowedCategoryName; confidence: number; is_transfer: boolean; failed: boolean }
    >();

    try {
      const aiRes = await callGeminiFlash(prompt, {
        responseMimeType: 'application/json',
      });

      if (!isAIError(aiRes)) {
        const parsed = parseJsonArraySafe(aiRes.text);
        for (const entry of parsed) {
          const idx = Number(entry?.idx);
          if (!Number.isInteger(idx) || idx < 0 || idx >= chunk.length) continue;
          const cat = normalizeToAllowedCategory(entry?.category);
          const conf =
            typeof entry?.confidence === 'number' && Number.isFinite(entry.confidence)
              ? Math.max(0, Math.min(1, entry.confidence))
              : cat === 'Other'
              ? 0.4
              : 0.7;
          const isTxfr = Boolean(entry?.is_transfer) || cat === 'Family Transfer';
          resultByIdx.set(idx, {
            category: cat,
            confidence: conf,
            is_transfer: isTxfr,
            failed: false,
          });
        }
      }
    } catch (chunkErr) {
      console.warn('[auto-categorize] Chunk AI classification failed gracefully:', chunkErr);
    }

    for (let idx = 0; idx < chunk.length; idx++) {
      const group = chunk[idx];
      const aiItem = resultByIdx.get(idx);
      const aiFailed = !aiItem;

      let suggestedCategory: AllowedCategoryName = aiItem ? aiItem.category : 'Other';
      let confidence = aiItem ? aiItem.confidence : 0;
      let isTransferSuggested = aiItem
        ? aiItem.is_transfer
        : group.is_self_transfer_candidate;

      if (group.is_self_transfer_candidate && !aiItem) {
        suggestedCategory = 'Family Transfer';
        isTransferSuggested = true;
      }

      // Guardrail: never allow person names to auto-assign with high confidence bypass
      if (group.is_person_name && suggestedCategory !== 'Family Transfer') {
        confidence = Math.min(confidence, 0.55);
      }

      const guard = determineNeedsDecisionAndApproval({
        group,
        suggestedCategory,
        confidence,
        aiFailed,
        isTransferSuggested,
      });

      const id = `${group.merchant_key}|${group.direction}`;
      itemByKey.set(id, {
        id,
        merchant_key: group.merchant_key,
        display_name: group.display_name,
        direction: group.direction,
        count: group.count,
        total_amount: group.total_amount,
        avg_amount: group.avg_amount,
        min_amount: group.min_amount,
        max_amount: group.max_amount,
        cadence: group.cadence,
        account_ids: group.account_ids,
        account_summaries: group.account_summaries,
        account_purposes: group.account_purposes,
        has_personal: group.has_personal,
        has_business: group.has_business,
        is_person_name: group.is_person_name,
        is_self_transfer_candidate: group.is_self_transfer_candidate,
        suggested_category: suggestedCategory,
        confidence: Math.round(confidence * 100) / 100,
        is_transfer: isTransferSuggested,
        needs_decision: guard.needs_decision,
        decision_reasons: guard.decision_reasons,
        account_scope: guard.account_scope,
        scoped_account_id: guard.scoped_account_id,
        approved: guard.approved,
        decision_resolved: guard.decision_resolved,
        existing_matched_rule_id: null,
        transaction_ids: group.transaction_ids,
      });
    }
  }

  // Keep spend DESC sort order
  const sortedItems = grouped.merchants
    .map((g) => itemByKey.get(`${g.merchant_key}|${g.direction}`)!)
    .filter(Boolean);

  const analysis: AutoCategorizeAnalysis = {
    generated_at: new Date().toISOString(),
    empty: false,
    total_transactions: grouped.totalTransactions,
    eligible_transactions: grouped.eligibleTransactions,
    manual_protected_count: grouped.manualProtectedCount,
    uncategorized_count: grouped.uncategorizedCount,
    unique_merchants: sortedItems.length,
    items: sortedItems,
  };

  await saveAutoCategorizeDraft(supabase, userId, analysis);
  void standardCategories;
  return analysis;
}

function transactionMatchesDecisionScope(
  tx: Transaction,
  accountPurpose: string,
  item: AutoCategorizeSuggestionItem
): boolean {
  if (item.account_scope === 'this_account') {
    const targetAccId = item.scoped_account_id || item.account_ids[0];
    return !targetAccId || tx.account_id === targetAccId;
  }
  if (item.account_scope === 'personal_only') {
    const p = accountPurpose.toLowerCase();
    return p === 'personal' || p === 'family';
  }
  if (item.account_scope === 'business_only') {
    return accountPurpose.toLowerCase() === 'business';
  }
  return true;
}

function findEquivalentRule(
  rules: TransactionRule[],
  merchantKey: string,
  displayName: string,
  accountScope: AccountScope,
  scopedAccountId: string | null
): TransactionRule | undefined {
  const normKey = merchantKey.trim().toLowerCase();
  const normDisplay = displayName.trim().toLowerCase();
  return rules.find((r) => {
    const meta = extractRuleScopeMetadata(r);
    const rScope = meta.account_scope || 'all_accounts';
    const rAcct = meta.scoped_account_id || null;
    const rKey = (meta.merchant_key || '').trim().toLowerCase();
    const rMatch = (r.match_value || '').trim().toLowerCase();
    const sameMerchant =
      (rKey && rKey === normKey) ||
      rMatch === normKey ||
      rMatch === normDisplay ||
      normalizeMerchantKey(rMatch) === normKey;
    if (!sameMerchant) return false;
    if (rScope !== accountScope) return false;
    if (accountScope === 'this_account' && rAcct !== scopedAccountId) return false;
    return true;
  });
}

/**
 * Step 4: Applies user-approved merchant decisions to transactions and creates non-duplicate
 * scoped rules. Validates that ALL Needs-Your-Decision items have explicit decisions first.
 * Never overwrites any manually-categorized transaction.
 */
export async function applyAutoCategorizeDecisions(
  supabase: any,
  userId: string,
  items: AutoCategorizeSuggestionItem[]
): Promise<{
  batch: AppliedBatchSummary;
  analysis: AutoCategorizeAnalysis | null;
}> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('No merchant decisions supplied to apply.');
  }

  // Enforce: every Needs Your Decision item must be explicitly resolved/approved before Apply
  const unresolvedNeedsDecision = items.filter(
    (it) => it.needs_decision && (!it.decision_resolved || !it.approved)
  );
  if (unresolvedNeedsDecision.length > 0) {
    throw new Error(
      `${unresolvedNeedsDecision.length} item(s) in "Needs Your Decision" still require your explicit category and scope choice.`
    );
  }

  const approvedItems = items.filter((it) => it.approved);
  if (approvedItems.length === 0) {
    throw new Error('Approve at least one merchant before applying categories.');
  }

  const [{ byName: catByName }, accounts, existingRules, allTxns, manualLockedIds] =
    await Promise.all([
      ensureStandardCategories(supabase, userId),
      getAccounts(supabase),
      getRules(supabase),
      getAllTransactions(supabase),
      getManualLockedTransactionIds(supabase, userId),
    ]);

  const accountPurposeMap = new Map<string, string>();
  for (const acc of accounts) {
    accountPurposeMap.set(acc.id, String(acc.purpose || 'personal').toLowerCase());
  }

  const txById = new Map<string, Transaction>();
  for (const tx of allTxns) txById.set(tx.id, tx);

  const batchId = newUuid();
  const nowIso = new Date().toISOString();

  // Pre-insert batch row if DB table exists so FK constraints on batch_id succeed
  let usesFallbackTable = false;
  try {
    const { error: preInsertErr } = await supabase.from('auto_categorize_batches').insert({
      id: batchId,
      user_id: userId,
      status: 'applied',
      applied_at: nowIso,
      created_rule_ids: [],
      transaction_snapshots: [],
      applied_summary: {},
    });
    if (preInsertErr && isMissingTableError(preInsertErr)) {
      usesFallbackTable = true;
    }
  } catch {
    usesFallbackTable = true;
  }

  const createdRuleIds: string[] = [];
  let rulesReused = 0;
  let nextPriority =
    existingRules.reduce((max, r) => Math.max(max, Number(r.priority || 0)), 0) + 10;

  const workingRules = [...existingRules];
  const txSnapshotsMap = new Map<string, StoredTransactionSnapshot>();
  let manualSkipped = 0;
  let transactionsCategorized = 0;

  for (const item of approvedItems) {
    const allowedName = normalizeToAllowedCategory(item.suggested_category);
    const targetCategory = catByName.get(allowedName);
    if (!targetCategory) continue;

    const effectiveScope: AccountScope = item.account_scope || 'all_accounts';
    const effectiveScopedAccountId =
      effectiveScope === 'this_account'
        ? item.scoped_account_id || item.account_ids[0] || null
        : null;
    const isTransfer = Boolean(item.is_transfer) || allowedName === 'Family Transfer';
    const targetTxnType: 'expense' | 'income' | 'transfer' = isTransfer
      ? 'transfer'
      : INCOME_CATEGORY_SET.has(allowedName)
      ? 'income'
      : 'expense';

    // Deduplicate rules on (merchant_key, account_scope, scoped_account_id)
    const dupRule = findEquivalentRule(
      workingRules,
      item.merchant_key,
      item.display_name,
      effectiveScope,
      effectiveScopedAccountId
    );

    if (dupRule) {
      rulesReused++;
      // Update existing rule category/txn_type if needed without duplicating
      if (
        dupRule.set_category !== targetCategory.id ||
        dupRule.set_txn_type !== targetTxnType
      ) {
        try {
          const updatedRule = await updateRule(
            dupRule.id,
            {
              set_category: targetCategory.id,
              set_txn_type: targetTxnType,
              account_scope: effectiveScope,
              scoped_account_id: effectiveScopedAccountId,
              is_transfer_rule: isTransfer,
            },
            supabase
          );
          const idx = workingRules.findIndex((r) => r.id === dupRule.id);
          if (idx >= 0) workingRules[idx] = updatedRule;
        } catch {
          // non-blocking
        }
      }
    } else {
      const created = await createRule(
        {
          name: `${item.display_name} (${effectiveScope.replace(/_/g, ' ')})`,
          priority: nextPriority,
          match_field: 'description',
          match_type: 'contains',
          match_value: item.display_name,
          set_category: targetCategory.id,
          set_txn_type: targetTxnType,
          is_active: true,
          account_scope: effectiveScope,
          scoped_account_id: effectiveScopedAccountId,
          merchant_key: item.merchant_key,
          is_ai_suggested: true,
          batch_id: usesFallbackTable ? null : batchId,
          is_transfer_rule: isTransfer,
        },
        supabase
      );
      nextPriority += 10;
      createdRuleIds.push(created.id);
      workingRules.push(created);
    }

    // Apply to matching non-manual transactions within selected account/purpose scope
    for (const txId of item.transaction_ids) {
      const tx = txById.get(txId);
      if (!tx) continue;

      const isManualLocked =
        Boolean(tx.is_manual) ||
        Boolean(tx.manual_category_locked) ||
        manualLockedIds.has(tx.id);
      if (isManualLocked) {
        manualSkipped++;
        continue;
      }

      const accPurpose = accountPurposeMap.get(tx.account_id) || 'personal';
      if (!transactionMatchesDecisionScope(tx, accPurpose, item)) {
        continue;
      }

      if (!txSnapshotsMap.has(tx.id)) {
        txSnapshotsMap.set(tx.id, {
          transaction_id: tx.id,
          old_category_id: tx.category_id ?? null,
          old_txn_type: tx.txn_type ?? (tx.debit ? 'expense' : 'income'),
          old_is_transfer: Boolean(tx.is_transfer),
          old_is_self_transfer: Boolean(tx.is_self_transfer),
        });
      }

      const baseUpdate: Record<string, any> = {
        category_id: targetCategory.id,
        txn_type: targetTxnType,
        is_transfer: isTransfer || Boolean(tx.is_transfer),
        updated_at: nowIso,
      };
      const extendedUpdate = usesFallbackTable
        ? baseUpdate
        : { ...baseUpdate, auto_category_batch_id: batchId };

      let { error: updErr } = await supabase
        .from('transactions')
        .update(extendedUpdate)
        .eq('id', tx.id)
        .eq('user_id', userId);

      if (updErr && isMissingColumnError(updErr)) {
        const retry = await supabase
          .from('transactions')
          .update(baseUpdate)
          .eq('id', tx.id)
          .eq('user_id', userId);
        updErr = retry.error;
      }

      if (!updErr) {
        transactionsCategorized++;
      }
    }
  }

  const snapshots = Array.from(txSnapshotsMap.values());
  const appliedSummary: AppliedBatchSummary = {
    id: batchId,
    status: 'applied',
    applied_at: nowIso,
    reverted_at: null,
    rules_created: createdRuleIds.length,
    rules_reused: rulesReused,
    transactions_categorized: transactionsCategorized,
    manual_skipped: manualSkipped,
    created_rule_ids: createdRuleIds,
  };

  if (usesFallbackTable) {
    await writeFallbackState(supabase, userId, (cur) => ({
      draft: null,
      batches: [
        {
          id: batchId,
          status: 'applied',
          applied_at: nowIso,
          created_rule_ids: createdRuleIds,
          transaction_snapshots: snapshots,
          applied_summary: appliedSummary,
        },
        ...cur.batches,
      ],
    }));
  } else {
    await supabase
      .from('auto_categorize_batches')
      .update({
        status: 'applied',
        applied_at: nowIso,
        created_rule_ids: createdRuleIds,
        transaction_snapshots: snapshots,
        applied_summary: appliedSummary,
        updated_at: nowIso,
      })
      .eq('id', batchId)
      .eq('user_id', userId);

    // Clear active draft after successful apply
    await supabase
      .from('auto_categorize_batches')
      .delete()
      .eq('user_id', userId)
      .eq('status', 'draft');
  }

  return {
    batch: appliedSummary,
    analysis: null,
  };
}

/**
 * Step 5: One-click Revert of an applied AI categorization batch.
 * Resets AI-categorized transactions back to Uncategorized (category_id = null),
 * deletes AI-suggested rules from that batch, and NEVER touches manually-categorized rows.
 */
export async function revertAutoCategorizeBatch(
  supabase: any,
  userId: string,
  batchId?: string
): Promise<{
  reverted_transactions: number;
  deleted_rules: number;
  preserved_manual: number;
}> {
  let batchRecord: any = null;
  let usesFallbackTable = false;

  try {
    let q = supabase
      .from('auto_categorize_batches')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'applied');
    if (batchId) {
      q = q.eq('id', batchId);
    } else {
      q = q.order('applied_at', { ascending: false }).limit(1);
    }
    const { data, error } = await q.maybeSingle();
    if (error && isMissingTableError(error)) {
      usesFallbackTable = true;
    } else {
      batchRecord = data;
    }
  } catch {
    usesFallbackTable = true;
  }

  if (usesFallbackTable) {
    const fb = await readFallbackState(supabase, userId);
    batchRecord = batchId
      ? fb.batches.find((b: any) => b.id === batchId && b.status === 'applied')
      : fb.batches.find((b: any) => b.status === 'applied');
  }

  if (!batchRecord) {
    throw new Error('No applied auto-categorization batch found to revert.');
  }

  const snapshots: StoredTransactionSnapshot[] = Array.isArray(batchRecord.transaction_snapshots)
    ? batchRecord.transaction_snapshots
    : [];
  const ruleIds: string[] = Array.isArray(batchRecord.created_rule_ids)
    ? batchRecord.created_rule_ids
    : [];

  const manualLockedIds = await getManualLockedTransactionIds(supabase, userId);
  const nowIso = new Date().toISOString();

  // Check current manual_category_locked / is_manual state of snapshot transactions
  const snapIds = snapshots.map((s) => s.transaction_id).filter(Boolean);
  const currentTxMap = new Map<string, any>();
  const CHUNK = 200;
  for (let i = 0; i < snapIds.length; i += CHUNK) {
    const slice = snapIds.slice(i, i + CHUNK);
    const { data: txRows } = await supabase
      .from('transactions')
      .select('id, is_manual, manual_category_locked, debit, credit')
      .eq('user_id', userId)
      .in('id', slice);
    for (const r of txRows || []) currentTxMap.set(r.id, r);
  }

  let revertedTransactions = 0;
  let preservedManual = 0;

  for (const snap of snapshots) {
    const curTx = currentTxMap.get(snap.transaction_id);
    if (!curTx) continue;
    if (curTx.is_manual || curTx.manual_category_locked || manualLockedIds.has(curTx.id)) {
      preservedManual++;
      continue;
    }

    const restoredType =
      snap.old_txn_type && snap.old_txn_type !== 'transfer'
        ? snap.old_txn_type
        : curTx.debit
        ? 'expense'
        : 'income';

    const baseRevert: Record<string, any> = {
      category_id: null,
      txn_type: restoredType,
      is_transfer: Boolean(snap.old_is_transfer),
      updated_at: nowIso,
    };
    const extRevert = usesFallbackTable
      ? baseRevert
      : { ...baseRevert, auto_category_batch_id: null };

    let { error: revErr } = await supabase
      .from('transactions')
      .update(extRevert)
      .eq('id', snap.transaction_id)
      .eq('user_id', userId);

    if (revErr && isMissingColumnError(revErr)) {
      const retry = await supabase
        .from('transactions')
        .update(baseRevert)
        .eq('id', snap.transaction_id)
        .eq('user_id', userId);
      revErr = retry.error;
    }

    if (!revErr) revertedTransactions++;
  }

  let deletedRules = 0;
  for (const rid of ruleIds) {
    try {
      await deleteRule(rid, supabase);
      deletedRules++;
    } catch {
      // ignore already-deleted rules
    }
  }

  if (usesFallbackTable) {
    await writeFallbackState(supabase, userId, (cur) => ({
      ...cur,
      batches: cur.batches.map((b: any) =>
        b.id === batchRecord.id
          ? { ...b, status: 'reverted', reverted_at: nowIso }
          : b
      ),
    }));
  } else {
    await supabase
      .from('auto_categorize_batches')
      .update({
        status: 'reverted',
        reverted_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', batchRecord.id)
      .eq('user_id', userId);
  }

  return {
    reverted_transactions: revertedTransactions,
    deleted_rules: deletedRules,
    preserved_manual: preservedManual,
  };
}

export interface StagedRowSuggestion {
  staged_id: string;
  merchant_key: string;
  display_name: string;
  category_id: string | null;
  category_name: AllowedCategoryName | null;
  source: 'rule' | 'ai' | 'manual' | null;
  confidence: number | null;
  is_transfer: boolean;
}

/**
 * Future Uploads Verify Screen:
 * Runs saved scoped rules FIRST (0 AI calls for matched merchants -> "Auto (Rule)" badge),
 * then calls Gemini ONLY once for remaining unmatched brand-new merchants ("Suggested (AI)" badge).
 */
export async function suggestCategoriesForStagedRows(params: {
  supabase: any;
  userId: string;
  accountId: string;
  rows: Array<{
    id: string;
    description: string;
    raw_description?: string | null;
    debit?: number | null;
    credit?: number | null;
    reference_number?: string | null;
  }>;
  profileName?: string;
}): Promise<{
  suggestions: StagedRowSuggestion[];
  categories: Category[];
  ai_calls_made: number;
  rule_matched_count: number;
  ai_suggested_count: number;
}> {
  const { supabase, userId, accountId, rows, profileName } = params;

  const [{ standardCategories, byName: catByName, byId: catById }, accounts, rules] =
    await Promise.all([
      ensureStandardCategories(supabase, userId),
      getAccounts(supabase),
      getRules(supabase),
    ]);

  const targetAccount = accounts.find((a) => a.id === accountId);
  const accountPurpose = String(targetAccount?.purpose || 'personal').toLowerCase();

  const suggestionsById = new Map<string, StagedRowSuggestion>();
  const unmatchedByKey = new Map<
    string,
    {
      merchant_key: string;
      display_name: string;
      direction: 'debit' | 'credit';
      avg_amount: number;
      count: number;
      total: number;
      row_ids: string[];
    }
  >();

  let ruleMatchedCount = 0;

  // 1. Run saved scoped rules FIRST before any AI call
  for (const row of rows) {
    const merchantKey = normalizeMerchantKey(row.description, row.raw_description);
    const displayName = formatCleanMerchantName(row.description, row.raw_description);
    const debitAmt = row.debit ? Number(row.debit) : 0;
    const creditAmt = row.credit ? Number(row.credit) : 0;
    const direction: 'debit' | 'credit' = debitAmt > 0 ? 'debit' : 'credit';

    const matchedRule = findFirstMatchingRule(rules, {
      description: row.description,
      raw_description: row.raw_description,
      reference_number: row.reference_number,
      debit: row.debit,
      credit: row.credit,
      txn_type: direction === 'debit' ? 'expense' : 'income',
      account_id: accountId,
      account_purpose: accountPurpose,
      merchant_key: merchantKey,
    });

    if (matchedRule && matchedRule.set_category) {
      const cat = catById.get(matchedRule.set_category);
      const allowedName = normalizeToAllowedCategory(cat?.name);
      const resolvedCat = catByName.get(allowedName) || cat || null;
      const meta = extractRuleScopeMetadata(matchedRule);
      const isTxfr =
        Boolean(meta.is_transfer_rule) ||
        matchedRule.set_txn_type === 'transfer' ||
        allowedName === 'Family Transfer';

      suggestionsById.set(row.id, {
        staged_id: row.id,
        merchant_key: merchantKey,
        display_name: displayName,
        category_id: resolvedCat?.id || matchedRule.set_category,
        category_name: allowedName,
        source: 'rule',
        confidence: 1,
        is_transfer: isTxfr,
      });
      ruleMatchedCount++;
    } else {
      const bucketKey = `${merchantKey}|${direction}`;
      const amt = debitAmt > 0 ? debitAmt : creditAmt;
      const cur = unmatchedByKey.get(bucketKey) || {
        merchant_key: merchantKey,
        display_name: displayName,
        direction,
        avg_amount: 0,
        count: 0,
        total: 0,
        row_ids: [],
      };
      cur.count += 1;
      cur.total += amt;
      cur.avg_amount = Math.round((cur.total / cur.count) * 100) / 100;
      cur.row_ids.push(row.id);
      unmatchedByKey.set(bucketKey, cur);
    }
  }

  // 2. Call AI ONLY for brand-new unmatched merchants (0 AI calls if all matched rules!)
  let aiCallsMade = 0;
  let aiSuggestedCount = 0;
  const unmatchedBuckets = Array.from(unmatchedByKey.values());

  if (unmatchedBuckets.length > 0) {
    const CHUNK_SIZE = 35;
    for (let i = 0; i < unmatchedBuckets.length; i += CHUNK_SIZE) {
      const chunk = unmatchedBuckets.slice(i, i + CHUNK_SIZE);
      const payload = chunk.map((b, idx) => ({
        idx,
        merchant: maskForAI(b.display_name, profileName) || 'Merchant',
        count: b.count,
        avg_amount: b.avg_amount,
        direction: b.direction,
        account_purpose: accountPurpose,
      }));

      const prompt = `Categorize these new Indian bank transaction merchants strictly into ONE of these 13 categories:
${ALLOWED_CATEGORIES.map((c, n) => `${n + 1}. ${c}`).join('\n')}

Return ONLY valid JSON array:
[
  { "idx": 0, "category": "<exact allowed category>", "confidence": 0.85, "is_transfer": false }
]

Merchants:
${JSON.stringify(payload)}`;

      aiCallsMade++;
      const aiResults = new Map<
        number,
        { category: AllowedCategoryName; confidence: number; is_transfer: boolean }
      >();

      try {
        const res = await callGeminiFlash(prompt, {
          responseMimeType: 'application/json',
        });
        if (!isAIError(res)) {
          const parsed = parseJsonArraySafe(res.text);
          for (const entry of parsed) {
            const idx = Number(entry?.idx);
            if (!Number.isInteger(idx) || idx < 0 || idx >= chunk.length) continue;
            const catName = normalizeToAllowedCategory(entry?.category);
            const conf =
              typeof entry?.confidence === 'number' && Number.isFinite(entry.confidence)
                ? Math.max(0, Math.min(1, entry.confidence))
                : 0.65;
            aiResults.set(idx, {
              category: catName,
              confidence: conf,
              is_transfer: Boolean(entry?.is_transfer) || catName === 'Family Transfer',
            });
          }
        }
      } catch (err) {
        console.warn('[verify-suggest] AI fallback notice:', err);
      }

      for (let idx = 0; idx < chunk.length; idx++) {
        const bucket = chunk[idx];
        const aiItem = aiResults.get(idx);
        const catName: AllowedCategoryName = aiItem ? aiItem.category : 'Other';
        const catObj = catByName.get(catName);
        const conf = aiItem ? aiItem.confidence : 0;
        const isTxfr = aiItem ? aiItem.is_transfer : false;

        for (const rowId of bucket.row_ids) {
          suggestionsById.set(rowId, {
            staged_id: rowId,
            merchant_key: bucket.merchant_key,
            display_name: bucket.display_name,
            category_id: catObj?.id || null,
            category_name: catName,
            source: 'ai',
            confidence: Math.round(conf * 100) / 100,
            is_transfer: isTxfr,
          });
          aiSuggestedCount++;
        }
      }
    }
  }

  return {
    suggestions: rows.map((r) => suggestionsById.get(r.id)!).filter(Boolean),
    categories: standardCategories,
    ai_calls_made: aiCallsMade,
    rule_matched_count: ruleMatchedCount,
    ai_suggested_count: aiSuggestedCount,
  };
}

/**
 * Quick-saves or updates a scoped rule when the user edits an AI suggestion
 * on the Verify screen and chooses "Yes" ("Apply to future transactions too?").
 */
export async function quickSaveMerchantRule(params: {
  supabase: any;
  userId: string;
  merchantName: string;
  categoryId: string;
  accountScope?: AccountScope;
  scopedAccountId?: string | null;
  isTransfer?: boolean;
}): Promise<TransactionRule> {
  const {
    supabase,
    userId,
    merchantName,
    categoryId,
    accountScope = 'all_accounts',
    scopedAccountId = null,
    isTransfer = false,
  } = params;

  const [{ byId }, existingRules] = await Promise.all([
    ensureStandardCategories(supabase, userId),
    getRules(supabase),
  ]);

  const catObj = byId.get(categoryId);
  const allowedName = normalizeToAllowedCategory(catObj?.name);
  const merchantKey = normalizeMerchantKey(merchantName);
  const displayName = formatCleanMerchantName(merchantName);
  const targetTxnType: 'expense' | 'income' | 'transfer' =
    isTransfer || allowedName === 'Family Transfer'
      ? 'transfer'
      : INCOME_CATEGORY_SET.has(allowedName)
      ? 'income'
      : 'expense';

  const existing = findEquivalentRule(
    existingRules,
    merchantKey,
    displayName,
    accountScope,
    accountScope === 'this_account' ? scopedAccountId : null
  );

  if (existing) {
    return updateRule(
      existing.id,
      {
        set_category: categoryId,
        set_txn_type: targetTxnType,
        account_scope: accountScope,
        scoped_account_id: accountScope === 'this_account' ? scopedAccountId : null,
        is_transfer_rule: targetTxnType === 'transfer',
      },
      supabase
    );
  }

  const nextPriority =
    existingRules.reduce((max, r) => Math.max(max, Number(r.priority || 0)), 0) + 10;

  return createRule(
    {
      name: `${displayName} (${accountScope.replace(/_/g, ' ')})`,
      priority: nextPriority,
      match_field: 'description',
      match_type: 'contains',
      match_value: displayName,
      set_category: categoryId,
      set_txn_type: targetTxnType,
      is_active: true,
      account_scope: accountScope,
      scoped_account_id: accountScope === 'this_account' ? scopedAccountId : null,
      merchant_key: merchantKey,
      is_ai_suggested: false,
      is_transfer_rule: targetTxnType === 'transfer',
    },
    supabase
  );
}
