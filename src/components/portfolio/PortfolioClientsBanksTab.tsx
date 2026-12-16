import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import type { ComputedPortfolioSummary, PortfolioBankAccount, PortfolioTabKey } from '../../types/portfolio';
import { getAccounts } from '../../lib/actions/accounts';
import { formatPortfolioINR, makePortfolioId } from './formatters';
import { Plus, Pencil, Trash2, RefreshCw, X, ArrowRight } from 'lucide-react';

interface PortfolioClientsBanksTabProps {
  summary: ComputedPortfolioSummary;
  bankAccounts: PortfolioBankAccount[];
  onUpdateBanks: (nextBanks: PortfolioBankAccount[]) => Promise<void>;
  onNavigateTab: (tab: PortfolioTabKey, filter?: { client?: string; year?: number }) => void;
}

export const PortfolioClientsBanksTab: React.FC<PortfolioClientsBanksTabProps> = ({
  summary,
  bankAccounts,
  onUpdateBanks,
  onNavigateTab,
}) => {
  const [editingBank, setEditingBank] = useState<PortfolioBankAccount | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncingAccounts, setSyncingAccounts] = useState(false);

  // Modal fields
  const [name, setName] = useState('');
  const [shortLabel, setShortLabel] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [accountType, setAccountType] = useState<'Current' | 'Savings'>('Current');
  const [ifsc, setIfsc] = useState('HDFC0000029');
  const [branch, setBranch] = useState('KONDHWE KHURD');
  const [closingBalance, setClosingBalance] = useState('0');
  const [closingDate, setClosingDate] = useState('');
  const [minimumReserve, setMinimumReserve] = useState('25000');
  const [note, setNote] = useState('');

  const openAddBank = () => {
    setEditingBank(null);
    setName('');
    setShortLabel('');
    setAccountNumber('');
    setBankName('HDFC Bank');
    setAccountType('Current');
    setIfsc('HDFC0000029');
    setBranch('KONDHWE KHURD');
    setClosingBalance('0');
    setClosingDate(new Date().toLocaleDateString('en-GB'));
    setMinimumReserve('25000');
    setNote('');
    setIsModalOpen(true);
  };

  const openEditBank = (b: PortfolioBankAccount) => {
    setEditingBank(b);
    setName(b.name);
    setShortLabel(b.shortLabel);
    setAccountNumber(b.accountNumber);
    setBankName(b.bankName);
    setAccountType(b.accountType);
    setIfsc(b.ifsc);
    setBranch(b.branch);
    setClosingBalance(String(b.closingBalance));
    setClosingDate(b.closingDate || '');
    setMinimumReserve(String(b.minimumReserve));
    setNote(b.note || '');
    setIsModalOpen(true);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload: PortfolioBankAccount = {
        id: editingBank ? editingBank.id : makePortfolioId('BANK'),
        name: name.trim(),
        shortLabel: shortLabel.trim() || name.trim().split(' ')[0],
        accountNumber: accountNumber.trim(),
        bankName: bankName.trim() || 'HDFC Bank',
        accountType,
        ifsc: ifsc.trim(),
        branch: branch.trim(),
        closingBalance: Math.round((Number(closingBalance) || 0) * 100) / 100,
        closingDate: closingDate.trim(),
        minimumReserve: Math.round((Number(minimumReserve) || 0) * 100) / 100,
        baselineIncome: editingBank?.baselineIncome,
        note: note.trim() || undefined,
      };
      const next = editingBank
        ? bankAccounts.map((b) => (b.id === editingBank.id ? payload : b))
        : [...bankAccounts, payload];
      await onUpdateBanks(next);
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBank = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateBanks(bankAccounts.filter((b) => b.id !== id));
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncBalancesFromPortal = async () => {
    setSyncingAccounts(true);
    setSyncMessage(null);
    try {
      const portalAccounts = await getAccounts();
      if (!portalAccounts.length) {
        setSyncMessage('No linked bank accounts found in Zaboraa Accounts.');
        return;
      }

      let updatedCount = 0;
      const todayLabel = new Date().toLocaleDateString('en-GB');
      const nextBanks = bankAccounts.map((b) => {
        const last4 = (b.accountNumber || '').slice(-4);
        if (!last4) return b;
        const matched = portalAccounts.find(
          (pa) => pa.account_number_last4 && pa.account_number_last4 === last4
        );
        if (!matched || typeof matched.current_balance !== 'number') return b;
        if (Math.abs(matched.current_balance - b.closingBalance) < 0.01) return b;
        updatedCount += 1;
        return {
          ...b,
          closingBalance: Math.round(matched.current_balance * 100) / 100,
          closingDate: todayLabel,
        };
      });

      if (updatedCount > 0) {
        await onUpdateBanks(nextBanks);
        setSyncMessage(`Synced closing balances for ${updatedCount} matching account(s).`);
      } else {
        setSyncMessage('All matching last-4 bank accounts already match Zaboraa Accounts.');
      }
    } catch (err: any) {
      setSyncMessage(err?.message || 'Unable to sync from Zaboraa Accounts.');
    } finally {
      setSyncingAccounts(false);
    }
  };

  // Helper to match realized income by bank account
  const getBankIncome = (bank: PortfolioBankAccount): number => {
    const exact = summary.incomeByBank.find(
      (ib) =>
        ib.name.toLowerCase().includes(bank.shortLabel.toLowerCase()) ||
        ib.name.toLowerCase() === bank.name.toLowerCase()
    );
    return exact?.amount ?? bank.baselineIncome ?? 0;
  };

  return (
    <div className="space-y-6">
      {/* Bank Accounts Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saved Bank Balances ({bankAccounts.length} accounts)</p>
          <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.totalSavedBank)}
          </p>
          <p className="mt-1 text-xs text-slate-500">All HDFC Kondhwe Khurd · No Swift</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Untouched Current Account Reserve</p>
          <p className="mt-1 font-heading font-bold text-2xl text-indigo-600 dark:text-indigo-400 font-tabular">
            {formatPortfolioINR(summary.totalMinimumBankReserve)}
          </p>
          <p className="mt-1 text-xs text-slate-500">₹25,000 minimum reserve per Current account</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Spendable Above Reserve</p>
          <p className="mt-1 font-heading font-bold text-2xl text-emerald-700 dark:text-emerald-400 font-tabular">
            {formatPortfolioINR(Math.max(0, summary.totalSavedBank - summary.totalMinimumBankReserve))}
          </p>
          <p className="mt-1 text-xs text-slate-500">Total Saved minus ₹1,00,000 reserve</p>
        </Card>
      </div>

      {/* Bank Accounts Registry */}
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle>Bank Accounts & Closing Balances</CardTitle>
            <CardDescription>
              Edit closing balances manually or sync matching accounts from the main Accounts ledger.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              isLoading={syncingAccounts}
              onClick={handleSyncBalancesFromPortal}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync Portal Balances
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={openAddBank}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Bank Account
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {syncMessage && (
            <div className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-300">
              {syncMessage}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-4 text-left font-medium">Account Name & Details</th>
                  <th className="py-2.5 px-4 text-left font-medium">Type / IFSC</th>
                  <th className="py-2.5 px-4 text-right font-medium">Min Reserve</th>
                  <th className="py-2.5 px-4 text-right font-medium">Receipts Received</th>
                  <th className="py-2.5 px-4 text-right font-medium">Closing Balance</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {bankAccounts.map((bank) => {
                  const recIncome = getBankIncome(bank);
                  const isDeleting = confirmDeleteId === bank.id;
                  return (
                    <tr key={bank.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{bank.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {bank.accountNumber ? `A/c •••• ${bank.accountNumber.slice(-4)} (${bank.accountNumber})` : 'No number'}
                        </div>
                        {bank.note && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {bank.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div>{bank.accountType}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {bank.ifsc} · {bank.branch}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-tabular text-slate-600 dark:text-slate-300">
                        {formatPortfolioINR(bank.minimumReserve)}
                      </td>
                      <td className="py-3 px-4 text-right font-tabular text-slate-700 dark:text-slate-300">
                        {formatPortfolioINR(recIncome)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-semibold font-tabular text-slate-900 dark:text-white">
                          {formatPortfolioINR(bank.closingBalance)}
                        </div>
                        {bank.closingDate && (
                          <div className="text-[11px] text-slate-400 font-tabular">
                            as of {bank.closingDate}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isDeleting ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteBank(bank.id)}
                              className="text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditBank(bank)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                              title="Edit bank account"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(bank.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                              title="Remove bank account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Live Client Totals */}
      <Card>
        <CardHeader>
          <CardTitle>Client Income Totals (Live Computed)</CardTitle>
          <CardDescription>
            Automatically summed from Consolidated Bank Receipts — click any client to view individual transactions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-4 text-left font-medium">Client / Company Group</th>
                  <th className="py-2.5 px-4 text-right font-medium">Receipts</th>
                  <th className="py-2.5 px-4 text-right font-medium">% Share</th>
                  <th className="py-2.5 px-4 text-right font-medium">Total Bank Amount</th>
                  <th className="py-2.5 px-4 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.incomeByClient.map((client) => (
                  <tr key={client.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                      {client.name}
                    </td>
                    <td className="py-2.5 px-4 text-right font-tabular text-slate-600 dark:text-slate-300">
                      {client.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-tabular text-slate-600 dark:text-slate-300">
                      {client.share.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                      {formatPortfolioINR(client.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigateTab('receipts', { client: client.name })}
                        className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                      >
                        Receipts <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Bank Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                {editingBank ? 'Edit Bank Account' : 'Add Bank Account'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBank} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Account Display Name</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Short Match Label</span>
                  <input
                    type="text"
                    value={shortLabel}
                    onChange={(e) => setShortLabel(e.target.value)}
                    placeholder="e.g. Congo, Wasim, Cifor"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Account Type</span>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as 'Current' | 'Savings')}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Current">Current</option>
                    <option value="Savings">Savings</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Account Number</span>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">IFSC Code</span>
                  <input
                    type="text"
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Closing Balance (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={closingBalance}
                    onChange={(e) => setClosingBalance(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Minimum Reserve (₹)</span>
                  <input
                    type="number"
                    step="1"
                    value={minimumReserve}
                    onChange={(e) => setMinimumReserve(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Closing Date</span>
                  <input
                    type="text"
                    value={closingDate}
                    onChange={(e) => setClosingDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Branch</span>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Note</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Save Account
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
