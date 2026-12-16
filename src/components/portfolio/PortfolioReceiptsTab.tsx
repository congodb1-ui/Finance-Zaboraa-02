import React, { useMemo, useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import type { PortfolioReceipt, PortfolioBankAccount } from '../../types/portfolio';
import { extractYearAndMonth, inferClientGroup } from '../../lib/portfolio/v35-seed';
import { getTransactions } from '../../lib/actions/transactions';
import type { Transaction } from '../../types/transactions';
import {
  formatPortfolioINR,
  makePortfolioId,
  downloadTextFile,
  escapeCsvField,
} from './formatters';
import {
  Plus,
  Download,
  RefreshCw,
  Pencil,
  Trash2,
  Search,
  X,
  Check,
} from 'lucide-react';

interface PortfolioReceiptsTabProps {
  receipts: PortfolioReceipt[];
  bankAccounts: PortfolioBankAccount[];
  initialFilter?: { client?: string; year?: number };
  onClearInitialFilter?: () => void;
  onUpdateReceipts: (nextReceipts: PortfolioReceipt[]) => Promise<void>;
}

interface ReceiptDraft {
  id?: string;
  date: string;
  company: string;
  clientGroup: string;
  bankAccount: string;
  amount: string;
  ref: string;
  invoice: string;
  category: string;
  notes: string;
}

const EMPTY_DRAFT: ReceiptDraft = {
  date: new Date().toLocaleDateString('en-GB'),
  company: '',
  clientGroup: '',
  bankAccount: 'Wasim — HDFC Saving',
  amount: '',
  ref: '',
  invoice: '',
  category: 'Salary / Contract',
  notes: '',
};

export const PortfolioReceiptsTab: React.FC<PortfolioReceiptsTabProps> = ({
  receipts,
  bankAccounts,
  initialFilter,
  onClearInitialFilter,
  onUpdateReceipts,
}) => {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>(
    initialFilter?.year ? String(initialFilter.year) : 'all'
  );
  const [clientFilter, setClientFilter] = useState<string>(initialFilter?.client || 'all');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draft, setDraft] = useState<ReceiptDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Bank Ledger Import Modal State
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [ledgerCredits, setLedgerCredits] = useState<Transaction[]>([]);
  const [pickedLedgerIds, setPickedLedgerIds] = useState<string[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (initialFilter?.year) setYearFilter(String(initialFilter.year));
    if (initialFilter?.client) setClientFilter(initialFilter.client);
  }, [initialFilter]);

  const years = useMemo(() => {
    const s = new Set<number>();
    receipts.forEach((r) => s.add(r.year));
    return Array.from(s).sort((a, b) => b - a);
  }, [receipts]);

  const clientGroups = useMemo(() => {
    const s = new Set<string>();
    receipts.forEach((r) => s.add(r.clientGroup || inferClientGroup(r.company)));
    return Array.from(s).sort();
  }, [receipts]);

  const bankNames = useMemo(() => {
    const s = new Set<string>();
    bankAccounts.forEach((b) => s.add(b.name));
    receipts.forEach((r) => s.add(r.bankAccount));
    return Array.from(s).sort();
  }, [bankAccounts, receipts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return receipts.filter((r) => {
      if (yearFilter !== 'all' && String(r.year) !== yearFilter) return false;
      const cg = r.clientGroup || inferClientGroup(r.company);
      if (clientFilter !== 'all' && cg !== clientFilter) return false;
      if (bankFilter !== 'all' && r.bankAccount !== bankFilter) return false;
      if (q) {
        const hay = `${r.date} ${r.company} ${cg} ${r.bankAccount} ${r.ref} ${r.invoice} ${r.category} ${r.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [receipts, search, yearFilter, clientFilter, bankFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    [filtered]
  );
  const overallTotal = useMemo(
    () => receipts.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    [receipts]
  );

  const openCreateModal = () => {
    setDraft({
      ...EMPTY_DRAFT,
      bankAccount: bankAccounts[1]?.name || bankAccounts[0]?.name || EMPTY_DRAFT.bankAccount,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (r: PortfolioReceipt) => {
    setDraft({
      id: r.id,
      date: r.date,
      company: r.company,
      clientGroup: r.clientGroup || inferClientGroup(r.company),
      bankAccount: r.bankAccount,
      amount: String(r.amount),
      ref: r.ref || '',
      invoice: r.invoice || '',
      category: r.category || 'Salary / Contract',
      notes: r.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(draft.amount);
    if (!draft.company.trim() || !Number.isFinite(amt) || amt <= 0) return;

    setSaving(true);
    try {
      const { year, monthLabel } = extractYearAndMonth(draft.date);
      const clientGroup = draft.clientGroup.trim() || inferClientGroup(draft.company);

      if (draft.id) {
        const next = receipts.map((item) =>
          item.id === draft.id
            ? {
                ...item,
                date: draft.date.trim(),
                year,
                monthLabel,
                company: draft.company.trim(),
                clientGroup,
                bankAccount: draft.bankAccount.trim(),
                amount: Math.round(amt * 100) / 100,
                ref: draft.ref.trim(),
                invoice: draft.invoice.trim(),
                category: draft.category.trim() || 'Contract',
                notes: draft.notes.trim() || undefined,
              }
            : item
        );
        await onUpdateReceipts(next);
      } else {
        const created: PortfolioReceipt = {
          id: makePortfolioId('R'),
          date: draft.date.trim(),
          year,
          monthLabel,
          company: draft.company.trim(),
          clientGroup,
          bankAccount: draft.bankAccount.trim(),
          amount: Math.round(amt * 100) / 100,
          ref: draft.ref.trim(),
          invoice: draft.invoice.trim(),
          category: draft.category.trim() || 'Contract',
          notes: draft.notes.trim() || undefined,
          source: 'manual',
        };
        await onUpdateReceipts([...receipts, created]);
      }
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateReceipts(receipts.filter((r) => r.id !== id));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      const delSet = new Set(selectedIds);
      await onUpdateReceipts(receipts.filter((r) => !delSet.has(r.id)));
      setSelectedIds([]);
      setConfirmBulkDelete(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Date', 'Year', 'Company', 'Client Group', 'Bank Account', 'Amount (INR)', 'Ref', 'Invoice', 'Category', 'Source'];
    const rows = filtered.map((r) =>
      [
        r.date,
        r.year,
        r.company,
        r.clientGroup,
        r.bankAccount,
        r.amount,
        r.ref,
        r.invoice,
        r.category,
        r.source,
      ]
        .map(escapeCsvField)
        .join(',')
    );
    downloadTextFile(
      `zaboraa-income-receipts-${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8;'
    );
  };

  const openBankSync = async () => {
    setIsSyncOpen(true);
    setLoadingLedger(true);
    setSyncError(null);
    setPickedLedgerIds([]);
    try {
      const { transactions: txns } = await getTransactions({
        page: 1,
        pageSize: 200,
        filters: { txnType: 'income' },
      });
      const linkedSet = new Set(receipts.map((r) => r.linkedTransactionId).filter(Boolean));
      const candidates = txns.filter((t) => {
        if (!t.credit || t.credit <= 0 || t.is_self_transfer) return false;
        if (linkedSet.has(t.id)) return false;
        // Soft check against existing receipt with identical exact amount + ref
        const hasMatch = receipts.some(
          (r) =>
            Math.abs(r.amount - Number(t.credit || 0)) < 1 &&
            t.reference_number &&
            r.ref &&
            r.ref.toLowerCase().includes(t.reference_number.toLowerCase())
        );
        return !hasMatch;
      });
      setLedgerCredits(candidates.slice(0, 150));
    } catch (err: any) {
      setSyncError(err?.message || 'Unable to load bank ledger credits.');
    } finally {
      setLoadingLedger(false);
    }
  };

  const handleImportPickedLedger = async () => {
    if (pickedLedgerIds.length === 0) return;
    setSaving(true);
    try {
      const pickedSet = new Set(pickedLedgerIds);
      const newReceipts: PortfolioReceipt[] = ledgerCredits
        .filter((t) => pickedSet.has(t.id))
        .map((t) => {
          const isoParts = (t.txn_date || '').split('-');
          const formattedDate =
            isoParts.length === 3 ? `${isoParts[2]}/${isoParts[1]}/${isoParts[0]}` : t.txn_date;
          const { year, monthLabel } = extractYearAndMonth(formattedDate);
          const companyName = t.description || t.raw_description || 'Bank Credit';
          const bankLabel = t.account?.name || 'HDFC Bank';
          return {
            id: makePortfolioId('R-SYNC'),
            date: formattedDate,
            year,
            monthLabel,
            company: companyName,
            clientGroup: inferClientGroup(companyName),
            bankAccount: bankLabel,
            amount: Math.round(Number(t.credit || 0) * 100) / 100,
            ref: t.reference_number || '',
            invoice: '',
            category: t.category?.name || 'Synced Bank Credit',
            source: 'bank_sync',
            linkedTransactionId: t.id,
          };
        });

      await onUpdateReceipts([...receipts, ...newReceipts]);
      setIsSyncOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleAllVisible = () => {
    if (filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id))) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((r) => r.id));
    }
  };

  const hasFilters =
    search !== '' || yearFilter !== 'all' || clientFilter !== 'all' || bankFilter !== 'all';

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Consolidated Bank Income Receipts</CardTitle>
            <CardDescription>
              Bank amount is always truth · {filtered.length} of {receipts.length} rows shown · Filtered Total:{' '}
              <span className="font-semibold text-slate-900 dark:text-white font-tabular">
                {formatPortfolioINR(filteredTotal)}
              </span>{' '}
              (All-Time: <span className="font-tabular">{formatPortfolioINR(overallTotal)}</span>)
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={openBankSync}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Sync Bank Credits
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Receipt
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, ref, invoice, bank, notes..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter receipts by year"
              className="lg:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Years</option>
              {years.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              aria-label="Filter receipts by client"
              className="lg:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Clients</option>
              {clientGroups.map((cg) => (
                <option key={cg} value={cg}>
                  {cg}
                </option>
              ))}
            </select>

            <select
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              aria-label="Filter receipts by bank"
              className="lg:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Banks</option>
              {bankNames.map((bn) => (
                <option key={bn} value={bn}>
                  {bn}
                </option>
              ))}
            </select>

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setYearFilter('all');
                  setClientFilter('all');
                  setBankFilter('all');
                  onClearInitialFilter?.();
                }}
                className="lg:col-span-1"
              >
                Clear
              </Button>
            )}
          </div>

          {/* Bulk Selection Actions */}
          {selectedIds.length > 0 && (
            <div className="px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200 font-tabular">
                {selectedIds.length} receipt{selectedIds.length === 1 ? '' : 's'} selected
              </span>
              {confirmBulkDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-red-600 dark:text-red-400 font-medium">
                    Confirm delete {selectedIds.length} rows?
                  </span>
                  <Button variant="destructive" size="sm" onClick={handleBulkDelete} isLoading={saving}>
                    Delete
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setConfirmBulkDelete(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmBulkDelete(true)}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Delete Selected
                </Button>
              )}
            </div>
          )}

          {/* Data Table */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-left w-8">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id))}
                      onChange={toggleAllVisible}
                      aria-label="Select all visible receipts"
                    />
                  </th>
                  <th className="py-2.5 px-3 text-left font-medium">Date</th>
                  <th className="py-2.5 px-3 text-left font-medium">Company / Source</th>
                  <th className="py-2.5 px-3 text-left font-medium">Bank Account</th>
                  <th className="py-2.5 px-3 text-left font-medium">Ref / Invoice</th>
                  <th className="py-2.5 px-3 text-right font-medium">Bank Amount</th>
                  <th className="py-2.5 px-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      No income receipts match these filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const isDeleting = confirmDeleteId === r.id;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 align-top">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                              )
                            }
                            aria-label={`Select ${r.company}`}
                          />
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap font-tabular text-slate-700 dark:text-slate-300">
                          {r.date}
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {r.company}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {r.clientGroup} · {r.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-600 dark:text-slate-300">
                          {r.bankAccount}
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                          <div>{r.ref || '—'}</div>
                          {r.invoice && <div className="text-slate-400">{r.invoice}</div>}
                        </td>
                        <td className="py-2.5 px-3 align-top text-right font-semibold text-slate-900 dark:text-white font-tabular whitespace-nowrap">
                          {formatPortfolioINR(r.amount)}
                        </td>
                        <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                          {isDeleting ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(r.id)}
                                className="text-red-600 font-semibold hover:underline cursor-pointer"
                              >
                                Confirm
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
                                onClick={() => openEditModal(r)}
                                className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                title="Edit receipt"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(r.id)}
                                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                                title="Delete receipt"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit Receipt Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                {draft.id ? 'Edit Income Receipt' : 'Add Bank Income Receipt'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDraft} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Date (DD/MM/YYYY)</span>
                  <input
                    type="text"
                    required
                    value={draft.date}
                    onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
                    placeholder="01/12/2026"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Bank Amount (₹ Truth)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={draft.amount}
                    onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Company / Source</span>
                  <input
                    type="text"
                    required
                    value={draft.company}
                    onChange={(e) => setDraft((d) => ({ ...d, company: e.target.value }))}
                    placeholder="e.g. Ebla — Qatar"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Client Rollup Group</span>
                  <input
                    type="text"
                    value={draft.clientGroup}
                    onChange={(e) => setDraft((d) => ({ ...d, clientGroup: e.target.value }))}
                    placeholder="Auto-detected if blank"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Bank Account</span>
                  <select
                    value={draft.bankAccount}
                    onChange={(e) => setDraft((d) => ({ ...d, bankAccount: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {bankNames.map((bn) => (
                      <option key={bn} value={bn}>
                        {bn}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Ref / UTR</span>
                  <input
                    type="text"
                    value={draft.ref}
                    onChange={(e) => setDraft((d) => ({ ...d, ref: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Invoice / Note</span>
                  <input
                    type="text"
                    value={draft.invoice}
                    onChange={(e) => setDraft((d) => ({ ...d, invoice: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  {draft.id ? 'Save Changes' : 'Add Receipt'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sync from Bank Ledger Modal */}
      {isSyncOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  Import Deposits from Bank Ledger
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pull new non-transfer credit deposits from imported bank statements & Gmail sync.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSyncOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              {syncError && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
                  {syncError}
                </div>
              )}

              {loadingLedger ? (
                <div className="py-10 text-center text-slate-500">Scanning bank ledger credits...</div>
              ) : ledgerCredits.length === 0 ? (
                <div className="py-10 text-center text-slate-500">
                  No unlinked non-transfer credit transactions found in your ledger.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {ledgerCredits.map((tx) => {
                    const checked = pickedLedgerIds.includes(tx.id);
                    return (
                      <label
                        key={tx.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setPickedLedgerIds((prev) =>
                                prev.includes(tx.id)
                                  ? prev.filter((x) => x !== tx.id)
                                  : [...prev, tx.id]
                              )
                            }
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {tx.description || tx.raw_description}
                            </div>
                            <div className="text-[11px] text-slate-500 font-tabular">
                              {tx.txn_date} · {tx.account?.name || 'Account'} · {tx.reference_number || 'No Ref'}
                            </div>
                          </div>
                        </div>
                        <span className="font-semibold font-tabular text-emerald-700 dark:text-emerald-400 shrink-0">
                          {formatPortfolioINR(tx.credit)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-tabular">
                {pickedLedgerIds.length} selected to import
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsSyncOpen(false)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={pickedLedgerIds.length === 0}
                  isLoading={saving}
                  onClick={handleImportPickedLedger}
                  leftIcon={<Check className="w-3.5 h-3.5" />}
                >
                  Import Selected
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
