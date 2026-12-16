import type { Account } from '../../types/accounts';
import type { Transaction, TransactionRule } from '../../types/transactions';
import { findFirstMatchingRule } from '../rules-engine';

export type TransactionCadence = 'daily' | 'weekly' | 'monthly' | 'occasional' | 'one-time';
export type TransactionDirection = 'debit' | 'credit';

export interface MerchantAccountSummary {
  account_id: string;
  account_name: string;
  purpose: 'personal' | 'business' | 'family' | string;
  count: number;
  total_amount: number;
}

export interface MerchantGroup {
  merchant_key: string;
  display_name: string;
  direction: TransactionDirection;
  count: number;
  total_amount: number;
  avg_amount: number;
  min_amount: number;
  max_amount: number;
  cadence: TransactionCadence;
  account_ids: string[];
  account_summaries: MerchantAccountSummary[];
  account_purposes: string[];
  has_personal: boolean;
  has_business: boolean;
  is_person_name: boolean;
  is_self_transfer_candidate: boolean;
  existing_matched_rule_id: string | null;
  existing_rule_category_id: string | null;
  sample_dates: string[];
  transaction_ids: string[];
}

const UPPERCASE_ACRONYMS = new Set([
  'MSEDCL',
  'HDFC',
  'ICICI',
  'SBI',
  'IDFC',
  'KOTAK',
  'BOM',
  'ATM',
  'POS',
  'UPI',
  'IMPS',
  'NEFT',
  'RTGS',
  'AWS',
  'GCP',
  'SMS',
  'GST',
  'TDS',
  'EMI',
  'LIC',
  'IRCTC',
  'HPCL',
  'BPCL',
  'IOCL',
  'LLP',
  'PVT',
  'LTD',
]);

const MERCHANT_BUSINESS_KEYWORDS = new Set([
  'chemist',
  'pharmacy',
  'medical',
  'medicals',
  'medicos',
  'medplus',
  'apollo',
  'hospital',
  'clinic',
  'diagnostics',
  'diagnostic',
  'lab',
  'labs',
  'healthcare',
  'market',
  'supermarket',
  'super',
  'mart',
  'kirana',
  'groceries',
  'grocery',
  'bakery',
  'bakers',
  'store',
  'stores',
  'general',
  'provision',
  'dairy',
  'sweets',
  'mithai',
  'petroleum',
  'petrol',
  'fuel',
  'diesel',
  'pump',
  'service',
  'services',
  'hpcl',
  'bpcl',
  'iocl',
  'indian',
  'oil',
  'motors',
  'motor',
  'motorwala',
  'auto',
  'garage',
  'enterprise',
  'enterprises',
  'traders',
  'trading',
  'jewellers',
  'jewels',
  'catering',
  'caterers',
  'biryani',
  'hotel',
  'hotels',
  'restaurant',
  'restaurants',
  'cafe',
  'kitchen',
  'foods',
  'food',
  'tea',
  'coffee',
  'decorators',
  'telecom',
  'airtel',
  'jio',
  'vodafone',
  'bsnl',
  'msedcl',
  'mahavitaran',
  'mahagenco',
  'gas',
  'electricity',
  'power',
  'broadband',
  'fiber',
  'cloud',
  'software',
  'systems',
  'solutions',
  'technologies',
  'technology',
  'tech',
  'infotech',
  'consultancy',
  'consulting',
  'digital',
  'media',
  'pvt',
  'ltd',
  'llp',
  'inc',
  'corp',
  'limited',
  'private',
  'udemy',
  'coursera',
  'google',
  'apple',
  'microsoft',
  'amazon',
  'flipkart',
  'myntra',
  'ajio',
  'nykaa',
  'swiggy',
  'zomato',
  'uber',
  'ola',
  'rapido',
  'blinkit',
  'zepto',
  'instamart',
  'bigbasket',
  'dmart',
  'reliance',
  'tata',
  'bajaj',
  'hdfc',
  'icici',
  'kotak',
  'sbi',
  'axis',
  'idfc',
  'bank',
  'charges',
  'charge',
  'fee',
  'fees',
  'interest',
  'penalty',
  'gst',
  'tax',
  'insurance',
  'lic',
  'school',
  'college',
  'academy',
  'institute',
  'university',
  'studio',
  'travels',
  'tours',
  'holidays',
  'airlines',
  'indigo',
  'airindia',
  'vistara',
  'irctc',
  'railway',
  'bookmyshow',
  'pvr',
  'inox',
  'netflix',
  'spotify',
  'youtube',
  'hotstar',
  'prime',
  'house',
  'palace',
  'agency',
  'agencies',
  'works',
  'prints',
  'printers',
  'hardware',
  'electronics',
  'appliances',
  'furniture',
  'textiles',
  'garments',
  'fashion',
  'salon',
  'spa',
  'gym',
  'fitness',
  'courier',
  'logistics',
  'transport',
  'cargo',
  'express',
  'delhivery',
  'bluedart',
  'fastag',
  'parking',
  'toll',
  'society',
  'maintenance',
  'rent',
  'housing',
  'association',
  'club',
  'trust',
  'foundation',
  'mall',
  'plaza',
  'center',
  'centre',
  'emporium',
  'collection',
  'collections',
  'optical',
  'opticals',
  'dental',
  'care',
  'mobiles',
  'mobile',
  'communications',
  'india',
  'bharat',
  'paytm',
  'bharatpe',
  'phonepe',
  'razorpay',
  'cashfree',
  'stripe',
  'zoho',
  'github',
  'vercel',
  'openai',
  'anthropic',
  'figma',
  'adobe',
  'canva',
  'notion',
  'slack',
  'zoom',
]);

