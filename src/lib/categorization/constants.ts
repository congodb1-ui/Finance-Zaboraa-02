import type { Category } from '../../types/categories';

export const ALLOWED_CATEGORIES = [
  'Food & Groceries',
  'Pharmacy / Health',
  'Fuel / Petrol',
  'Transport / Vehicle',
  'Rent & Utilities',
  'Shopping',
  'Entertainment',
  'Business Expense',
  'Business Income',
  'Salary / Income',
  'Family Transfer',
  'Bank Charges',
  'Other',
] as const;

export type AllowedCategoryName = (typeof ALLOWED_CATEGORIES)[number];

export const ALLOWED_CATEGORY_SET = new Set<string>(ALLOWED_CATEGORIES);

export const INCOME_CATEGORY_SET = new Set<AllowedCategoryName>([
  'Business Income',
  'Salary / Income',
]);

export const ALLOWED_CATEGORY_DEFS: Array<{
  name: AllowedCategoryName;
  is_income: boolean;
  icon: string;
  color_index: number;
}> = [
  { name: 'Food & Groceries', is_income: false, icon: 'Utensils', color_index: 5 },
  { name: 'Pharmacy / Health', is_income: false, icon: 'HeartPulse', color_index: 7 },
  { name: 'Fuel / Petrol', is_income: false, icon: 'Fuel', color_index: 6 },
  { name: 'Transport / Vehicle', is_income: false, icon: 'Car', color_index: 1 },
  { name: 'Rent & Utilities', is_income: false, icon: 'Home', color_index: 2 },
  { name: 'Shopping', is_income: false, icon: 'ShoppingBag', color_index: 8 },
  { name: 'Entertainment', is_income: false, icon: 'Film', color_index: 9 },
  { name: 'Business Expense', is_income: false, icon: 'Briefcase', color_index: 0 },
  { name: 'Business Income', is_income: true, icon: 'Building2', color_index: 3 },
  { name: 'Salary / Income', is_income: true, icon: 'Wallet', color_index: 4 },
  { name: 'Family Transfer', is_income: false, icon: 'ArrowLeftRight', color_index: 8 },
  { name: 'Bank Charges', is_income: false, icon: 'AlertCircle', color_index: 6 },
  { name: 'Other', is_income: false, icon: 'MoreHorizontal', color_index: 0 },
];

const CATEGORY_ALIAS_MAP: Record<string, AllowedCategoryName> = {
  'food & groceries': 'Food & Groceries',
  'food and groceries': 'Food & Groceries',
  'food & dining': 'Food & Groceries',
  groceries: 'Food & Groceries',
  food: 'Food & Groceries',
  dining: 'Food & Groceries',
  'pharmacy / health': 'Pharmacy / Health',
  'medical & health': 'Pharmacy / Health',
  pharmacy: 'Pharmacy / Health',
  health: 'Pharmacy / Health',
  medical: 'Pharmacy / Health',
  'fuel / petrol': 'Fuel / Petrol',
  fuel: 'Fuel / Petrol',
  petrol: 'Fuel / Petrol',
  'transport / vehicle': 'Transport / Vehicle',
  transport: 'Transport / Vehicle',
  travel: 'Transport / Vehicle',
  'travel & commute': 'Transport / Vehicle',
  vehicle: 'Transport / Vehicle',
  'rent & utilities': 'Rent & Utilities',
  'rent & coworking': 'Rent & Utilities',
  'rent / emi': 'Rent & Utilities',
  utilities: 'Rent & Utilities',
  'utilities & telecom': 'Rent & Utilities',
  rent: 'Rent & Utilities',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  subscriptions: 'Entertainment',
  'business expense': 'Business Expense',
  'cloud & saas subscriptions': 'Business Expense',
  'software & cloud': 'Business Expense',
  'business income': 'Business Income',
  'consulting & retainers': 'Business Income',
  'export services income': 'Business Income',
  'freelance / consulting': 'Business Income',
  'salary / income': 'Salary / Income',
  salary: 'Salary / Income',
  'other income': 'Salary / Income',
  'interest & dividends': 'Salary / Income',
  'family transfer': 'Family Transfer',
  'self transfer': 'Family Transfer',
  transfer: 'Family Transfer',
  'bank charges': 'Bank Charges',
  'fees & charges': 'Bank Charges',
  charges: 'Bank Charges',
  other: 'Other',
  miscellaneous: 'Other',
};

/**
 * Strictly maps a raw category label into one of the 13 allowed categories.
 * Never returns an arbitrary/invented category name.
 */
export function normalizeToAllowedCategory(rawName?: string | null): AllowedCategoryName {
  if (!rawName || typeof rawName !== 'string') return 'Other';
  const trimmed = rawName.trim();
  if (ALLOWED_CATEGORY_SET.has(trimmed)) {
    return trimmed as AllowedCategoryName;
  }
  const lower = trimmed.toLowerCase();
  if (CATEGORY_ALIAS_MAP[lower]) {
    return CATEGORY_ALIAS_MAP[lower];
  }
  for (const allowed of ALLOWED_CATEGORIES) {
    if (allowed.toLowerCase() === lower) {
      return allowed;
    }
  }
  return 'Other';
}

export function isAllowedCategoryName(name?: string | null): name is AllowedCategoryName {
  return Boolean(name && ALLOWED_CATEGORY_SET.has(name.trim()));
}

/**
 * Ensures all 13 canonical categories exist for the user in `categories`,
 * returning lookup maps and the ordered canonical Category list.
 */
export async function ensureStandardCategories(
  supabase: any,
  userId: string
): Promise<{
  categories: Category[];
  standardCategories: Category[];
  byName: Map<AllowedCategoryName, Category>;
  byId: Map<string, Category>;
}> {
  const { data: existingRows, error } = await supabase
    .from('categories')
    .select('*')
    .or(`user_id.eq.${userId},is_system.eq.true`)
    .order('is_income', { ascending: false })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch categories: ${error.message}`);
  }

  const allCats: Category[] = [...(existingRows || [])];
  const existingByLowerName = new Map<string, Category>();
  for (const cat of allCats) {
    const key = String(cat.name || '').trim().toLowerCase();
    // Prefer user's own category row if duplicates exist
    const cur = existingByLowerName.get(key);
    if (!cur || cat.user_id === userId) {
      existingByLowerName.set(key, cat);
    }
  }

  const missingDefs = ALLOWED_CATEGORY_DEFS.filter(
    (def) => !existingByLowerName.has(def.name.toLowerCase())
  );

  if (missingDefs.length > 0) {
    const toInsert = missingDefs.map((def) => ({
      user_id: userId,
      name: def.name,
      icon: def.icon,
      color_index: def.color_index,
      is_income: def.is_income,
      is_system: false,
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from('categories')
      .insert(toInsert)
      .select('*');

    if (insertErr) {
      console.warn('[auto-categorize] Category seed notice:', insertErr.message);
    } else if (Array.isArray(inserted)) {
      for (const cat of inserted) {
        allCats.push(cat);
        existingByLowerName.set(String(cat.name || '').trim().toLowerCase(), cat);
      }
    }
  }

  const byName = new Map<AllowedCategoryName, Category>();
  const standardCategories: Category[] = [];
  for (const def of ALLOWED_CATEGORY_DEFS) {
    const found = existingByLowerName.get(def.name.toLowerCase());
    if (found) {
      byName.set(def.name, found);
      standardCategories.push(found);
    }
  }

  const byId = new Map<string, Category>();
  for (const cat of allCats) {
    byId.set(cat.id, cat);
  }

  return {
    categories: allCats,
    standardCategories,
    byName,
    byId,
  };
}
