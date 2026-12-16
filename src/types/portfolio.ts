export type PortfolioTabKey =
  | 'overview'
  | 'receipts'
  | 'expected'
  | 'clients-banks'
  | 'assets'
  | 'donation'
  | 'trading'
  | 'upwork'
  | 'tracker';

export type PortfolioReceiptSource =
  | 'baseline'
  | 'manual'
  | 'expected_converted'
  | 'bank_sync';

export interface PortfolioReceipt {
  id: string;
  date: string; // e.g. '01/12/2026', 'Feb 2023', or '2026-12-01'
  year: number;
  monthLabel: string; // e.g. 'Dec 2026'
  company: string;
  clientGroup: string; // canonical rollup bucket, e.g. 'Ebla Qatar', 'Upwork'
  bankAccount: string; // e.g. 'Wasim — HDFC Saving'
  amount: number; // Bank-verified INR amount (truth)
  ref: string;
  invoice: string;
  category: string;
  notes?: string;
  source: PortfolioReceiptSource;
  linkedTransactionId?: string | null;
}

export type ExpectedPaymentStatus = 'expected' | 'received' | 'cancelled';

export interface PortfolioExpectedPayment {
  id: string;
  company: string;
  projectName: string;
  expectedAmount: number;
  statusLabel: string;
  targetBank: string;
  status: ExpectedPaymentStatus;
  notes?: string;
  expectedDate?: string;
  // Populated when marked as received (Bank amount wins)
  receivedDate?: string;
  receivedAmount?: number;
  receivedBank?: string;
  receivedRef?: string;
  receivedInvoice?: string;
  linkedReceiptId?: string;
}

export interface PortfolioBankAccount {
  id: string;
  name: string;
  shortLabel: string;
  accountNumber: string;
  bankName: string;
  accountType: 'Current' | 'Savings';
  ifsc: string;
  branch: string;
  closingBalance: number;
  closingDate: string;
  minimumReserve: number;
  baselineIncome?: number;
  note?: string;
}

export type PortfolioAssetType =
  | 'real_estate'
  | 'jewellery'
  | 'vehicle'
  | 'loan_receivable'
  | 'other';

export interface PortfolioAssetLineItem {
  id: string;
  group: string; // e.g. 'White Payment', 'TDS', 'Cash', 'Govt Charges', 'Interior', 'Installment', 'Gold', 'Silver', 'Maintenance'
  date?: string;
  label: string;
  detail?: string;
  payeeOrCustomer?: string; // PANs stripped — never store PANs here
  paymentMode?: string; // 'RTGS' | 'IMPS' | 'Cash' | 'UPI' | 'Cheque'
  amount: number;
  // Optional jewellery bill fields
  invoiceNo?: string;
  weightGrams?: number;
  preGst?: number;
  cgst?: number;
  sgst?: number;
  discount?: number;
  rate?: string;
}

export interface PortfolioAsset {
  id: string;
  assetType: PortfolioAssetType;
  name: string;
  subtitle: string;
  status: 'fully_paid' | 'under_construction' | 'active' | 'closed' | 'receivable';
  totalContractValue: number; // e.g. 88,50,000 for C-1104 or 1,17,58,100 for B-401
  paidAmount: number; // Actual paid/invested capital included in Assets Held total
  balanceDue: number; // Remaining balance if under construction
  includeInAssetsTotal: boolean; // Allows reference items without double-counting
  metadata?: {
    society?: string;
    building?: string;
    gstin?: string;
    gstNote?: string;
    valuationNote?: string;
    paymentReconciliation?: Array<{
      id: string;
      label: string;
      amount: number;
      detail: string;
    }>;
  };
  notes?: string;
  lineItems: PortfolioAssetLineItem[];
}

export interface PortfolioTradingAccount {
  id: string;
  broker: string;
  holder: string;
  pnl: number; // + profit or - loss
  status: 'closed' | 'open';
  segment: string;
  note?: string;
}

export interface PortfolioDonationRate {
  year: number;
  ratePercent: number; // e.g. 5 for 2023-2024, 10 for 2025+
}

export interface PortfolioDonationEntry {
  id: string;
  date: string;
  kind: 'distributed' | 'kept_aside' | 'lost_mcx';
  label: string;
  amount: number;
  note?: string;
}

