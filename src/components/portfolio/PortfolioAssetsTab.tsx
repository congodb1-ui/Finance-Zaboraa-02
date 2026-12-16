import React, { useMemo, useState } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import type {
  ComputedPortfolioSummary,
  PortfolioAsset,
  PortfolioAssetLineItem,
  PortfolioAssetType,
} from '../../types/portfolio';
import { computeAssetTotals, computeRealEstateBreakdown } from '../../lib/portfolio/calculations';
import { formatPortfolioINR, formatGrams, makePortfolioId } from './formatters';
import {
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  X,
  Building,
  Gem,
  Car,
  Wallet,
} from 'lucide-react';

interface PortfolioAssetsTabProps {
  assets: PortfolioAsset[];
  summary: ComputedPortfolioSummary;
  onUpdateAssets: (nextAssets: PortfolioAsset[]) => Promise<void>;
}

const ASSET_TYPE_LABELS: Record<PortfolioAssetType, string> = {
  real_estate: 'Real Estate & Land',
  jewellery: 'Jewellery (Gold & Silver)',
  vehicle: 'Vehicles',
  loan_receivable: 'Loans Receivable',
  other: 'Other Capital Assets',
};

export const PortfolioAssetsTab: React.FC<PortfolioAssetsTabProps> = ({
  assets,
  summary,
  onUpdateAssets,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | PortfolioAssetType>('all');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  // Asset Add/Edit Modal
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<PortfolioAsset | null>(null);
  const [assetType, setAssetType] = useState<PortfolioAssetType>('real_estate');
  const [assetName, setAssetName] = useState('');
  const [assetSubtitle, setAssetSubtitle] = useState('');
  const [assetStatus, setAssetStatus] = useState<PortfolioAsset['status']>('active');
  const [assetContractVal, setAssetContractVal] = useState('');
  const [assetPaidVal, setAssetPaidVal] = useState('');
  const [assetIncludeTotal, setAssetIncludeTotal] = useState(true);
  const [assetNotes, setAssetNotes] = useState('');

  // Line Item Add/Edit Modal
  const [lineTargetAsset, setLineTargetAsset] = useState<PortfolioAsset | null>(null);
  const [editingLine, setEditingLine] = useState<PortfolioAssetLineItem | null>(null);
  const [liGroup, setLiGroup] = useState('');
  const [liDate, setLiDate] = useState('');
  const [liLabel, setLiLabel] = useState('');
  const [liPayee, setLiPayee] = useState('');
  const [liMode, setLiMode] = useState('');
  const [liAmount, setLiAmount] = useState('');
  const [liInvoice, setLiInvoice] = useState('');
  const [liWeight, setLiWeight] = useState('');
  const [liRate, setLiRate] = useState('');
  const [liPreGst, setLiPreGst] = useState('');
  const [liCgst, setLiCgst] = useState('');
  const [liSgst, setLiSgst] = useState('');

  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  const [confirmDeleteLineKey, setConfirmDeleteLineKey] = useState<string | null>(null);

  const visibleAssets = useMemo(() => {
    if (typeFilter === 'all') return assets;
    return assets.filter((a) => a.assetType === typeFilter);
  }, [assets, typeFilter]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openAddAssetModal = () => {
    setEditingAsset(null);
    setAssetType('real_estate');
    setAssetName('');
    setAssetSubtitle('');
    setAssetStatus('active');
    setAssetContractVal('');
    setAssetPaidVal('');
    setAssetIncludeTotal(true);
    setAssetNotes('');
    setIsAssetModalOpen(true);
  };

  const openEditAssetModal = (a: PortfolioAsset) => {
    setEditingAsset(a);
    setAssetType(a.assetType);
    setAssetName(a.name);
    setAssetSubtitle(a.subtitle);
    setAssetStatus(a.status);
    setAssetContractVal(String(a.totalContractValue));
    setAssetPaidVal(String(a.paidAmount));
    setAssetIncludeTotal(a.includeInAssetsTotal);
    setAssetNotes(a.notes || '');
    setIsAssetModalOpen(true);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim()) return;
    setSaving(true);
    try {
      const contract = Math.round((Number(assetContractVal) || 0) * 100) / 100;
      const paid = Math.round((Number(assetPaidVal) || contract) * 100) / 100;
      const balance = Math.max(0, contract - paid);

      if (editingAsset) {
        const next = assets.map((a) =>
          a.id === editingAsset.id
            ? {
                ...a,
                assetType,
                name: assetName.trim(),
                subtitle: assetSubtitle.trim(),
                status: assetStatus,
                totalContractValue: contract,
                paidAmount: paid,
                balanceDue: balance,
                includeInAssetsTotal: assetIncludeTotal,
                notes: assetNotes.trim() || undefined,
              }
            : a
        );
        await onUpdateAssets(next);
      } else {
        const created: PortfolioAsset = {
          id: makePortfolioId('ASSET'),
          assetType,
          name: assetName.trim(),
          subtitle: assetSubtitle.trim() || ASSET_TYPE_LABELS[assetType],
          status: assetStatus,
          totalContractValue: contract,
          paidAmount: paid,
          balanceDue: balance,
          includeInAssetsTotal: assetType === 'loan_receivable' ? false : assetIncludeTotal,
          notes: assetNotes.trim() || undefined,
          lineItems:
            paid > 0
              ? [
                  {
                    id: makePortfolioId('LI'),
                    group: assetType === 'real_estate' ? 'Installment' : 'Purchase',
                    label: assetName.trim(),
                    amount: paid,
                  },
                ]
              : [],
        };
        await onUpdateAssets([...assets, created]);
      }
      setIsAssetModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    setSaving(true);
    try {
      await onUpdateAssets(assets.filter((a) => a.id !== id));
      setConfirmDeleteAssetId(null);
    } finally {
      setSaving(false);
    }
  };

  const openAddLineModal = (asset: PortfolioAsset, presetGroup?: string) => {
    setLineTargetAsset(asset);
    setEditingLine(null);
    setLiGroup(
      presetGroup ||
        (asset.assetType === 'jewellery'
          ? 'Silver'
          : asset.status === 'under_construction'
          ? 'Installment'
          : asset.assetType === 'real_estate'
          ? 'White Payment'
          : asset.assetType === 'vehicle'
          ? 'Maintenance'
          : 'Purchase')
    );
    setLiDate('');
    setLiLabel('');
    setLiPayee('');
    setLiMode('');
    setLiAmount('');
    setLiInvoice('');
    setLiWeight('');
    setLiRate('');
    setLiPreGst('');
    setLiCgst('');
    setLiSgst('');
  };

  const openEditLineModal = (asset: PortfolioAsset, li: PortfolioAssetLineItem) => {
    setLineTargetAsset(asset);
    setEditingLine(li);
    setLiGroup(li.group || '');
    setLiDate(li.date || '');
    setLiLabel(li.label || '');
    setLiPayee(li.payeeOrCustomer || '');
    setLiMode(li.paymentMode || '');
    setLiAmount(String(li.amount));
    setLiInvoice(li.invoiceNo || '');
    setLiWeight(li.weightGrams ? String(li.weightGrams) : '');
    setLiRate(li.rate || '');
    setLiPreGst(li.preGst ? String(li.preGst) : '');
    setLiCgst(li.cgst ? String(li.cgst) : '');
    setLiSgst(li.sgst ? String(li.sgst) : '');
  };

  const handleSaveLineItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lineTargetAsset || !liLabel.trim()) return;
    const amt = Number(liAmount);
    if (!Number.isFinite(amt)) return;

    setSaving(true);
    try {
      const nextItem: PortfolioAssetLineItem = {
        id: editingLine ? editingLine.id : makePortfolioId('LI'),
        group: liGroup.trim() || 'Item',
        date: liDate.trim() || undefined,
        label: liLabel.trim(),
        payeeOrCustomer: liPayee.trim() || undefined,
        paymentMode: liMode.trim() || undefined,
        amount: Math.round(amt * 100) / 100,
        invoiceNo: liInvoice.trim() || undefined,
        weightGrams: liWeight ? Number(liWeight) : undefined,
        rate: liRate.trim() || undefined,
        preGst: liPreGst ? Number(liPreGst) : undefined,
        cgst: liCgst ? Number(liCgst) : undefined,
        sgst: liSgst ? Number(liSgst) : undefined,
      };

      const nextAssets = assets.map((a) => {
        if (a.id !== lineTargetAsset.id) return a;
        const nextItems = editingLine
          ? a.lineItems.map((x) => (x.id === editingLine.id ? nextItem : x))
          : [...a.lineItems, nextItem];
        const updatedAsset: PortfolioAsset = { ...a, lineItems: nextItems };
        const recalculated = computeAssetTotals(updatedAsset);
        return {
          ...updatedAsset,
          paidAmount: recalculated.paidAmount,
          totalContractValue: recalculated.totalContractValue,
          balanceDue: recalculated.balanceDue,
        };
      });

      await onUpdateAssets(nextAssets);
      setLineTargetAsset(null);
      setEditingLine(null);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLineItem = async (assetId: string, lineId: string) => {
    setSaving(true);
    try {
      const nextAssets = assets.map((a) => {
        if (a.id !== assetId) return a;
        const nextItems = a.lineItems.filter((x) => x.id !== lineId);
        const updatedAsset: PortfolioAsset = { ...a, lineItems: nextItems };
        const recalculated = computeAssetTotals(updatedAsset);
        return {
          ...updatedAsset,
          paidAmount: recalculated.paidAmount,
          totalContractValue: recalculated.totalContractValue,
          balanceDue: recalculated.balanceDue,
        };
      });
      await onUpdateAssets(nextAssets);
      setConfirmDeleteLineKey(null);
    } finally {
      setSaving(false);
    }
  };

  const getTypeIcon = (type: PortfolioAssetType) => {
    switch (type) {
      case 'real_estate':
        return <Building className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'jewellery':
        return <Gem className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'vehicle':
        return <Car className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      default:
        return <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Real Estate (Paid)</p>
          <p className="mt-1 font-heading font-bold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.assetsByType.realEstate)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Flats B-401 + C-1104</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Jeweller (Gold + Silver)</p>
          <p className="mt-1 font-heading font-bold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.assetsByType.jewellery)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-tabular">
            {formatGrams(summary.jewellerTotals.goldWeightGrams)} Au · {formatGrams(summary.jewellerTotals.silverTotalWeightGrams)} Ag
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Vehicles</p>
          <p className="mt-1 font-heading font-bold text-xl text-slate-900 dark:text-white font-tabular">
            {formatPortfolioINR(summary.assetsByType.vehicles)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">GLC 220d + Jupiter</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Assets Held</p>
          <p className="mt-1 font-heading font-bold text-xl text-indigo-600 dark:text-indigo-400 font-tabular">
            {formatPortfolioINR(summary.totalAssetsPaid)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Paid capital</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Loans Receivable</p>
          <p className="mt-1 font-heading font-bold text-xl text-emerald-700 dark:text-emerald-400 font-tabular">
            {formatPortfolioINR(summary.loansReceivable)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Afaz Shaikh</p>
        </Card>
      </div>

      {/* Toolbar: Category Filter + Add New Asset */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {(
            [
              { key: 'all', label: 'All Assets' },
              { key: 'real_estate', label: 'Flats & Land' },
              { key: 'jewellery', label: 'Jewellery' },
              { key: 'vehicle', label: 'Vehicles' },
              { key: 'loan_receivable', label: 'Loans' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setTypeFilter(f.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === f.key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button variant="primary" size="sm" onClick={openAddAssetModal} leftIcon={<Plus className="w-3.5 h-3.5" />}>
          Add New Asset / Property
        </Button>
      </div>

      {/* Expandable Asset Cards */}
      <div className="space-y-4">
        {visibleAssets.map((asset) => {
          const totals = computeAssetTotals(asset);
          const isCollapsed = !!collapsedIds[asset.id];
          const pctPaid =
            totals.totalContractValue > 0
              ? Math.min(100, Math.round((totals.paidAmount / totals.totalContractValue) * 10000) / 100)
              : 100;

          return (
            <Card key={asset.id} className="overflow-hidden">
              <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 mt-0.5">
                    {getTypeIcon(asset.assetType)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                        {asset.name}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {ASSET_TYPE_LABELS[asset.assetType]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {asset.subtitle}
                    </p>
                    {asset.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{asset.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {totals.balanceDue > 0 ? 'Paid / Contract' : 'Verified Total'}
                    </div>
                    <div className="font-heading font-bold text-lg text-slate-900 dark:text-white font-tabular">
                      {formatPortfolioINR(totals.paidAmount)}
                    </div>
                    {totals.balanceDue > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400 font-tabular">
                        Contract {formatPortfolioINR(totals.totalContractValue)} · Bal {formatPortfolioINR(totals.balanceDue)} ({pctPaid}%)
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openAddLineModal(asset)}
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Add Item
                    </Button>
                    <button
                      type="button"
                      onClick={() => openEditAssetModal(asset)}
                      className="p-2 text-slate-400 hover:text-indigo-600 cursor-pointer"
                      title="Edit asset details"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteAssetId === asset.id ? (
                      <span className="inline-flex items-center gap-1.5 text-xs px-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
                          className="text-red-600 font-semibold hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAssetId(null)}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAssetId(asset.id)}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete asset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleCollapse(asset.id)}
                      className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      aria-label={isCollapsed ? 'Expand items' : 'Collapse items'}
                    >
                      {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="p-5 space-y-5">
                  {/* Under Construction Progress Bar */}
                  {asset.status === 'under_construction' && totals.totalContractValue > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 font-tabular">
                        <span>Construction Payment Progress</span>
                        <span className="font-semibold">{pctPaid}% Paid</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full"
                          style={{ width: `${pctPaid}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Jeweller Special GST & Gold/Silver Breakdown */}
                  {asset.assetType === 'jewellery' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Gold (3 Bills)</div>
                          <div className="font-semibold text-slate-900 dark:text-white font-tabular mt-0.5">
                            {formatPortfolioINR(summary.jewellerTotals.goldAmount)} · {formatGrams(summary.jewellerTotals.goldWeightGrams)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Silver (3 Bills + 1 kg Cash)</div>
                          <div className="font-semibold text-slate-900 dark:text-white font-tabular mt-0.5">
                            {formatPortfolioINR(summary.jewellerTotals.silverTotalAmount)} · {formatGrams(summary.jewellerTotals.silverTotalWeightGrams)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {asset.metadata?.gstin ? `GSTIN ${asset.metadata.gstin}` : 'GST Summary (3%)'}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white font-tabular mt-0.5">
                            Pre-GST {formatPortfolioINR(summary.jewellerTotals.preGstTotal)} + CGST/SGST{' '}
                            {formatPortfolioINR(summary.jewellerTotals.cgstTotal + summary.jewellerTotals.sgstTotal)}
                          </div>
                        </div>
                      </div>

                      {asset.metadata?.paymentReconciliation && (
                        <div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                            Verified Payment Source Reconciliation (Bank + Cash = {formatPortfolioINR(totals.paidAmount)})
                          </p>
                          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                            <table className="w-full text-xs">
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {asset.metadata.paymentReconciliation.map((pr) => (
                                  <tr key={pr.id}>
                                    <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                                      {pr.label}
                                    </td>
                                    <td className="py-2 px-3 text-slate-500 dark:text-slate-400">
                                      {pr.detail}
                                    </td>
                                    <td className="py-2 px-3 text-right font-semibold font-tabular text-slate-900 dark:text-white">
                                      {formatPortfolioINR(pr.amount)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Separated Flat Purchase & Interior Expenses vs Single Line Items Table */}
                  {asset.assetType === 'real_estate' ? (
                    (() => {
                      const breakdown = computeRealEstateBreakdown(asset);
                      const renderSectionTable = (items: PortfolioAssetLineItem[], emptyLabel: string) =>
                        items.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {emptyLabel}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                                  <th className="py-2 px-3 text-left font-medium">Group / Date</th>
                                  <th className="py-2 px-3 text-left font-medium">Item / Description</th>
                                  <th className="py-2 px-3 text-left font-medium">Payee & Mode</th>
                                  <th className="py-2 px-3 text-right font-medium">Amount</th>
                                  <th className="py-2 px-3 text-right font-medium">Actions</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {items.map((li) => {
                                  const delKey = `${asset.id}:${li.id}`;
                                  return (
                                    <tr key={li.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                      <td className="py-2 px-3 align-top whitespace-nowrap text-slate-600 dark:text-slate-300">
                                        <div className="font-medium">{li.group}</div>
                                        {li.date && (
                                          <div className="text-[11px] text-slate-400 font-tabular">{li.date}</div>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 align-top font-medium text-slate-900 dark:text-slate-100">
                                        {li.label}
                                      </td>
                                      <td className="py-2 px-3 align-top text-slate-600 dark:text-slate-300">
                                        {[li.payeeOrCustomer, li.paymentMode].filter(Boolean).join(' · ') || '—'}
                                      </td>
                                      <td className="py-2 px-3 align-top text-right font-semibold font-tabular text-slate-900 dark:text-white whitespace-nowrap">
                                        {formatPortfolioINR(li.amount)}
                                      </td>
                                      <td className="py-2 px-3 align-top text-right whitespace-nowrap">
                                        {confirmDeleteLineKey === delKey ? (
                                          <span className="inline-flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteLineItem(asset.id, li.id)}
                                              className="text-red-600 font-semibold hover:underline cursor-pointer"
                                            >
                                              Confirm
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteLineKey(null)}
                                              className="text-slate-500 hover:underline cursor-pointer"
                                            >
                                              Cancel
                                            </button>
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => openEditLineModal(asset, li)}
                                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                              title="Edit line item"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteLineKey(delKey)}
                                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                              title="Delete line item"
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
                        );

                      return (
                        <div className="space-y-4">
                          {/* Flat / Property Purchase Section */}
                          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  Flat Purchase
                                </span>
                                <span className="text-[11px] text-slate-500 font-tabular">
                                  {breakdown.purchaseItems.length} items
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold font-tabular text-slate-900 dark:text-white">
                                  {formatPortfolioINR(breakdown.purchaseTotal)}
                                </span>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    openAddLineModal(
                                      asset,
                                      asset.status === 'under_construction' ? 'Installment' : 'White Payment'
                                    )
                                  }
                                  leftIcon={<Plus className="w-3 h-3" />}
                                >
                                  Add Purchase
                                </Button>
                              </div>
                            </div>
                            {renderSectionTable(breakdown.purchaseItems, 'No purchase items recorded.')}
                          </div>

                          {/* Interior Expenses Section */}
                          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  Interior Expenses
                                </span>
                                <span className="text-[11px] text-slate-500 font-tabular">
                                  {breakdown.interiorItems.length} items
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-bold font-tabular text-slate-900 dark:text-white">
                                  {formatPortfolioINR(breakdown.interiorTotal)}
                                </span>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => openAddLineModal(asset, 'Interior')}
                                  leftIcon={<Plus className="w-3 h-3" />}
                                >
                                  Add Interior Expense
                                </Button>
                              </div>
                            </div>
                            {renderSectionTable(breakdown.interiorItems, 'No interior expenses recorded.')}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    asset.lineItems.length > 0 && (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                              <th className="py-2 px-3 text-left font-medium">Group / Invoice</th>
                              <th className="py-2 px-3 text-left font-medium">Item / Description</th>
                              {asset.assetType === 'jewellery' && (
                                <th className="py-2 px-3 text-right font-medium">Weight</th>
                              )}
                              <th className="py-2 px-3 text-left font-medium">Payee / Customer & Mode</th>
                              <th className="py-2 px-3 text-right font-medium">Amount</th>
                              <th className="py-2 px-3 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {asset.lineItems.map((li) => {
                              const delKey = `${asset.id}:${li.id}`;
                              return (
                                <tr key={li.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                  <td className="py-2 px-3 align-top whitespace-nowrap text-slate-600 dark:text-slate-300">
                                    <div className="font-medium">{li.group}</div>
                                    {(li.invoiceNo || li.date) && (
                                      <div className="text-[11px] text-slate-400 font-tabular">
                                        {[li.invoiceNo ? `#${li.invoiceNo}` : '', li.date || '']
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 align-top">
                                    <div className="font-medium text-slate-900 dark:text-slate-100">
                                      {li.label}
                                    </div>
                                    {li.rate && (
                                      <div className="text-[11px] text-slate-500 font-tabular">{li.rate}</div>
                                    )}
                                  </td>
                                  {asset.assetType === 'jewellery' && (
                                    <td className="py-2 px-3 align-top text-right font-tabular text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                      {li.weightGrams ? formatGrams(li.weightGrams) : '—'}
                                    </td>
                                  )}
                                  <td className="py-2 px-3 align-top text-slate-600 dark:text-slate-300">
                                    {[li.payeeOrCustomer, li.paymentMode].filter(Boolean).join(' · ') || '—'}
                                  </td>
                                  <td className="py-2 px-3 align-top text-right font-semibold font-tabular text-slate-900 dark:text-white whitespace-nowrap">
                                    {formatPortfolioINR(li.amount)}
                                  </td>
                                  <td className="py-2 px-3 align-top text-right whitespace-nowrap">
                                    {confirmDeleteLineKey === delKey ? (
                                      <span className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteLineItem(asset.id, li.id)}
                                          className="text-red-600 font-semibold hover:underline cursor-pointer"
                                        >
                                          Confirm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLineKey(null)}
                                          className="text-slate-500 hover:underline cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openEditLineModal(asset, li)}
                                          className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                          title="Edit line item"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLineKey(delKey)}
                                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                          title="Delete line item"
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
                    )
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Add / Edit Asset Modal */}
      {isAssetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                {editingAsset ? 'Edit Asset / Property' : 'Add New Asset / Property / Land'}
              </h3>
              <button type="button" onClick={() => setIsAssetModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAsset} className="p-5 space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Asset Category</span>
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as PortfolioAssetType)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="real_estate">Real Estate (Flat / Land / Plot)</option>
                  <option value="jewellery">Jewellery (Gold / Silver)</option>
                  <option value="vehicle">Vehicle</option>
                  <option value="loan_receivable">Personal Loan Receivable</option>
                  <option value="other">Other Capital Asset</option>
                </select>
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Asset Name</span>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="e.g. Residential Flat / Plot"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Subtitle / Location</span>
                <input
                  type="text"
                  value={assetSubtitle}
                  onChange={(e) => setAssetSubtitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Status</span>
                  <select
                    value={assetStatus}
                    onChange={(e) => setAssetStatus(e.target.value as PortfolioAsset['status'])}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="fully_paid">Fully Paid</option>
                    <option value="under_construction">Under Construction / Installments</option>
                    <option value="active">Active</option>
                    <option value="receivable">Receivable</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Total Contract Value (₹)</span>
                  <input
                    type="number"
                    step="1"
                    value={assetContractVal}
                    onChange={(e) => setAssetContractVal(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
              </div>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Paid / Deployed Amount (₹)</span>
                <input
                  type="number"
                  step="1"
                  value={assetPaidVal}
                  onChange={(e) => setAssetPaidVal(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                />
              </label>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assetIncludeTotal}
                  onChange={(e) => setAssetIncludeTotal(e.target.checked)}
                />
                <span className="text-slate-700 dark:text-slate-300">
                  Include in Assets Held
                </span>
              </label>
              <label className="block">
                <span className="font-medium text-slate-700 dark:text-slate-300">Notes</span>
                <textarea
                  rows={2}
                  value={assetNotes}
                  onChange={(e) => setAssetNotes(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setIsAssetModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  Save Asset
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Line Item Modal */}
      {lineTargetAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-heading font-semibold text-base text-slate-900 dark:text-white">
                  {editingLine ? 'Edit Payment / Line Item' : `Add Item to ${lineTargetAsset.name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLineTargetAsset(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLineItem} className="p-5 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Group</span>
                  {lineTargetAsset.assetType === 'real_estate' ? (
                    <select
                      value={liGroup}
                      onChange={(e) => setLiGroup(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="White Payment">White Payment (Purchase)</option>
                      <option value="Cash">Cash (Purchase)</option>
                      <option value="Govt Charges">Govt Charges (Purchase)</option>
                      <option value="Installment">Installment (Purchase)</option>
                      <option value="Interior">Interior (Interior Expenses)</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={liGroup}
                      onChange={(e) => setLiGroup(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  )}
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={liAmount}
                    onChange={(e) => setLiAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Item / Installment Description</span>
                  <input
                    type="text"
                    required
                    value={liLabel}
                    onChange={(e) => setLiLabel(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Date (Optional)</span>
                  <input
                    type="text"
                    value={liDate}
                    onChange={(e) => setLiDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Payment Mode</span>
                  <input
                    type="text"
                    value={liMode}
                    onChange={(e) => setLiMode(e.target.value)}
                    placeholder="RTGS / IMPS / Cash / UPI"
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Payee / Customer Name</span>
                  <input
                    type="text"
                    value={liPayee}
                    onChange={(e) => setLiPayee(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                {lineTargetAsset.assetType === 'jewellery' && (
                  <>
                    <label className="block">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Invoice No</span>
                      <input
                        type="text"
                        value={liInvoice}
                        onChange={(e) => setLiInvoice(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <label className="block">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Weight (gms)</span>
                      <input
                        type="number"
                        step="0.001"
                        value={liWeight}
                        onChange={(e) => setLiWeight(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                      />
                    </label>
                    <label className="block">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Rate Note</span>
                      <input
                        type="text"
                        value={liRate}
                        onChange={(e) => setLiRate(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <label className="block">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Pre-GST Amount (₹)</span>
                      <input
                        type="number"
                        step="0.01"
                        value={liPreGst}
                        onChange={(e) => setLiPreGst(e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-tabular"
                      />
                    </label>
                  </>
                )}
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setLineTargetAsset(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                  {editingLine ? 'Save Line Item' : 'Add Line Item'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
