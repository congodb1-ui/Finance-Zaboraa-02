import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import type {
  ComputedPortfolioSummary,
  PortfolioBankAccount,
  PortfolioExpectedPayment,
  PortfolioReceipt,
} from '../../types/portfolio';
import { extractYearAndMonth, inferClientGroup } from '../../lib/portfolio/v35-seed';
import { formatPortfolioINR, makePortfolioId } from './formatters';
import { Plus, CheckCircle2, Pencil, Trash2, X, Clock } from 'lucide-react';

interface PortfolioExpectedTabProps {
  expectedPayments: PortfolioExpectedPayment[];
  receipts: PortfolioReceipt[];
  bankAccounts: PortfolioBankAccount[];
  summary: ComputedPortfolioSummary;
  onUpdatePortfolio: (nextExpected: PortfolioExpectedPayment[], nextReceipts: PortfolioReceipt[]) => Promise<void>;
}

export const PortfolioExpectedTab: React.FC<PortfolioExpectedTabProps> = ({
  expectedPayments,
  receipts,
  bankAccounts,
  summary,
  onUpdatePortfolio,
}) => {
  const [editingItem, setEditingItem] = useState<PortfolioExpectedPayment | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<PortfolioExpectedPayment | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states for Add / Edit Expected
  const [company, setCompany] = useState('');
  const [projectName, setProjectName] = useState('');
  const [expectedAmount, setExpectedAmount] = useState('');
  const [targetBank, setTargetBank] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');

  // Form states for Mark as Received (Bank amount wins)
  const [recDate, setRecDate] = useState(new Date().toLocaleDateString('en-GB'));
  const [recAmount, setRecAmount] = useState('');
  const [recBank, setRecBank] = useState(bankAccounts[1]?.name || bankAccounts[0]?.name || 'Wasim — HDFC Saving');
  const [recRef, setRecRef] = useState('');
  const [recInvoice, setRecInvoice] = useState('');

  const pendingItems = expectedPayments.filter((p) => p.status === 'expected');
  const receivedItems = expectedPayments.filter((p) => p.status === 'received');

  const openAdd = () => {
    setEditingItem(null);
    setCompany('');
    setProjectName('');
    setExpectedAmount('');
    setTargetBank('To be received (HDFC Saving expected)');
    setExpectedDate('');
    setNotes('');
    setIsAddOpen(true);
  };

  const openEdit = (item: PortfolioExpectedPayment) => {
    setEditingItem(item);
    setCompany(item.company);
    setProjectName(item.projectName);
    setExpectedAmount(String(item.expectedAmount));
    setTargetBank(item.targetBank);
    setExpectedDate(item.expectedDate || '');
    setNotes(item.notes || '');
    setIsAddOpen(true);
  };

  const handleSaveExpected = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expectedAmount);
    if (!company.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setSaving(true);
    try {
      if (editingItem) {
        const next = expectedPayments.map((p) =>
          p.id === editingItem.id
            ? {
                ...p,
                company: company.trim(),
                projectName: projectName.trim() || company.trim(),
                expectedAmount: Math.round(amt * 100) / 100,
                targetBank: targetBank.trim(),
                expectedDate: expectedDate.trim() || undefined,
                notes: notes.trim() || undefined,
              }
            : p
        );
        await onUpdatePortfolio(next, receipts);
      } else {
        const created: PortfolioExpectedPayment = {
          id: makePortfolioId('EXP'),
          company: company.trim(),
          projectName: projectName.trim() || company.trim(),
          expectedAmount: Math.round(amt * 100) / 100,
          statusLabel: 'Expected / Ongoing Project',
          targetBank: targetBank.trim() || 'HDFC Bank',
          status: 'expected',
          expectedDate: expectedDate.trim() || undefined,
          notes: notes.trim() || undefined,
        };
        await onUpdatePortfolio([...expectedPayments, created], receipts);
      }
      setIsAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openReceiveModal = (item: PortfolioExpectedPayment) => {
    setReceiveTarget(item);
    setRecDate(new Date().toLocaleDateString('en-GB'));
    setRecAmount(String(item.expectedAmount));
    setRecBank(bankAccounts[1]?.name || bankAccounts[0]?.name || 'Wasim — HDFC Saving');
    setRecRef('');
    setRecInvoice('');
  };

  const handleMarkReceived = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    const bankAmt = Number(recAmount);
    if (!Number.isFinite(bankAmt) || bankAmt <= 0 || !recDate.trim()) return;

    setSaving(true);
    try {
      const { year, monthLabel } = extractYearAndMonth(recDate);
      const newReceiptId = makePortfolioId('R-EXP');
      const newReceipt: PortfolioReceipt = {
        id: newReceiptId,
        date: recDate.trim(),
        year,
        monthLabel,
        company: receiveTarget.company,
        clientGroup: inferClientGroup(receiveTarget.company),
        bankAccount: recBank.trim(),
        amount: Math.round(bankAmt * 100) / 100,
        ref: recRef.trim(),
        invoice: recInvoice.trim(),
        category: 'Salary / Contract',
        notes: `Converted from Expected (${receiveTarget.projectName})`,
        source: 'expected_converted',
      };

      const nextExpected = expectedPayments.map((p) =>
        p.id === receiveTarget.id
          ? {
              ...p,
              status: 'received' as const,
              statusLabel: 'Received & Moved to Bank Income',
              receivedDate: recDate.trim(),
              receivedAmount: Math.round(bankAmt * 100) / 100,
              receivedBank: recBank.trim(),
              receivedRef: recRef.trim(),
              receivedInvoice: recInvoice.trim(),
              linkedReceiptId: newReceiptId,
            }
          : p
      );

      await onUpdatePortfolio(nextExpected, [...receipts, newReceipt]);
      setReceiveTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpected = async (id: string) => {
    setSaving(true);
    try {
      await onUpdatePortfolio(
        expectedPayments.filter((p) => p.id !== id),
        receipts
      );
      setConfirmDeleteId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Expected / Ongoing Total</p>
          <p className="mt-1 font-heading font-bold text-2xl text-amber-700 dark:text-amber-400 font-tabular">
            {formatPortfolioINR(summary.totalExpectedPending)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Isolated from Bank Income</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Converted to Bank Income</p>
          <p className="mt-1 font-heading font-bold text-2xl text-emerald-700 dark:text-emerald-400 font-tabular">
            {formatPortfolioINR(summary.totalExpectedReceived)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{receivedItems.length} milestones landed</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Projected Bank Income</p>
          <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.projectedTotalIfExpectedReceived)}
          </p>
          <p className="mt-1 text-xs text-slate-500">If all pending amounts land</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Projected Total w/ Opening</p>
          <p className="mt-1 font-heading font-bold text-2xl text-indigo-600 dark:text-indigo-400 font-tabular">
            {formatPortfolioINR(summary.projectedWithOpening)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Includes ₹16,00,000 pre-2023 saving</p>
        </Card>
      </div>

      {/* Pending / Expected Table */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Ongoing Expected Pipeline</CardTitle>
            <CardDescription>
              Rule: Bank amount wins when received. Marking received moves actual INR credit into Consolidated Receipts and updates Donation + Living.
            </CardDescription>
          </div>
          <Button variant="primary" size="sm" onClick={openAdd} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Add Expected Project
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 text-left font-medium">Project / Client</th>
                  <th className="py-2.5 px-4 text-left font-medium">Target Bank / Notes</th>
                  <th className="py-2.5 px-4 text-left font-medium">Status</th>
                  <th className="py-2.5 px-4 text-right font-medium">Expected Amount</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {pendingItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No ongoing expected projects. Click &quot;Add Expected Project&quot; to track new pipeline milestones.
                    </td>
                  </tr>
                ) : (
                  pendingItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{item.company}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.projectName}
                          {item.expectedDate ? ` · ETA ${item.expectedDate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div>{item.targetBank}</div>
                        {item.notes && <div className="text-[11px] text-slate-400 mt-0.5">{item.notes}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          Expected
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                        {formatPortfolioINR(item.expectedAmount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <span className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpected(item.id)}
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
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openReceiveModal(item)}
                              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Mark Received
                            </Button>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                              title="Edit expected item"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                              title="Remove expected item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Received / Converted History */}
      {receivedItems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Converted to Bank Income</CardTitle>
            <CardDescription>
              Historical expected items settled into verified bank receipts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-4 text-left font-medium">Project</th>
                    <th className="py-2 px-4 text-left font-medium">Bank Date & Account</th>
                    <th className="py-2 px-4 text-right font-medium">Expected</th>
                    <th className="py-2 px-4 text-right font-medium">Actual Bank Truth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receivedItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                        {item.company} · {item.projectName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 font-tabular">
                        {item.receivedDate} · {item.receivedBank}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-500 font-tabular">
                        {formatPortfolioINR(item.expectedAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-emerald-700 dark:text-emerald-400 font-tabular">
                        {formatPortfolioINR(item.receivedAmount ?? item.expectedAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Add / Edit Expected Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                {editingItem ? 'Edit Expected Payment' : 'Add Expected Project'}
              </h3>
              <button type="button" onClick={() => setIsAddOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExpected} className="p-5 space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Client / Company</span>
                <input
                  type="text"
                  required
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Project / Milestone Name</span>
                <input
                  type="text"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Expected Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={expectedAmount}
                    onChange={(e) => setExpectedAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Target ETA (Optional)</span>
                  <input
                    type="text"
                    placeholder="e.g. Jan 2027"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Expected Bank Account</span>
                <input
                  type="text"
                  value={targetBank}
                  onChange={(e) => setTargetBank(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Notes</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Save Expected Item
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark as Received Modal (Bank Amount Wins) */}
      {receiveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  Convert Expected Payment to Income
                </h3>
                <p className="text-xs text-slate-500">
                  {receiveTarget.company} · Expected {formatPortfolioINR(receiveTarget.expectedAmount)}
                </p>
              </div>
              <button type="button" onClick={() => setReceiveTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleMarkReceived} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Actual Bank Date</span>
                  <input
                    type="text"
                    required
                    value={recDate}
                    onChange={(e) => setRecDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Actual Bank Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Received Bank Account</span>
                <select
                  value={recBank}
                  onChange={(e) => setRecBank(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Bank Ref / UTR</span>
                  <input
                    type="text"
                    value={recRef}
                    onChange={(e) => setRecRef(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Invoice Ref</span>
                  <input
                    type="text"
                    value={recInvoice}
                    onChange={(e) => setRecInvoice(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setReceiveTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Confirm & Record Income
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
