export function formatPortfolioINR(
  amount: number | null | undefined,
  options?: { decimals?: number; showSign?: boolean }
): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const isNeg = safe < 0;
  const absVal = Math.abs(safe);
  const hasPaise = Math.abs(absVal - Math.round(absVal)) >= 0.005;
  const decimals = options?.decimals !== undefined ? options.decimals : hasPaise ? 2 : 0;

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absVal);

  const prefix = isNeg ? '-₹' : options?.showSign && safe > 0 ? '+₹' : '₹';
  return `${prefix}${formatted}`;
}

export function formatPortfolioUSD(
  amount: number | null | undefined,
  options?: { decimals?: number; showSign?: boolean }
): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const isNeg = safe < 0;
  const absVal = Math.abs(safe);
  const decimals = options?.decimals ?? 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absVal);

  const prefix = isNeg ? '-$' : options?.showSign && safe > 0 ? '+$' : '$';
  return `${prefix}${formatted}`;
}

export function formatGrams(grams: number | null | undefined): string {
  const safe = Number.isFinite(Number(grams)) ? Number(grams) : 0;
  return `${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 3,
  }).format(safe)} g`;
}

export function makePortfolioId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function escapeCsvField(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const PORTFOLIO_CHART_COLORS = [
  '#4F46E5',
  '#0EA5E9',
  '#14B8A6',
  '#16A34A',
  '#D97706',
  '#F97316',
  '#A855F7',
  '#EC4899',
];
