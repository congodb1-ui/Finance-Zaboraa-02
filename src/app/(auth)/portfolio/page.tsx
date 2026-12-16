'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PageErrorBoundary } from '../../../components/ui/PageErrorBoundary';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import {
  getPortfolioState,
  savePortfolioState,
  resetPortfolioToV35Baseline,
} from '../../../lib/actions/portfolio';
import { computePortfolioSummary } from '../../../lib/portfolio/calculations';
import type { PortfolioState, PortfolioTabKey } from '../../../types/portfolio';
import { PortfolioOverviewTab } from '../../../components/portfolio/PortfolioOverviewTab';
import { PortfolioReceiptsTab } from '../../../components/portfolio/PortfolioReceiptsTab';
import { PortfolioExpectedTab } from '../../../components/portfolio/PortfolioExpectedTab';
import { PortfolioClientsBanksTab } from '../../../components/portfolio/PortfolioClientsBanksTab';
import { PortfolioAssetsTab } from '../../../components/portfolio/PortfolioAssetsTab';
import { PortfolioDonationTradingTab } from '../../../components/portfolio/PortfolioDonationTradingTab';
import { PortfolioUpworkTrackerTab } from '../../../components/portfolio/PortfolioUpworkTrackerTab';
import { downloadTextFile } from '../../../components/portfolio/formatters';
import {
  BriefcaseBusiness,
  Download,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';

const PORTFOLIO_TABS: Array<{ key: PortfolioTabKey; label: string }> = [
  { key: 'overview', label: 'Overview & Flow' },
  { key: 'receipts', label: 'Income Receipts' },
  { key: 'expected', label: 'Expected Pipeline' },
  { key: 'clients-banks', label: 'Clients & Banks' },
  { key: 'assets', label: 'Flats, Jeweller & Assets' },
  { key: 'donation', label: 'Donation Ledger' },
  { key: 'trading', label: 'Trading P&L' },
  { key: 'upwork', label: 'Upwork USD' },
  { key: 'tracker', label: 'Audit Tracker' },
];

export default function PortfolioPage() {
  return (
    <PageErrorBoundary fallbackTitle="Portfolio Error">
      <PortfolioContent />
    </PageErrorBoundary>
  );
}

function PortfolioContent() {
  const [state, setState] = useState<PortfolioState | null>(null);
  const [activeTab, setActiveTab] = useState<PortfolioTabKey>('overview');
  const [receiptsFilter, setReceiptsFilter] = useState<{ client?: string; year?: number } | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getPortfolioState();
      setState(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Portfolio & Wealth registry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const summary = useMemo(() => {
    if (!state) return null;
    return computePortfolioSummary(state);
  }, [state]);

  const persistUpdate = async (updater: (prev: PortfolioState) => PortfolioState, message = 'Saved to vault') => {
    if (!state) return;
    setSaving(true);
    setError(null);
    try {
      const candidate = updater(state);
      const saved = await savePortfolioState(candidate);
      setState(saved);
      setSaveBanner(message);
      setTimeout(() => setSaveBanner(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Unable to save portfolio updates.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetBaseline = async () => {
    setSaving(true);
    setError(null);
    try {
      const reset = await resetPortfolioToV35Baseline();
      setState(reset);
      setConfirmReset(false);
      setSaveBanner('Restored to verified V3.5 baseline');
      setTimeout(() => setSaveBanner(null), 4000);
    } catch (err: any) {
      setError(err?.message || 'Failed to reset baseline.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    if (!state) return;
    downloadTextFile(
      `zaboraa-wealth-portfolio-${state.version || 'V3.5'}-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
  };

  const handleNavigateTab = (tab: PortfolioTabKey, filter?: { client?: string; year?: number }) => {
    setReceiptsFilter(tab === 'receipts' ? filter : undefined);
    setActiveTab(tab);
  };

  const expectedCount = state?.expectedPayments.filter((p) => p.status === 'expected').length ?? 0;
  const openTrackerCount = state?.trackerItems.filter((t) => t.status === 'open').length ?? 0;

  return (
    <div className="min-h-screen pb-20">
      {/* Header Bar */}
      <div className="bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BriefcaseBusiness className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h1 className="font-heading font-bold text-xl text-slate-900 dark:text-white tracking-tight">
                Wealth &amp; Income Portfolio
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Bank amount is truth · Feb 2023 – Dec 2026 Consolidated Registry · Editable &amp; Persistent
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {saveBanner && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 px-2.5 py-1">
                {saveBanner}
              </span>
            )}
            {saving && (
              <span className="text-xs text-slate-500 px-2">Saving...</span>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={loadPortfolio}
              disabled={loading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportJson}
              disabled={!state}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Backup JSON
            </Button>

            {confirmReset ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-red-600 dark:text-red-400 font-medium">Reset all edits to V3.5?</span>
                <Button variant="destructive" size="sm" onClick={handleResetBaseline} isLoading={saving}>
                  Confirm Reset
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmReset(true)}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Reset Baseline
              </Button>
            )}
          </div>
        </div>

        {/* Section Tabs */}
        <div className="max-w-7xl mx-auto mt-4 flex items-center gap-1 overflow-x-auto pb-1">
          {PORTFOLIO_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            let countLabel = '';
            if (tab.key === 'expected' && expectedCount > 0) countLabel = ` (${expectedCount})`;
            if (tab.key === 'tracker' && openTrackerCount > 0) countLabel = ` (${openTrackerCount})`;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleNavigateTab(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
                {countLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {error && (
          <Card className="p-4 border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </Card>
        )}

        {loading || !state || !summary ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="p-5 h-28 animate-pulse bg-slate-100 dark:bg-slate-900/70">
                <div />
              </Card>
            ))}
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <PortfolioOverviewTab
                summary={summary}
                config={state.config}
                expectedCount={expectedCount}
                receiptsCount={state.receipts.length}
                openTrackerCount={openTrackerCount}
                onUpdateConfig={(nextConfig) =>
                  persistUpdate((prev) => ({ ...prev, config: nextConfig }), 'Money flow parameters updated')
                }
                onNavigateTab={handleNavigateTab}
              />
            )}

            {activeTab === 'receipts' && (
              <PortfolioReceiptsTab
                receipts={state.receipts}
                bankAccounts={state.bankAccounts}
                initialFilter={receiptsFilter}
                onClearInitialFilter={() => setReceiptsFilter(undefined)}
                onUpdateReceipts={(nextReceipts) =>
                  persistUpdate((prev) => ({ ...prev, receipts: nextReceipts }), 'Income receipts updated')
                }
              />
            )}

            {activeTab === 'expected' && (
              <PortfolioExpectedTab
                expectedPayments={state.expectedPayments}
                receipts={state.receipts}
                bankAccounts={state.bankAccounts}
                summary={summary}
                onUpdatePortfolio={(nextExpected, nextReceipts) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      expectedPayments: nextExpected,
                      receipts: nextReceipts,
                    }),
                    'Expected pipeline updated'
                  )
                }
              />
            )}

            {activeTab === 'clients-banks' && (
              <PortfolioClientsBanksTab
                summary={summary}
                bankAccounts={state.bankAccounts}
                onUpdateBanks={(nextBanks) =>
                  persistUpdate((prev) => ({ ...prev, bankAccounts: nextBanks }), 'Bank balances saved')
                }
                onNavigateTab={handleNavigateTab}
              />
            )}

            {activeTab === 'assets' && (
              <PortfolioAssetsTab
                assets={state.assets}
                summary={summary}
                onUpdateAssets={(nextAssets) =>
                  persistUpdate((prev) => ({ ...prev, assets: nextAssets }), 'Assets registry saved')
                }
              />
            )}

            {activeTab === 'donation' && (
              <PortfolioDonationTradingTab
                mode="donation"
                summary={summary}
                donationEntries={state.donationEntries}
                tradingAccounts={state.tradingAccounts}
                config={state.config}
                onUpdateDonation={(nextEntries, nextConfig) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      donationEntries: nextEntries,
                      config: nextConfig ?? prev.config,
                    }),
                    'Donation ledger updated'
                  )
                }
                onUpdateTrading={(nextAccounts, nextConfig) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      tradingAccounts: nextAccounts,
                      config: nextConfig ?? prev.config,
                    }),
                    'Trading accounts updated'
                  )
                }
              />
            )}

            {activeTab === 'trading' && (
              <PortfolioDonationTradingTab
                mode="trading"
                summary={summary}
                donationEntries={state.donationEntries}
                tradingAccounts={state.tradingAccounts}
                config={state.config}
                onUpdateDonation={(nextEntries, nextConfig) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      donationEntries: nextEntries,
                      config: nextConfig ?? prev.config,
                    }),
                    'Donation ledger updated'
                  )
                }
                onUpdateTrading={(nextAccounts, nextConfig) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      tradingAccounts: nextAccounts,
                      config: nextConfig ?? prev.config,
                    }),
                    'Trading accounts updated'
                  )
                }
              />
            )}

            {activeTab === 'upwork' && (
              <PortfolioUpworkTrackerTab
                mode="upwork"
                upwork={state.upwork}
                trackerItems={state.trackerItems}
                trackerReconciliation={state.trackerReconciliation}
                onUpdateUpwork={(nextUpwork) =>
                  persistUpdate((prev) => ({ ...prev, upwork: nextUpwork }), 'Upwork breakdown updated')
                }
                onUpdateTracker={(nextItems, nextReconciliation) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      trackerItems: nextItems,
                      trackerReconciliation: nextReconciliation,
                    }),
                    'Audit tracker updated'
                  )
                }
              />
            )}

            {activeTab === 'tracker' && (
              <PortfolioUpworkTrackerTab
                mode="tracker"
                upwork={state.upwork}
                trackerItems={state.trackerItems}
                trackerReconciliation={state.trackerReconciliation}
                onUpdateUpwork={(nextUpwork) =>
                  persistUpdate((prev) => ({ ...prev, upwork: nextUpwork }), 'Upwork breakdown updated')
                }
                onUpdateTracker={(nextItems, nextReconciliation) =>
                  persistUpdate(
                    (prev) => ({
                      ...prev,
                      trackerItems: nextItems,
                      trackerReconciliation: nextReconciliation,
                    }),
                    'Audit tracker updated'
                  )
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
