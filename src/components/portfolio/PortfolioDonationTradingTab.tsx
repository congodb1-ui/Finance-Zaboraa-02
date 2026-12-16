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
  PortfolioDonationEntry,
  PortfolioTradingAccount,
} from '../../types/portfolio';
import { formatPortfolioINR, makePortfolioId } from './formatters';
import { Plus, Pencil, Trash2, X } from 'lucide-react';

interface PortfolioDonationTradingTabProps {
  mode: 'donation' | 'trading';
  summary: ComputedPortfolioSummary;
  donationEntries: PortfolioDonationEntry[];
  tradingAccounts: PortfolioTradingAccount[];
  config: PortfolioConfig;
  onUpdateDonation: (nextEntries: PortfolioDonationEntry[], nextConfig?: PortfolioConfig) => Promise<void>;
  onUpdateTrading: (nextAccounts: PortfolioTradingAccount[], nextConfig?: PortfolioConfig) => Promise<void>;
}

export const PortfolioDonationTradingTab: React.FC<PortfolioDonationTradingTabProps> = ({
  mode,
  summary,
  donationEntries,
  tradingAccounts,
  config,
  onUpdateDonation,
  onUpdateTrading,
}) => {
  const [saving, setSaving] = useState(false);

  // Donation modal state
  const [isDonModalOpen, setIsDonModalOpen] = useState(false);
  const [editingDon, setEditingDon] = useState<PortfolioDonationEntry | null>(null);
  const [donDate, setDonDate] = useState('');
  const [donKind, setDonKind] = useState<PortfolioDonationEntry['kind']>('distributed');
  const [donLabel, setDonLabel] = useState('');
  const [donAmount, setDonAmount] = useState('');
  const [donNote, setDonNote] = useState('');
  const [confirmDeleteDonId, setConfirmDeleteDonId] = useState<string | null>(null);

  // Donation Rate edit state
  const [editingRateYear, setEditingRateYear] = useState<number | null>(null);
  const [draftRatePercent, setDraftRatePercent] = useState('');

  // Trading modal state
  const [isTrdModalOpen, setIsTrdModalOpen] = useState(false);
  const [editingTrd, setEditingTrd] = useState<PortfolioTradingAccount | null>(null);
  const [trdBroker, setTrdBroker] = useState('');
  const [trdHolder, setTrdHolder] = useState('');
  const [trdSegment, setTrdSegment] = useState('');
  const [trdPnl, setTrdPnl] = useState('');
  const [trdStatus, setTrdStatus] = useState<'closed' | 'open'>('closed');
  const [trdNote, setTrdNote] = useState('');
  const [confirmDeleteTrdId, setConfirmDeleteTrdId] = useState<string | null>(null);

  const openAddDon = () => {
    setEditingDon(null);
    setDonDate(new Date().toLocaleDateString('en-GB'));
    setDonKind('distributed');
    setDonLabel('');
    setDonAmount('');
    setDonNote('');
    setIsDonModalOpen(true);
  };

  const openEditDon = (d: PortfolioDonationEntry) => {
    setEditingDon(d);
    setDonDate(d.date);
    setDonKind(d.kind);
    setDonLabel(d.label);
    setDonAmount(String(d.amount));
    setDonNote(d.note || '');
    setIsDonModalOpen(true);
  };

  const handleSaveDon = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(donAmount);
    if (!donLabel.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSaving(true);
    try {
      const entry: PortfolioDonationEntry = {
        id: editingDon ? editingDon.id : makePortfolioId('DON'),
        date: donDate.trim(),
        kind: donKind,
        label: donLabel.trim(),
        amount: Math.round(amt * 100) / 100,
        note: donNote.trim() || undefined,
      };
      const next = editingDon
        ? donationEntries.map((x) => (x.id === editingDon.id ? entry : x))
        : [...donationEntries, entry];
      await onUpdateDonation(next);
      setIsDonModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDon = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateDonation(donationEntries.filter((x) => x.id !== id));
      setConfirmDeleteDonId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRate = async (year: number) => {
    const pct = Number(draftRatePercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return;
    setSaving(true);
    try {
      const existing = config.donationRates || [];
      const hasYear = existing.some((r) => r.year === year);
      const nextRates = hasYear
        ? existing.map((r) => (r.year === year ? { ...r, ratePercent: pct } : r))
        : [...existing, { year, ratePercent: pct }];
      await onUpdateDonation(donationEntries, { ...config, donationRates: nextRates });
      setEditingRateYear(null);
    } finally {
      setSaving(false);
    }
  };

  const openAddTrd = () => {
    setEditingTrd(null);
    setTrdBroker('');
    setTrdHolder('Wasim');
    setTrdSegment('Equity / MCX');
    setTrdPnl('');
    setTrdStatus('closed');
    setTrdNote('');
    setIsTrdModalOpen(true);
  };

  const openEditTrd = (t: PortfolioTradingAccount) => {
    setEditingTrd(t);
    setTrdBroker(t.broker);
    setTrdHolder(t.holder);
    setTrdSegment(t.segment);
    setTrdPnl(String(t.pnl));
    setTrdStatus(t.status);
    setTrdNote(t.note || '');
    setIsTrdModalOpen(true);
  };

  const handleSaveTrd = async (e: React.FormEvent) => {
    e.preventDefault();
    const pnl = Number(trdPnl);
    if (!trdBroker.trim() || !Number.isFinite(pnl)) return;
    setSaving(true);
    try {
      const item: PortfolioTradingAccount = {
        id: editingTrd ? editingTrd.id : makePortfolioId('TRD'),
        broker: trdBroker.trim(),
        holder: trdHolder.trim() || 'Wasim',
        segment: trdSegment.trim() || 'Trading',
        pnl: Math.round(pnl * 100) / 100,
        status: trdStatus,
        note: trdNote.trim() || undefined,
      };
      const next = editingTrd
        ? tradingAccounts.map((x) => (x.id === editingTrd.id ? item : x))
        : [...tradingAccounts, item];
      // Clear rounding override once user modifies trading accounts manually
      await onUpdateTrading(next, { ...config, tradingNetOverride: null });
      setIsTrdModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrd = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateTrading(
        tradingAccounts.filter((x) => x.id !== id),
        { ...config, tradingNetOverride: null }
      );
      setConfirmDeleteTrdId(null);
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'trading') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Net Trading P&amp;L (Counted Once)</p>
            <p
              className={`mt-1 font-heading font-bold text-2xl font-tabular ${
                summary.tradingNetPnl < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatPortfolioINR(summary.tradingNetPnl)}
            </p>
            <p className="mt-1 text-xs text-slate-500">All 3 broker accounts closed to ₹0</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Donation Funds Inside Loss</p>
            <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
              {formatPortfolioINR(summary.donation.lostMcx)}
            </p>
            <p className="mt-1 text-xs text-slate-500">₹9,60,500 + ₹5,95,000 confirmed (₹1,10,748 withdrawn for silver)</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Kuwait Visit Fund Inside Same Accounts</p>
            <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
              {formatPortfolioINR(350000)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Included inside net loss — never subtracted thrice</p>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Broker-Verified Trading Accounts</CardTitle>
              <CardDescription>
                MCX loss is already net across brokers. Old ₹51,45,000 cash-loss assumption was retired in V3.5.
              </CardDescription>
            </div>
            <Button variant="primary" size="sm" onClick={openAddTrd} leftIcon={<Plus className="w-3.5 h-3.5" />}>
              Add Broker Account
            </Button>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tradingAccounts} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                  <XAxis dataKey="broker" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`}
                    width={58}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatPortfolioINR(Number(val)), 'Net P&L']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="pnl" radius={[6, 6, 0, 0]}>
                    {tradingAccounts.map((t) => (
                      <Cell key={t.id} fill={t.pnl >= 0 ? '#16A34A' : '#DC2626'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-4 text-left font-medium">Broker</th>
                    <th className="py-2.5 px-4 text-left font-medium">Holder & Segment</th>
                    <th className="py-2.5 px-4 text-left font-medium">Status</th>
                    <th className="py-2.5 px-4 text-right font-medium">Result (₹)</th>
                    <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tradingAccounts.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{t.broker}</div>
                        {t.note && <div className="text-[11px] text-slate-500">{t.note}</div>}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {t.holder} · {t.segment}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">{t.status}</td>
                      <td
                        className={`py-3 px-4 text-right font-semibold font-tabular ${
                          t.pnl < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatPortfolioINR(t.pnl, { showSign: true })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteTrdId === t.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteTrd(t.id)}
                              className="text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTrdId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTrd(t)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTrdId(t.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-800/60 font-semibold">
                    <td colSpan={3} className="py-3 px-4 text-slate-900 dark:text-white">
                      Net Trading Loss (Counted Once)
                    </td>
                    <td className="py-3 px-4 text-right font-tabular text-red-600 dark:text-red-400">
                      {formatPortfolioINR(summary.tradingNetPnl)}
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Trading Modal */}
        {isTrdModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  {editingTrd ? 'Edit Broker Account' : 'Add Broker Account'}
                </h3>
                <button type="button" onClick={() => setIsTrdModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveTrd} className="p-5 space-y-3 text-xs">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Broker Name</span>
                  <input
                    type="text"
                    required
                    value={trdBroker}
                    onChange={(e) => setTrdBroker(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Holder</span>
                    <input
                      type="text"
                      value={trdHolder}
                      onChange={(e) => setTrdHolder(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Status</span>
                    <select
                      value={trdStatus}
                      onChange={(e) => setTrdStatus(e.target.value as 'closed' | 'open')}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="closed">Closed</option>
                      <option value="open">Open</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Net P&amp;L (₹, - for loss)</span>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={trdPnl}
                      onChange={(e) => setTrdPnl(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Segment</span>
                    <input
                      type="text"
                      value={trdSegment}
                      onChange={(e) => setTrdSegment(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Note</span>
                  <input
                    type="text"
                    value={trdNote}
                    onChange={(e) => setTrdNote(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setIsTrdModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Save Broker Account
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Donation Mode
  const { donation } = summary;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Donation Owed</p>
          <p className="mt-1 font-heading font-bold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(donation.totalOwed)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Incl. Dec 2026 +₹13,551.90</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Already Distributed</p>
          <p className="mt-1 font-heading font-bold text-xl text-emerald-700 dark:text-emerald-400 font-tabular">
            {formatPortfolioINR(donation.distributed)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Verified charity payouts</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Kept Aside in Cash</p>
          <p className="mt-1 font-heading font-bold text-xl text-indigo-600 dark:text-indigo-400 font-tabular">
            {formatPortfolioINR(donation.keptAside)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Held in hand for distribution</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lost in MCX Trading</p>
          <p className="mt-1 font-heading font-bold text-xl text-red-600 dark:text-red-400 font-tabular">
            {formatPortfolioINR(donation.lostMcx)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">₹9,60,500 + ₹5,95,000 confirmed</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Cash Needed (After Kept)</p>
          <p className="mt-1 font-heading font-bold text-xl text-amber-700 dark:text-amber-400 font-tabular">
            {formatPortfolioINR(donation.netCashNeededAfterKept)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-tabular">
            Incl. lost: {formatPortfolioINR(donation.needToDonateInclLost)}
          </p>
        </Card>
      </div>

      {/* Yearly Obligation Rates + Entries Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Yearly Obligation Schedule</CardTitle>
            <CardDescription>
              5% on 2023–2024 bank receipts, 10% from 2025 onwards · Click a rate to adjust.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-3 text-left font-medium">Year</th>
                    <th className="py-2 px-3 text-right font-medium">Bank Income</th>
                    <th className="py-2 px-3 text-right font-medium">Rate</th>
                    <th className="py-2 px-3 text-right font-medium">Owed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {donation.byYear.map((row) => (
                    <tr key={row.year}>
                      <td className="py-2.5 px-3 font-semibold font-tabular">{row.year}</td>
                      <td className="py-2.5 px-3 text-right font-tabular text-slate-600 dark:text-slate-300">
                        {formatPortfolioINR(row.income)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-tabular">
                        {editingRateYear === row.year ? (
                          <span className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              step="0.5"
                              value={draftRatePercent}
                              onChange={(e) => setDraftRatePercent(e.target.value)}
                              className="w-14 px-1.5 py-0.5 border border-indigo-500 rounded text-right font-tabular bg-white dark:bg-slate-950"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRate(row.year)}
                              className="text-indigo-600 font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRateYear(row.year);
                              setDraftRatePercent(String(row.ratePercent));
                            }}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            title="Edit rate %"
                          >
                            {row.ratePercent}%
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                        {formatPortfolioINR(row.owed)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 dark:bg-slate-800/60 font-semibold">
                    <td className="py-2.5 px-3">Total Owed</td>
                    <td className="py-2.5 px-3 text-right font-tabular">
                      {formatPortfolioINR(summary.totalBankIncome)}
                    </td>
                    <td />
                    <td className="py-2.5 px-3 text-right font-tabular text-indigo-600 dark:text-indigo-400">
                      {formatPortfolioINR(donation.totalOwed)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Donation Allocation Ledger</CardTitle>
              <CardDescription>
                Separate allocation, not living expense · Track distributed, kept aside, or MCX loss entries.
              </CardDescription>
            </div>
            <Button variant="primary" size="sm" onClick={openAddDon} leftIcon={<Plus className="w-3.5 h-3.5" />}>
              Add Entry
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-4 text-left font-medium">Date</th>
                    <th className="py-2.5 px-4 text-left font-medium">Allocation Entry</th>
                    <th className="py-2.5 px-4 text-left font-medium">Bucket</th>
                    <th className="py-2.5 px-4 text-right font-medium">Amount</th>
                    <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {donationEntries.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {d.date}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{d.label}</div>
                        {d.note && <div className="text-[11px] text-slate-500">{d.note}</div>}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {d.kind === 'distributed'
                          ? 'Distributed'
                          : d.kind === 'kept_aside'
                          ? 'Kept Aside (Cash)'
                          : 'Lost in MCX'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                        {formatPortfolioINR(d.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteDonId === d.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteDon(d.id)}
                              className="text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDonId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditDon(d)}
                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDonId(d.id)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Donation Entry Modal */}
      {isDonModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                {editingDon ? 'Edit Donation Entry' : 'Add Donation Entry'}
              </h3>
              <button type="button" onClick={() => setIsDonModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDon} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Date / Period</span>
                  <input
                    type="text"
                    required
                    value={donDate}
                    onChange={(e) => setDonDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Allocation Bucket</span>
                  <select
                    value={donKind}
                    onChange={(e) => setDonKind(e.target.value as PortfolioDonationEntry['kind'])}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="distributed">Distributed (Charity Paid)</option>
                    <option value="kept_aside">Kept Aside (Cash in Hand)</option>
                    <option value="lost_mcx">Lost in MCX</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Description</span>
                <input
                  type="text"
                  required
                  value={donLabel}
                  onChange={(e) => setDonLabel(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Amount (₹)</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={donAmount}
                  onChange={(e) => setDonAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Note</span>
                <input
                  type="text"
                  value={donNote}
                  onChange={(e) => setDonNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsDonModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Save Entry
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
