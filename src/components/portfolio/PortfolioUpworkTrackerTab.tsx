import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import type {
  PortfolioReconciliationRow,
  PortfolioTrackerItem,
  PortfolioUpworkClient,
  PortfolioUpworkSummary,
} from '../../types/portfolio';
import { formatPortfolioINR, formatPortfolioUSD, makePortfolioId } from './formatters';
import { Plus, CheckCircle2, Trash2, Pencil, X } from 'lucide-react';

interface PortfolioUpworkTrackerTabProps {
  mode: 'upwork' | 'tracker';
  upwork: PortfolioUpworkSummary;
  trackerItems: PortfolioTrackerItem[];
  trackerReconciliation: PortfolioReconciliationRow[];
  onUpdateUpwork: (nextUpwork: PortfolioUpworkSummary) => Promise<void>;
  onUpdateTracker: (
    nextItems: PortfolioTrackerItem[],
    nextReconciliation: PortfolioReconciliationRow[]
  ) => Promise<void>;
}

export const PortfolioUpworkTrackerTab: React.FC<PortfolioUpworkTrackerTabProps> = ({
  mode,
  upwork,
  trackerItems,
  trackerReconciliation,
  onUpdateUpwork,
  onUpdateTracker,
}) => {
  const [saving, setSaving] = useState(false);

  // Upwork Client Modal
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<PortfolioUpworkClient | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientUsd, setClientUsd] = useState('');

  // New Tracker Item
  const [newCode, setNewCode] = useState('');
  const [newText, setNewText] = useState('');

  // New Reconciliation Row
  const [isRecModalOpen, setIsRecModalOpen] = useState(false);
  const [recItemName, setRecItemName] = useState('');
  const [recTrackerAmt, setRecTrackerAmt] = useState('');
  const [recBankAmt, setRecBankAmt] = useState('');
  const [recStatus, setRecStatus] = useState<PortfolioReconciliationRow['status']>('matched');
  const [recNote, setRecNote] = useState('');

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const usd = Number(clientUsd);
    if (!clientName.trim() || !Number.isFinite(usd)) return;
    setSaving(true);
    try {
      const nextClients = editingClient
        ? upwork.clients.map((c) =>
            c.id === editingClient.id ? { ...c, client: clientName.trim(), netUsd: usd } : c
          )
        : [...upwork.clients, { id: makePortfolioId('UPW'), client: clientName.trim(), netUsd: usd }];
      await onUpdateUpwork({ ...upwork, clients: nextClients });
      setIsClientModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClient = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateUpwork({
        ...upwork,
        clients: upwork.clients.filter((c) => c.id !== id),
      });
    } finally {
      setSaving(false);
    }
  };


  const handleAddTrackerItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    setSaving(true);
    try {
      const created: PortfolioTrackerItem = {
        id: makePortfolioId('TRK'),
        code: newCode.trim() || undefined,
        text: newText.trim(),
        status: 'open',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      await onUpdateTracker([created, ...trackerItems], trackerReconciliation);
      setNewCode('');
      setNewText('');
    } finally {
      setSaving(false);
    }
  };

  const handleResolveTrackerItem = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateTracker(
        trackerItems.filter((it) => it.id !== id),
        trackerReconciliation
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrackerItem = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateTracker(
        trackerItems.filter((it) => it.id !== id),
        trackerReconciliation
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const trk = Number(recTrackerAmt);
    const bnk = Number(recBankAmt);
    if (!recItemName.trim() || !Number.isFinite(trk) || !Number.isFinite(bnk)) return;
    setSaving(true);
    try {
      const created: PortfolioReconciliationRow = {
        id: makePortfolioId('REC'),
        item: recItemName.trim(),
        trackerAmount: trk,
        bankAmount: bnk,
        status: Math.abs(bnk - trk) < 2 ? 'matched' : recStatus,
        note: recNote.trim() || undefined,
      };
      await onUpdateTracker(trackerItems, [...trackerReconciliation, created]);
      setIsRecModalOpen(false);
      setRecItemName('');
      setRecTrackerAmt('');
      setRecBankAmt('');
      setRecNote('');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'upwork') {
    const clientsTotalUsd = upwork.clients.reduce((s, c) => s + Number(c.netUsd || 0), 0);

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Upwork Gross Earnings</p>
            <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
              {formatPortfolioUSD(upwork.grossEarningsUsd)}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-tabular">
              Refund {formatPortfolioUSD(upwork.refundUsd)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Net Earnings (USD)</p>
            <p className="mt-1 font-heading font-bold text-2xl text-indigo-600 dark:text-indigo-400 font-tabular">
              {formatPortfolioUSD(upwork.netEarningsUsd)}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-tabular">
              Withdrawn {formatPortfolioUSD(upwork.withdrawalsUsd)} · Connects {formatPortfolioUSD(upwork.connectsUsd)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Banked INR (40 NEFTs HDFC 3597)</p>
            <p className="mt-1 font-heading font-bold text-2xl text-emerald-700 dark:text-emerald-400 font-tabular">
              {formatPortfolioINR(upwork.bankedInr)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Transfer verification · Never double-counted</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Upwork Account Balance</p>
            <p className="mt-1 font-heading font-bold text-2xl text-slate-900 dark:text-white font-tabular">
              {formatPortfolioUSD(upwork.balanceUsd)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {upwork.clients.length} active historical clients
            </p>
          </Card>
        </div>

        {/* Upwork Clients Breakdown */}
        <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Upwork Client Breakdown (USD)</CardTitle>
                <CardDescription>
                  Total across {upwork.clients.length} clients: {formatPortfolioUSD(clientsTotalUsd)}
                </CardDescription>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingClient(null);
                  setClientName('');
                  setClientUsd('');
                  setIsClientModalOpen(true);
                }}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Client
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3 text-left font-medium">Client</th>
                      <th className="py-2 px-3 text-right font-medium">Share</th>
                      <th className="py-2 px-3 text-right font-medium">Net USD</th>
                      <th className="py-2 px-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {upwork.clients.map((c) => {
                      const pct = clientsTotalUsd > 0 ? (c.netUsd / clientsTotalUsd) * 100 : 0;
                      return (
                        <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{c.client}</td>
                          <td className="py-2.5 px-3 text-right font-tabular text-slate-500">{pct.toFixed(1)}%</td>
                          <td className="py-2.5 px-3 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                            {formatPortfolioUSD(c.netUsd)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingClient(c);
                                setClientName(c.client);
                                setClientUsd(String(c.netUsd));
                                setIsClientModalOpen(true);
                              }}
                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClient(c.id)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

        {/* Upwork Client Modal */}
        {isClientModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  {editingClient ? 'Edit Upwork Client' : 'Add Upwork Client'}
                </h3>
                <button type="button" onClick={() => setIsClientModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveClient} className="p-5 space-y-3 text-xs">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Client Name</span>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Net Earnings (USD)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={clientUsd}
                    onChange={(e) => setClientUsd(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setIsClientModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Save
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Tracker Mode
  const openItems = trackerItems.filter((it) => it.status === 'open');

  return (
    <div className="space-y-6">
      {/* Open Items */}
      <Card>
        <CardHeader>
          <CardTitle>Open Decisions & Pending Verifications ({openItems.length})</CardTitle>
          <CardDescription>
            Track pending checks and decisions (mark resolved when complete).
          </CardDescription>
        </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddTrackerItem} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Code"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="sm:w-24 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Add new open audit item or decision..."
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                Add Open Item
              </Button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {openItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">All open items resolved.</div>
              ) : (
                openItems.map((it) => (
                  <div key={it.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div>
                      {it.code && (
                        <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 mr-2">
                          {it.code}
                        </span>
                      )}
                      <span className="text-slate-800 dark:text-slate-200">{it.text}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleResolveTrackerItem(it.id)}
                        className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded cursor-pointer"
                        title="Resolve and remove"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrackerItem(it.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

      {/* Tracker vs Bank Amount Reconciliation Table */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Tracker vs Bank Amount Reconciliation</CardTitle>
            <CardDescription>
              Rule: Tracker vs Bank differences under ₹2 are automatically treated as matched · Bank amount is truth.
            </CardDescription>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setIsRecModalOpen(true)} leftIcon={<Plus className="w-3.5 h-3.5" />}>
            Add Comparison
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-4 text-left font-medium">Entry</th>
                  <th className="py-2.5 px-4 text-right font-medium">Tracker Amount</th>
                  <th className="py-2.5 px-4 text-right font-medium">Bank Truth</th>
                  <th className="py-2.5 px-4 text-right font-medium">Diff</th>
                  <th className="py-2.5 px-4 text-left font-medium">Ruling & Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {trackerReconciliation.map((row) => {
                  const diff = row.bankAmount - row.trackerAmount;
                  const underTwoRupees = Math.abs(diff) < 2;
                  return (
                    <tr key={row.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{row.item}</td>
                      <td className="py-2.5 px-4 text-right font-tabular text-slate-600 dark:text-slate-300">
                        {formatPortfolioINR(row.trackerAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                        {formatPortfolioINR(row.bankAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-tabular text-slate-600 dark:text-slate-300">
                        {formatPortfolioINR(diff, { showSign: true })}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 mr-1.5">
                          {underTwoRupees ? 'Matched (< ₹2)' : row.status.toUpperCase()}
                        </span>
                        {row.note && <span>· {row.note}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Add Reconciliation Modal */}
      {isRecModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                Add Tracker vs Bank Check
              </h3>
              <button type="button" onClick={() => setIsRecModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRecRow} className="p-5 space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Item / Period</span>
                <input
                  type="text"
                  required
                  value={recItemName}
                  onChange={(e) => setRecItemName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Tracker Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={recTrackerAmt}
                    onChange={(e) => setRecTrackerAmt(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Bank Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={recBankAmt}
                    onChange={(e) => setRecBankAmt(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Status</span>
                <select
                  value={recStatus}
                  onChange={(e) => setRecStatus(e.target.value as PortfolioReconciliationRow['status'])}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="matched">Matched (Bank is Truth)</option>
                  <option value="fixed">Fixed</option>
                  <option value="open">Open Investigation</option>
                </select>
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Audit Note</span>
                <input
                  type="text"
                  value={recNote}
                  onChange={(e) => setRecNote(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsRecModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Save Check
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
