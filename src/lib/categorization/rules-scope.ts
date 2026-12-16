import type { AccountScope, TransactionRule } from '../../types/transactions';

const SCOPE_PREFIX = '__scope:';
const ACCT_PREFIX = '__acct:';
const MKEY_PREFIX = '__mkey:';
const BATCH_PREFIX = '__batch:';
const AIGEN_TOKEN = '__aigen';
const TXFR_TOKEN = '__txfr';

export interface RuleScopeMetadata {
  account_scope: AccountScope;
  scoped_account_id: string | null;
  merchant_key: string | null;
  is_ai_suggested: boolean;
  batch_id: string | null;
  is_transfer_rule: boolean;
}

export function isInternalRuleTag(tag: string): boolean {
  return (
    tag.startsWith(SCOPE_PREFIX) ||
    tag.startsWith(ACCT_PREFIX) ||
    tag.startsWith(MKEY_PREFIX) ||
    tag.startsWith(BATCH_PREFIX) ||
    tag === AIGEN_TOKEN ||
    tag === TXFR_TOKEN
  );
}

export function stripInternalRuleTags(tags?: string[] | null): string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((t) => typeof t === 'string' && !isInternalRuleTag(t));
}

export function extractRuleScopeMetadata(rule: Partial<TransactionRule>): RuleScopeMetadata {
  const tags = Array.isArray(rule.set_tags) ? rule.set_tags : [];

  let scope: AccountScope = rule.account_scope || 'all_accounts';
  let scopedAccountId: string | null = rule.scoped_account_id || null;
  let merchantKey: string | null = rule.merchant_key || null;
  let isAiSuggested = Boolean(rule.is_ai_suggested);
  let batchId: string | null = rule.batch_id || null;
  let isTransferRule = Boolean(rule.is_transfer_rule) || rule.set_txn_type === 'transfer';

  for (const tag of tags) {
    if (typeof tag !== 'string') continue;
    if (tag.startsWith(SCOPE_PREFIX) && !rule.account_scope) {
      const val = tag.slice(SCOPE_PREFIX.length);
      if (
        val === 'all_accounts' ||
        val === 'this_account' ||
        val === 'personal_only' ||
        val === 'business_only'
      ) {
        scope = val;
      }
    } else if (tag.startsWith(ACCT_PREFIX) && !scopedAccountId) {
      scopedAccountId = tag.slice(ACCT_PREFIX.length) || null;
    } else if (tag.startsWith(MKEY_PREFIX) && !merchantKey) {
      merchantKey = tag.slice(MKEY_PREFIX.length) || null;
    } else if (tag.startsWith(BATCH_PREFIX) && !batchId) {
      batchId = tag.slice(BATCH_PREFIX.length) || null;
    } else if (tag === AIGEN_TOKEN) {
      isAiSuggested = true;
    } else if (tag === TXFR_TOKEN) {
      isTransferRule = true;
    }
  }

  return {
    account_scope: scope,
    scoped_account_id: scopedAccountId,
    merchant_key: merchantKey,
    is_ai_suggested: isAiSuggested,
    batch_id: batchId,
    is_transfer_rule: isTransferRule,
  };
}

export function encodeRuleScopeIntoTags(
  visibleTags: string[] | null | undefined,
  meta: Partial<RuleScopeMetadata>
): string[] | null {
  const clean = stripInternalRuleTags(visibleTags);
  if (meta.account_scope && meta.account_scope !== 'all_accounts') {
    clean.push(`${SCOPE_PREFIX}${meta.account_scope}`);
  }
  if (meta.scoped_account_id) {
    clean.push(`${ACCT_PREFIX}${meta.scoped_account_id}`);
  }
  if (meta.merchant_key) {
    clean.push(`${MKEY_PREFIX}${meta.merchant_key}`);
  }
  if (meta.batch_id) {
    clean.push(`${BATCH_PREFIX}${meta.batch_id}`);
  }
  if (meta.is_ai_suggested) {
    clean.push(AIGEN_TOKEN);
  }
  if (meta.is_transfer_rule) {
    clean.push(TXFR_TOKEN);
  }
  return clean.length > 0 ? clean : null;
}

export function hydrateRuleWithScope(rule: TransactionRule): TransactionRule {
  const meta = extractRuleScopeMetadata(rule);
  return {
    ...rule,
    account_scope: meta.account_scope,
    scoped_account_id: meta.scoped_account_id,
    merchant_key: meta.merchant_key,
    is_ai_suggested: meta.is_ai_suggested,
    batch_id: meta.batch_id,
    is_transfer_rule: meta.is_transfer_rule,
    set_tags: stripInternalRuleTags(rule.set_tags),
  };
}

export function formatAccountScopeLabel(scope?: AccountScope): string {
  switch (scope) {
    case 'this_account':
      return 'This Account Only';
    case 'personal_only':
      return 'Personal Only';
    case 'business_only':
      return 'Business Only';
    case 'all_accounts':
    default:
      return 'All Accounts';
  }
}