export interface PortfolioUpworkClient {
  id: string;
  client: string;
  netUsd: number;
}

export interface PortfolioUpworkFlag {
  id: string;
  flag: string;
  amountInr: number;
  status: 'CLOSED' | 'OPEN' | 'PENDING' | 'EXPLAINED';
  detail: string;
}

export interface PortfolioUpworkSummary {
  grossEarningsUsd: number;
  refundUsd: number;
  netEarningsUsd: number;
  withdrawalsUsd: number;
  connectsUsd: number;
  balanceUsd: number;
  bankedInr: number;
  bankMatchNote: string;
  clients: PortfolioUpworkClient[];
  flags: PortfolioUpworkFlag[];
}

export interface PortfolioTrackerItem {
  id: string;
  code?: string;
  text: string;
  status: 'open' | 'closed';
  createdAt?: string;
  closedAt?: string;
}

export interface PortfolioReconciliationRow {
  id: string;
  item: string;
  trackerAmount: number;
  bankAmount: number;
  status: 'matched' | 'fixed' | 'open';
  note?: string;
}

export interface PortfolioExtraOutflow {
  id: string;
  label: string;
  amount: number;
  note?: string;
}

export interface PortfolioConfig {
  openingSaving: number;
  tradingNetOverride: number | null; // Preserve broker-verified rounded figure (-1444752) unless accounts edited
  kuwaitVisit: number;
  cashBuilder: number;
  monthsTracked: number;
  extraOutflows: PortfolioExtraOutflow[];
  donationRates: PortfolioDonationRate[];
  defaultDonationRatePercent: number;
}

export interface PortfolioState {
  version: string; // e.g. 'V3.5'
  updatedAt: string;
  receipts: PortfolioReceipt[];
  expectedPayments: PortfolioExpectedPayment[];
  bankAccounts: PortfolioBankAccount[];
  assets: PortfolioAsset[];
  tradingAccounts: PortfolioTradingAccount[];
  donationEntries: PortfolioDonationEntry[];
  upwork: PortfolioUpworkSummary;
  trackerItems: PortfolioTrackerItem[];
  trackerReconciliation: PortfolioReconciliationRow[];
  config: PortfolioConfig;
}

export interface ComputedPortfolioSummary {
  totalBankIncome: number;
  openingSaving: number;
  totalFundsAvailable: number;
  totalExpectedPending: number;
  totalExpectedReceived: number;
  projectedTotalIfExpectedReceived: number;
  projectedWithOpening: number;
  totalSavedBank: number;
  totalMinimumBankReserve: number;
  totalAssetsPaid: number;
  assetsByType: {
    jewellery: number;
    realEstate: number;
    vehicles: number;
    other: number;
  };
  loansReceivable: number;
  tradingNetPnl: number;
  tradingLossAbs: number;
  donation: {
    byYear: Array<{
      year: number;
      income: number;
      ratePercent: number;
      owed: number;
    }>;
    totalOwed: number;
    distributed: number;
    keptAside: number;
    lostMcx: number;
    accounted: number;
    remainingUnpaid: number;
    needToDonateInclLost: number;
    netCashNeededAfterKept: number;
  };
  kuwaitVisit: number;
  cashBuilder: number;
  extraOutflowsTotal: number;
  livingRemaining: number;
  livingPerMonth: number;
  incomeByYear: Array<{ year: number; amount: number; share: number }>;
  incomeByClient: Array<{ name: string; amount: number; share: number; count: number }>;
  incomeByBank: Array<{ name: string; amount: number; share: number; count: number }>;
  moneyFlowRows: Array<{
    key: string;
    label: string;
    amount: number;
    note?: string;
    emphasis?: 'subtotal' | 'result';
  }>;
  jewellerTotals: {
    goldWeightGrams: number;
    goldAmount: number;
    silverBillsWeightGrams: number;
    silverBillsAmount: number;
    silverCashWeightGrams: number;
    silverCashAmount: number;
    silverTotalWeightGrams: number;
    silverTotalAmount: number;
    preGstTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    discountTotal: number;
    grandTotal: number;
    billsCount: number;
  };
}
