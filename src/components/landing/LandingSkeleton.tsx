import React, { useState } from 'react';
import { ZaboraaWordmark } from '../ui/ZaboraaWordmark';
import { Button } from '../ui/Button';
import { ThemeToggle } from '../ui/ThemeToggle';
import {
  Lock,
  ArrowRight,
  Landmark,
  Wallet,
  Upload,
  Tags,
  Repeat,
  FileSpreadsheet,
} from 'lucide-react';

interface LandingSkeletonProps {
  onLoginClick?: () => void;
}

const PORTAL_MODULES = [
  { label: 'Wealth & Income Portfolio', meta: 'V3.5 Registry', icon: Wallet },
  { label: 'Accounts & Ledger', meta: '8 Bank Accounts', icon: Landmark },
  { label: 'Statement Ingestion', meta: 'PDF · CSV · XLSX · Gmail', icon: Upload },
  { label: 'Auto-Categorize & Rules', meta: 'Merchant Rules', icon: Tags },
  { label: 'Recurring & Budgets', meta: 'Monthly Tracking', icon: Repeat },
  { label: 'Analytics & ITR Reports', meta: 'CA & Tax Exports', icon: FileSpreadsheet },
];

export const LandingSkeleton: React.FC<LandingSkeletonProps> = ({ onLoginClick }) => {
  const [loginAlert, setLoginAlert] = useState(false);

  const handleLogin = () => {
    if (onLoginClick) {
      onLoginClick();
    } else {
      setLoginAlert(true);
      setTimeout(() => setLoginAlert(false), 4000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
      <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ZaboraaWordmark size="md" />
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Internal Finance Portal
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
            <Button
              variant="primary"
              size="md"
              data-testid="login-button"
              onClick={handleLogin}
              className="whitespace-nowrap shrink-0"
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Sign in
            </Button>
          </div>
        </div>
      </header>

      {loginAlert && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm p-4 bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700">
          <div className="flex items-center gap-3 text-xs">
            <Lock className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Configure VITE_GOOGLE_CLIENT_ID or sandbox auth to sign in.</span>
          </div>
        </div>
      )}

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-4xl space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Zaboraa Finance · Internal Portal
            </p>
            <h1 className="font-heading font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white tracking-tight">
              Wasim Sayyed — Finance Workspace
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              finance.zaboraa.com · Restricted owner access · India FY (Apr–Mar)
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="lg:col-span-3 p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                Portal Modules
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PORTAL_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <div
                      key={mod.label}
                      className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                    >
                      <div className="w-8 h-8 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {mod.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {mod.meta}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-2 p-6 bg-slate-50 dark:bg-slate-950/60 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                  <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="font-heading font-semibold text-sm">Authorized Access</h2>
                </div>

                <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Owner</dt>
                    <dd className="font-medium text-slate-900 dark:text-white">Wasim Sayyed</dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Portal</dt>
                    <dd className="font-mono text-slate-900 dark:text-white">finance.zaboraa.com</dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Access</dt>
                    <dd className="font-medium text-slate-900 dark:text-white">Allowlist / Sandbox</dd>
                  </div>
                </dl>
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={handleLogin}
                className="w-full justify-center whitespace-nowrap"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Sign in to Portal
              </Button>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] py-4 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <span>Zaboraa Finance · Internal Portal</span>
          <span>FY Apr–Mar · Asia/Kolkata</span>
        </div>
      </footer>
    </div>
  );
};

