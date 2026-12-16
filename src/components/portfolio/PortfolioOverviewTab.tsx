import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import type {
  ComputedPortfolioSummary,
  PortfolioConfig,
  PortfolioExtraOutflow,
  PortfolioTabKey,
} from '../../types/portfolio';
import {
  formatPortfolioINR,
  makePortfolioId,
  PORTFOLIO_CHART_COLORS,
} from './formatters';
import {
  ArrowRight,
  Clock,
  SlidersHorizontal,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface PortfolioOverviewTabProps {
  summary: ComputedPortfolioSummary;
  config: PortfolioConfig;
  expectedCount: number;
  receiptsCount: number;
  openTrackerCount: number;
  onUpdateConfig: (nextConfig: PortfolioConfig) => Promise<void>;
  onNavigateTab: (tab: PortfolioTabKey, filter?: { client?: string; year?: number }) => void;
}

export const PortfolioOverviewTab: React.FC<PortfolioOverviewTabProps> = ({
  summary,
  config,
  expectedCount,
  receiptsCount,
  openTrackerCount,
  onUpdateConfig,
  onNavigateTab,
}) => {
  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [draftOpening, setDraftOpening] = useState(String(config.openingSaving));
  const [draftKuwait, setDraftKuwait] = useState(String(config.kuwaitVisit));
  const [draftCashBuilder, setDraftCashBuilder] = useState(String(config.cashBuilder));
  const [draftMonths, setDraftMonths] = useState(String(config.monthsTracked));
  const [draftExtras, setDraftExtras] = useState<PortfolioExtraOutflow[]>(config.extraOutflows || []);
  const [newExtraLabel, setNewExtraLabel] = useState('');
  const [newExtraAmount, setNewExtraAmount] = useState('');
  const [newExtraNote, setNewExtraNote] = useState('');

  const openConfigDrawer = () => {
    setDraftOpening(String(config.openingSaving));
    setDraftKuwait(String(config.kuwaitVisit));
    setDraftCashBuilder(String(config.cashBuilder));
    setDraftMonths(String(config.monthsTracked));
    setDraftExtras(config.extraOutflows || []);
    setIsEditingConfig(true);
  };

  const handleAddExtra = () => {
    const amt = Number(newExtraAmount);
    if (!newExtraLabel.trim() || !Number.isFinite(amt) || amt === 0) return;
    setDraftExtras((prev) => [
      ...prev,
      {
        id: makePortfolioId('OUT'),
        label: newExtraLabel.trim(),
        amount: amt,
        note: newExtraNote.trim() || undefined,
      },
    ]);
    setNewExtraLabel('');
    setNewExtraAmount('');
    setNewExtraNote('');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await onUpdateConfig({
        ...config,
        openingSaving: Number(draftOpening) || 0,
        kuwaitVisit: Number(draftKuwait) || 0,
        cashBuilder: Number(draftCashBuilder) || 0,
        monthsTracked: Math.max(1, Number(draftMonths) || 46),
        extraOutflows: draftExtras,
      });
      setIsEditingConfig(false);
    } finally {
      setSavingConfig(false);
    }
  };

  const preDecDonation = summary.donation.byYear
    .filter((y) => y.year < 2026)
    .reduce((s, y) => s + y.owed, 0);
  const year2026Donation = summary.donation.byYear.find((y) => y.year === 2026)?.owed ?? 0;

  return (
    <div className="space-y-6">
      {/* Primary KPI Grid — Clean Single-Elevation Metric Cells */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bank-Verified Income
            </p>
            <p className="mt-1.5 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular tracking-tight">
              {formatPortfolioINR(summary.totalBankIncome)}
            </p>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            {receiptsCount} bank receipts · Excludes expected
          </p>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Funds Available
            </p>
            <p className="mt-1.5 font-heading font-bold text-2xl text-indigo-600 dark:text-indigo-400 font-tabular tracking-tight">
              {formatPortfolioINR(summary.totalFundsAvailable)}
            </p>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            Includes {formatPortfolioINR(summary.openingSaving)} pre-2023 saving
          </p>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Assets Held (Paid Capital)
            </p>
            <p className="mt-1.5 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular tracking-tight">
              {formatPortfolioINR(summary.totalAssetsPaid)}
            </p>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            Flats + Jeweller + Vehicles · Loan sep.
          </p>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Living Residual ({config.monthsTracked} mo)
            </p>
            <p className="mt-1.5 font-heading font-bold text-2xl text-emerald-700 dark:text-emerald-400 font-tabular tracking-tight">
              {formatPortfolioINR(summary.livingRemaining)}
            </p>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            {formatPortfolioINR(summary.livingPerMonth)} / mo avg
          </p>
        </Card>
      </div>

      {/* Secondary Row: Saved Bank, Trading Loss (Once), Expected Pipeline, Donation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saved Bank Balances
          </p>
          <p className="mt-1 font-heading font-semibold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.totalSavedBank)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            Min current reserve: {formatPortfolioINR(summary.totalMinimumBankReserve)}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Trading Net Result (Counted Once)
          </p>
          <p
            className={`mt-1 font-heading font-semibold text-xl font-tabular ${
              summary.tradingNetPnl < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatPortfolioINR(summary.tradingNetPnl)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            All 3 broker accounts closed to ₹0
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Donation Owed
          </p>
          <p className="mt-1 font-heading font-semibold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.donation.totalOwed)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            Need incl. lost MCX: {formatPortfolioINR(summary.donation.needToDonateInclLost)}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Personal Loan & Audit
          </p>
          <p className="mt-1 font-heading font-semibold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.loansReceivable)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-tabular">
            {openTrackerCount} open audit items
          </p>
        </Card>
      </div>

      {/* Expected Pipeline Isolated Alert Strip */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Expected / Pipeline Payments ({expectedCount} ongoing)</span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              <span className="font-semibold font-tabular text-slate-900 dark:text-white">
                {formatPortfolioINR(summary.totalExpectedPending)}
              </span>{' '}
              pending across ongoing projects. Isolated from Bank Income Total until bank deposit
              lands (projected total if received:{' '}
              <span className="font-semibold font-tabular">
                {formatPortfolioINR(summary.projectedTotalIfExpectedReceived)}
              </span>
              ).
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigateTab('expected')}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Manage Expected Pipeline
          </Button>
        </div>
      </Card>

      {/* Main Split: Money Flow Reconciliation + Annual Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Money Flow Reconciliation Table */}
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Money Flow & Living Residual</CardTitle>
              <CardDescription>
                100% income = bank receipts only · Cash is use of income, never new income
              </CardDescription>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={openConfigDrawer}
              leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            >
              Adjust Flow
            </Button>
          </CardHeader>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {summary.moneyFlowRows.map((row) => {
              const isResult = row.emphasis === 'result';
              const isSubtotal = row.emphasis === 'subtotal';
              return (
                <div
                  key={row.key}
                  className={`px-5 py-3 flex items-center justify-between gap-4 text-sm ${
                    isResult
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-semibold'
                      : isSubtotal
                      ? 'bg-slate-50 dark:bg-slate-800/40 font-semibold'
                      : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-slate-900 dark:text-slate-100 truncate">{row.label}</div>
                    {row.note && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {row.note}
                      </div>
                    )}
                  </div>
                  <div
                    className={`font-tabular shrink-0 text-right ${
                      isResult
                        ? 'text-emerald-700 dark:text-emerald-400 text-base font-bold'
                        : row.amount < 0
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-900 dark:text-white font-semibold'
                    }`}
                  >
                    {formatPortfolioINR(row.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Year-by-Year Income & Donation Summary */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Income & Donation by Year</CardTitle>
            <CardDescription>
              5% charity rate (2023–2024) · 10% rate (2025+) · Dec 2026: {formatPortfolioINR(year2026Donation)} (2026 total)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.incomeByYear} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(0)}L`}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatPortfolioINR(Number(value)), 'Bank Income']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {summary.incomeByYear.map((entry, idx) => (
                      <Cell
                        key={entry.year}
                        fill={PORTFOLIO_CHART_COLORS[idx % PORTFOLIO_CHART_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Year</th>
                    <th className="py-2 text-right font-medium">Bank Income</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    <th className="py-2 text-right font-medium">Donation Owed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {summary.donation.byYear.map((row) => (
                    <tr
                      key={row.year}
                      onClick={() => onNavigateTab('receipts', { year: row.year })}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-slate-100 font-tabular">
                        {row.year}
                      </td>
                      <td className="py-2.5 text-right text-slate-700 dark:text-slate-300 font-tabular">
                        {formatPortfolioINR(row.income)}
                      </td>
                      <td className="py-2.5 text-right text-slate-500 dark:text-slate-400 font-tabular">
                        {row.ratePercent}%
                      </td>
                      <td className="py-2.5 text-right font-medium text-slate-900 dark:text-white font-tabular">
                        {formatPortfolioINR(row.owed)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-800/40 font-semibold">
                    <td className="py-2.5 text-slate-900 dark:text-white">Total</td>
                    <td className="py-2.5 text-right font-tabular text-slate-900 dark:text-white">
                      {formatPortfolioINR(summary.totalBankIncome)}
                    </td>
                    <td className="py-2.5 text-right text-slate-500">—</td>
                    <td className="py-2.5 text-right font-tabular text-indigo-600 dark:text-indigo-400">
                      {formatPortfolioINR(summary.donation.totalOwed)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-tabular">
              Pre-2026 cumulative owed: {formatPortfolioINR(preDecDonation)} · Click any year to inspect receipts.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Client Concentration Chart + Table */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Consolidated Income by Client</CardTitle>
            <CardDescription>
              Direct bank deposits roll up automatically — click any client to view filtered receipts
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onNavigateTab('clients-banks')}>
            View Banks & Clients
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.incomeByClient.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(0)}L`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatPortfolioINR(Number(value)), 'Received']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" radius={[0, 5, 5, 0]} fill="#4F46E5" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-6 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-medium">Client Group</th>
                    <th className="py-2 text-right font-medium">Receipts</th>
                    <th className="py-2 text-right font-medium">Share</th>
                    <th className="py-2 text-right font-medium">Total Bank Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {summary.incomeByClient.map((client) => (
                    <tr
                      key={client.name}
                      onClick={() => onNavigateTab('receipts', { client: client.name })}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {client.name}
                      </td>
                      <td className="py-2.5 text-right text-slate-500 dark:text-slate-400 font-tabular">
                        {client.count}
                      </td>
                      <td className="py-2.5 text-right text-slate-500 dark:text-slate-400 font-tabular">
                        {client.share.toFixed(1)}%
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900 dark:text-white font-tabular">
                        {formatPortfolioINR(client.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Money Flow Config Modal */}
      {isEditingConfig && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  Adjust Money Flow Parameters
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Modify opening saving, reserves, months tracked, or add custom capital outflows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingConfig(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Opening Saving Pre-2023 (₹)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftOpening}
                    onChange={(e) => setDraftOpening(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-tabular text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Months Tracked (for monthly avg)
                  </span>
                  <input
                    type="number"
                    min="1"
                    value={draftMonths}
                    onChange={(e) => setDraftMonths(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-tabular text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Kuwait Visit Expense (₹)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftKuwait}
                    onChange={(e) => setDraftKuwait(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-tabular text-sm"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Cash Builder Reserve (₹)
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    value={draftCashBuilder}
                    onChange={(e) => setDraftCashBuilder(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-tabular text-sm"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Additional Capital Outflows (Optional)
                </div>
                {draftExtras.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {draftExtras.map((item) => (
                      <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">{item.label}</div>
                          {item.note && <div className="text-slate-500">{item.note}</div>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-tabular font-semibold">{formatPortfolioINR(item.amount)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftExtras((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Remove outflow"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Outflow label"
                    value={newExtraLabel}
                    onChange={(e) => setNewExtraLabel(e.target.value)}
                    className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Amount ₹"
                    value={newExtraAmount}
                    onChange={(e) => setNewExtraAmount(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-tabular"
                  />
                  <input
                    type="text"
                    placeholder="Note"
                    value={newExtraNote}
                    onChange={(e) => setNewExtraNote(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddExtra}
                    className="sm:col-span-1 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 py-1.5 cursor-pointer"
                    title="Add outflow"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsEditingConfig(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={savingConfig}>
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
