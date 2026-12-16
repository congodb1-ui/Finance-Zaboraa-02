import { describe, it, expect } from 'vitest';
import { buildV35PortfolioState } from '../../src/lib/portfolio/v35-seed';
import {
  computePortfolioSummary,
  computeAssetTotals,
  computeRealEstateBreakdown,
} from '../../src/lib/portfolio/calculations';

describe('Zaboraa Wealth & Income Portfolio V3.5 Reconciliation', () => {
  it('computes exact V3.5 baseline numbers without rounding drift or PAN leakage', () => {
    const state = buildV35PortfolioState();
    const summary = computePortfolioSummary(state);

    // 1. Bank Income = Rs 3,12,13,952.58 across 85 baseline receipts
    expect(state.receipts).toHaveLength(85);
    expect(summary.totalBankIncome).toBe(31213952.58);
    expect(summary.openingSaving).toBe(1600000);
    expect(summary.totalFundsAvailable).toBe(32813952.58);

    // 2. Expected pipeline isolated from Bank Income
    expect(summary.totalExpectedPending).toBe(5080000);
    expect(summary.projectedTotalIfExpectedReceived).toBe(36293952.58);

    // 3. Saved Bank balances & reserves
    expect(summary.totalSavedBank).toBe(2462641.02);
    expect(summary.totalMinimumBankReserve).toBe(100000);

    // 4. Assets: Jeweller 54,74,879 + B-401 1,17,58,100 + C-1104 paid 14,50,000 + GLC 29,46,800 + Jupiter 1,13,000
    expect(summary.assetsByType.jewellery).toBe(5474879);
    expect(summary.assetsByType.realEstate).toBe(13208100);
    expect(summary.assetsByType.vehicles).toBe(3059800);
    expect(summary.totalAssetsPaid).toBe(21742779);
    expect(summary.loansReceivable).toBe(100000);

    // C-1104 contract & agreed balance due
    const c1104 = state.assets.find((a) => a.id === 'ASSET-FLAT-C1104');
    expect(c1104).toBeDefined();
    expect(computeAssetTotals(c1104!)).toEqual({
      totalContractValue: 8850000,
      paidAmount: 1450000,
      balanceDue: 7250000,
    });

    // Zero PAN strings in MPK Gems customer names
    const mpk = state.assets.find((a) => a.id === 'ASSET-JEWELLER-MPK');
    expect(mpk).toBeDefined();
    for (const item of mpk!.lineItems) {
      expect(item.payeeOrCustomer || '').not.toMatch(/[A-Z]{5}[0-9]{4}[A-Z]/);
    }

    // 5. Trading Net Loss counted ONCE (-14,44,752)
    expect(summary.tradingNetPnl).toBe(-1444752);

    // 6. Donation owed (5% 2023-24, 10% 2025+)
    expect(summary.donation.distributed).toBe(767734);
    expect(summary.donation.keptAside).toBe(90000);
    expect(summary.donation.lostMcx).toBe(1555500);
    expect(summary.donation.totalOwed).toBe(2473032.7);

    // 7. Living Residual exact calculation
    expect(summary.livingRemaining).toBe(5941046.56);
  });

  it('recalculates Income, Donation Owed, and Living when a receipt is added and Expected is converted', () => {
    const state = buildV35PortfolioState();
    const baseSummary = computePortfolioSummary(state);

    // Adding an expected project does NOT alter Bank Income
    state.expectedPayments.push({
      id: 'EXP-TEST',
      company: 'Test Client',
      projectName: 'Future Milestone',
      expectedAmount: 500000,
      statusLabel: 'Expected',
      targetBank: 'HDFC Saving',
      status: 'expected',
    });
    const afterExpectedAdd = computePortfolioSummary(state);
    expect(afterExpectedAdd.totalBankIncome).toBe(baseSummary.totalBankIncome);
    expect(afterExpectedAdd.totalExpectedPending).toBe(baseSummary.totalExpectedPending + 500000);

    // Converting or adding a real bank receipt in 2026 updates Bank Income, Donation (+10%), and Living (+100%)
    state.receipts.push({
      id: 'R-NEW-1',
      date: '15/12/2026',
      year: 2026,
      monthLabel: 'Dec 2026',
      company: 'Test Client',
      clientGroup: 'Test Client',
      bankAccount: 'Wasim — HDFC Saving',
      amount: 100000,
      ref: 'UTR123',
      invoice: 'INV-NEW',
      category: 'Contract',
      source: 'manual',
    });
    const afterReceipt = computePortfolioSummary(state);
    expect(afterReceipt.totalBankIncome).toBe(Math.round((baseSummary.totalBankIncome + 100000) * 100) / 100);
    expect(afterReceipt.donation.totalOwed).toBe(Math.round((baseSummary.donation.totalOwed + 10000) * 100) / 100);
    expect(afterReceipt.livingRemaining).toBe(Math.round((baseSummary.livingRemaining + 100000) * 100) / 100);
  });

  it('recalculates C-1104 paid capital, balance due, and Living when a new installment is added', () => {
    const state = buildV35PortfolioState();
    const baseSummary = computePortfolioSummary(state);

    const c1104 = state.assets.find((a) => a.id === 'ASSET-FLAT-C1104')!;
    c1104.lineItems.push({
      id: 'C1104-3',
      group: 'Installment',
      date: '20/12/2026',
      label: 'Slab 3 Milestone',
      paymentMode: 'RTGS',
      amount: 500000,
    });

    const updatedTotals = computeAssetTotals(c1104);
    expect(updatedTotals.paidAmount).toBe(1950000);
    expect(updatedTotals.balanceDue).toBe(6900000);

    const updatedSummary = computePortfolioSummary(state);
    expect(updatedSummary.totalAssetsPaid).toBe(baseSummary.totalAssetsPaid + 500000);
    expect(updatedSummary.livingRemaining).toBe(Math.round((baseSummary.livingRemaining - 500000) * 100) / 100);
  });

  it('separates flat purchase and interior expenses accurately for real_estate assets', () => {
    const state = buildV35PortfolioState();
    const b401 = state.assets.find((a) => a.id === 'ASSET-FLAT-B401')!;
    const b401Breakdown = computeRealEstateBreakdown(b401);
    expect(b401Breakdown.interiorItems).toHaveLength(15);
    expect(b401Breakdown.interiorTotal).toBe(180600);
    expect(b401Breakdown.purchaseTotal).toBe(11577500);
    expect(b401Breakdown.combinedPaid).toBe(11758100);

    const c1104 = state.assets.find((a) => a.id === 'ASSET-FLAT-C1104')!;
    const c1104Breakdown = computeRealEstateBreakdown(c1104);
    expect(c1104Breakdown.purchaseItems).toHaveLength(2);
    expect(c1104Breakdown.purchaseTotal).toBe(1450000);
    expect(c1104Breakdown.interiorItems).toHaveLength(0);
    expect(c1104Breakdown.interiorTotal).toBe(0);
  });
});