/**
 * Normalizes a transaction description (and optional raw narration) into a clean
 * canonical merchant key so variants like:
 * - "RELIEF CHEMIST"
 * - "UPI-RELIEF CHEMIST-PAYTMQR281005050101..."
 * - "Relief Chemist"
 * all collapse to the exact same key: "relief chemist".
 */
export function normalizeMerchantKey(
  description?: string | null,
  rawDescription?: string | null
): string {
  const source = (description || '').trim() || extractFallbackFromRaw(rawDescription);
  if (!source) return 'unknown merchant';

  let s = source.trim();

  // Strip JSON wrapper if someone passed raw JSON description
  if (s.startsWith('{') && s.endsWith('}')) {
    s = extractFallbackFromRaw(s) || s;
  }

  // Normalize slashes/pipes to dashes before segment cleanup
  s = s.replace(/[|]/g, '-');

  // Remove leading Indian banking prefixes (UPI-, UPI/, IMPS-, NEFT-, RTGS-, BIL/, POS-, etc.)
  s = s.replace(
    /^(?:UPI|IMPS|NEFT|RTGS|ACH|NACH|ECS|POS|ATW|ATM|BIL|INB|MMT|MB)[-\s/:]+/i,
    ''
  );

  // Strip embedded UPI VPAs / handles and PAYTMQR / GPAY / BHARATPE suffixes
  s = s.replace(/[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+/g, ' ');
  s = s.replace(/[-_\s]+(?:paytmqr[a-z0-9]*|paytmq[a-z0-9]*|gpay[-\s]*\d*|bharatpe[a-z0-9.-]*|okbizaxis|okaxis|okicici|okhdfcbank|oksbi)\b/gi, ' ');
  s = s.replace(/\b(?:sent using paytm|sent from paytm|pay to bharatpe me|paid via gpay|paid via phonepe|upi payment|upi)\b/gi, ' ');

  // Strip trailing bank/location/reference fragments
  s = s.replace(/[-_\s]+(?:addresscity\s*state|na)\b/gi, ' ');
  s = s.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, ' '); // IFSC
  s = s.replace(/\b\d{6,}\b/g, ' '); // UTRs, mobile numbers, long ref ids

  // Replace punctuation with spaces and collapse whitespace
  s = s
    .toLowerCase()
    .replace(/[^a-z0-9\s&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip trailing isolated numbers/single junk letters left from UPI suffixes (e.g., "adizaffarsayyed727 6")
  s = s.replace(/\s+\d{1,3}$/g, '').trim();

  return s || 'unknown merchant';
}

function extractFallbackFromRaw(rawDescription?: string | null): string {
  if (!rawDescription) return '';
  const trimmed = rawDescription.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        const cand =
          parsed['Raw Narration'] ||
          parsed['Narration'] ||
          parsed['Description'] ||
          parsed['Particulars'] ||
          parsed['Remarks'] ||
          '';
        if (typeof cand === 'string' && cand.trim()) return cand.trim();
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return trimmed;
}

/**
 * Formats a clean human-readable merchant display name from a raw description or normalized key.
 */
export function formatCleanMerchantName(
  description?: string | null,
  rawDescription?: string | null
): string {
  const key = normalizeMerchantKey(description, rawDescription);
  if (!key || key === 'unknown merchant') {
    return (description || '').trim() || 'Unknown Merchant';
  }
  return key
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase();
      if (UPPERCASE_ACRONYMS.has(upper)) return upper;
      if (word === '&') return '&';
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Computes spending cadence from sorted transaction dates (ISO YYYY-MM-DD).
 */
export function computeCadence(dates: string[]): TransactionCadence {
  const uniqueDates = Array.from(new Set(dates.filter(Boolean))).sort();
  if (uniqueDates.length <= 1) return 'one-time';

  const timestamps = uniqueDates
    .map((d) => new Date(`${d}T00:00:00Z`).getTime())
    .filter((t) => Number.isFinite(t));

  if (timestamps.length <= 1) return 'one-time';

  const gaps: number[] = [];
  for (let i = 1; i < timestamps.length; i++) {
    const days = (timestamps[i] - timestamps[i - 1]) / (1000 * 60 * 60 * 24);
    if (days >= 0) gaps.push(days);
  }
  if (gaps.length === 0) return 'one-time';

  const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (avgGap <= 2.5) return 'daily';
  if (avgGap <= 10.5) return 'weekly';
  if (avgGap <= 45) return 'monthly';
  return 'occasional';
}

/**
 * Deterministic check: does this merchant name look like an individual / person
 * rather than a shop, service, utility, or company?
 * Person names must NEVER be auto-assigned by AI without human decision.
 */
export function isLikelyPersonName(
  displayName: string,
  _rawDescriptions?: string[]
): boolean {
  const clean = (displayName || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return false;

  const words = clean.split(' ').filter(Boolean);
  // If any word is a known business/merchant/brand/utility marker, it is NOT a plain person name
  if (words.some((w) => MERCHANT_BUSINESS_KEYWORDS.has(w))) {
    return false;
  }

  // Personal names in Indian bank narrations typically appear as 2 to 4 pure alphabetic words
  // (e.g., "NASEEMUSSAHAR SAJID PERWEZ ANSARI", "SALIM GAFFAR SAYYED", "WASIM SALIM SAYYED")
  if (words.length >= 2 && words.length <= 4) {
    const allAlphaNames = words.every((w) => /^[a-z]{2,20}$/.test(w));
    if (allAlphaNames) {
      return true;
    }
  }

  return false;
}

/**
 * Detects whether a transaction/merchant looks like an internal/self/family transfer
 * (e.g. "Wasim Saving", own account last4, "Self Transfer").
 */
export function isSelfOrFamilyTransferCandidate(
  displayName: string,
  rawDescriptions: string[],
  accounts: Account[],
  ownerName?: string
): boolean {
  const combined = `${displayName} ${rawDescriptions.join(' ')}`.toLowerCase();

  if (
    /\b(self\s*transfer|own\s*account|internal\s*transfer|wasim\s*saving|saving\s*account|savings\s*trf|trf\s*to\s*self)\b/i.test(
      combined
    )
  ) {
    return true;
  }

  // Check account holder names + savings/transfer hint or account last4 match
  for (const acc of accounts) {
    if (acc.account_number_last4 && combined.includes(acc.account_number_last4.toLowerCase())) {
      return true;
    }
    const holder = (acc.account_holder_name || '').trim().toLowerCase();
    if (holder && combined.includes(holder)) {
      return true;
    }
  }

  if (ownerName && ownerName.trim().length > 3) {
    const ownerLower = ownerName.trim().toLowerCase();
    if (combined.includes(ownerLower)) {
      return true;
    }
  }

  return false;
}

/**
 * Groups eligible (non-manually-locked) transactions by normalized merchant key + direction,
 * computes statistics, detects personal/mixed-account/transfer signals, and sorts
 * highest total spend descending.
 */
export function groupTransactionsByMerchant(params: {
  transactions: Transaction[];
  accounts: Account[];
  rules: TransactionRule[];
  manualLockedTxIds: Set<string>;
  ownerName?: string;
}): {
  merchants: MerchantGroup[];
  totalTransactions: number;
  eligibleTransactions: number;
  manualProtectedCount: number;
  uncategorizedCount: number;
} {
  const { transactions, accounts, rules, manualLockedTxIds, ownerName } = params;
  const accountMap = new Map<string, Account>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc);
  }

  let manualProtectedCount = 0;
  let eligibleTransactions = 0;
  let uncategorizedCount = 0;

  interface MutableBucket {
    merchant_key: string;
    nameCounts: Map<string, number>;
    direction: TransactionDirection;
    amounts: number[];
    dates: string[];
    rawDescriptions: string[];
    accountStats: Map<string, MerchantAccountSummary>;
    transaction_ids: string[];
    matchedRuleIds: Map<string, number>;
  }

  const buckets = new Map<string, MutableBucket>();

  for (const tx of transactions) {
    if (!tx.category_id) uncategorizedCount++;

    const isManualLocked =
      Boolean(tx.is_manual) ||
      Boolean(tx.manual_category_locked) ||
      manualLockedTxIds.has(tx.id);

    if (isManualLocked) {
      manualProtectedCount++;
      continue;
    }

    const debitAmt = tx.debit !== null && tx.debit !== undefined ? Number(tx.debit) : 0;
    const creditAmt = tx.credit !== null && tx.credit !== undefined ? Number(tx.credit) : 0;
    const amount = debitAmt > 0 ? debitAmt : creditAmt;
    if (amount <= 0) continue;

    eligibleTransactions++;

    const direction: TransactionDirection = debitAmt > 0 ? 'debit' : 'credit';
    const merchantKey = normalizeMerchantKey(tx.description, tx.raw_description);
    const bucketKey = `${merchantKey}|${direction}`;
    const cleanName = formatCleanMerchantName(tx.description, tx.raw_description);

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        merchant_key: merchantKey,
        nameCounts: new Map(),
        direction,
        amounts: [],
        dates: [],
        rawDescriptions: [],
        accountStats: new Map(),
        transaction_ids: [],
        matchedRuleIds: new Map(),
      };
      buckets.set(bucketKey, bucket);
    }

    bucket.nameCounts.set(cleanName, (bucket.nameCounts.get(cleanName) || 0) + 1);
    bucket.amounts.push(amount);
    if (tx.txn_date) bucket.dates.push(tx.txn_date);
    if (tx.raw_description && bucket.rawDescriptions.length < 10) {
      bucket.rawDescriptions.push(tx.raw_description);
    }
    bucket.transaction_ids.push(tx.id);

    const acc = accountMap.get(tx.account_id);
    const accPurpose = (acc?.purpose || 'personal').toLowerCase();
    const accName = acc?.name || tx.account?.name || 'Account';
    const prevAcc = bucket.accountStats.get(tx.account_id) || {
      account_id: tx.account_id,
      account_name: accName,
      purpose: accPurpose,
      count: 0,
      total_amount: 0,
    };
    prevAcc.count += 1;
    prevAcc.total_amount = Math.round((prevAcc.total_amount + amount) * 100) / 100;
    bucket.accountStats.set(tx.account_id, prevAcc);

    const matchedRule = findFirstMatchingRule(rules, {
      description: tx.description,
      reference_number: tx.reference_number,
      debit: tx.debit,
      credit: tx.credit,
      txn_type: tx.txn_type,
      account_id: tx.account_id,
      account_purpose: accPurpose,
      merchant_key: merchantKey,
    });
    if (matchedRule) {
      bucket.matchedRuleIds.set(
        matchedRule.id,
        (bucket.matchedRuleIds.get(matchedRule.id) || 0) + 1
      );
    }
  }

  const ruleById = new Map<string, TransactionRule>();
  for (const r of rules) ruleById.set(r.id, r);

  const merchants: MerchantGroup[] = [];

  for (const bucket of buckets.values()) {
    // Pick most common clean display name
    let displayName = bucket.merchant_key;
    let bestCount = -1;
    for (const [name, cnt] of bucket.nameCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        displayName = name;
      }
    }

    const totalAmount =
      Math.round(bucket.amounts.reduce((s, v) => s + v, 0) * 100) / 100;
    const count = bucket.amounts.length;
    const avgAmount = Math.round((totalAmount / Math.max(1, count)) * 100) / 100;
    const minAmount = Math.min(...bucket.amounts);
    const maxAmount = Math.max(...bucket.amounts);
    const cadence = computeCadence(bucket.dates);

    const accountSummaries = Array.from(bucket.accountStats.values()).sort(
      (a, b) => b.total_amount - a.total_amount
    );
    const accountIds = accountSummaries.map((a) => a.account_id);
    const accountPurposes = Array.from(
      new Set(accountSummaries.map((a) => a.purpose.toLowerCase()))
    );
    const hasPersonal = accountPurposes.includes('personal') || accountPurposes.includes('family');
    const hasBusiness = accountPurposes.includes('business');

    const isPerson = isLikelyPersonName(displayName, bucket.rawDescriptions);
    const isSelfTxfr = isSelfOrFamilyTransferCandidate(
      displayName,
      bucket.rawDescriptions,
      accounts,
      ownerName
    );

    let topMatchedRuleId: string | null = null;
    let topRuleHits = -1;
    for (const [rid, hits] of bucket.matchedRuleIds.entries()) {
      if (hits > topRuleHits) {
        topRuleHits = hits;
        topMatchedRuleId = rid;
      }
    }
    const matchedRule = topMatchedRuleId ? ruleById.get(topMatchedRuleId) : null;

    merchants.push({
      merchant_key: bucket.merchant_key,
      display_name: displayName,
      direction: bucket.direction,
      count,
      total_amount: totalAmount,
      avg_amount: avgAmount,
      min_amount: minAmount,
      max_amount: maxAmount,
      cadence,
      account_ids: accountIds,
      account_summaries: accountSummaries,
      account_purposes: accountPurposes,
      has_personal: hasPersonal,
      has_business: hasBusiness,
      is_person_name: isPerson,
      is_self_transfer_candidate: isSelfTxfr,
      existing_matched_rule_id: matchedRule?.id || null,
      existing_rule_category_id: matchedRule?.set_category || null,
      sample_dates: Array.from(new Set(bucket.dates)).sort().slice(-3),
      transaction_ids: bucket.transaction_ids,
    });
  }

  // Sort strictly highest total spend descending
  merchants.sort((a, b) => b.total_amount - a.total_amount);

  return {
    merchants,
    totalTransactions: transactions.length,
    eligibleTransactions,
    manualProtectedCount,
    uncategorizedCount,
  };
}
