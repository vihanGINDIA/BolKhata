import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Cloud, Download, LogIn, LogOut, RotateCcw, Trash2 } from 'lucide-react';
import { LedgerEntry, ShopSettings, SpeechLang } from '../types/ledger';
import { exportEntriesToCSV } from '../utils/hinglishParser';

interface SettingsPageProps {
  settings: ShopSettings;
  onUpdateSettings: (next: ShopSettings) => void;
  entries: LedgerEntry[];
  user: User | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onResetSampleData: () => void;
  onClearAllEntries: () => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  entries,
  user,
  authBusy,
  onSignIn,
  onSignOut,
  onResetSampleData,
  onClearAllEntries,
}: SettingsPageProps) {
  const [shopNameInput, setShopNameInput] = useState(settings.shopName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSaveShopSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...settings,
      shopName: shopNameInput.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleLanguageChange = (lang: SpeechLang) => {
    onUpdateSettings({
      ...settings,
      defaultLang: lang,
    });
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Shop & Sync Settings
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Personalize WhatsApp reminders, default voice language, Firebase sync, and backups.
        </p>
      </div>

      {/* Shop Profile & Voice Preferences */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Shop & Voice Preferences</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Your shop name appears inside generated WhatsApp Udhaar reminders.
          </p>
        </div>

        <form onSubmit={handleSaveShopSettings} className="space-y-4">
          <div>
            <label htmlFor="shop-name" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Shop / Store Name (Optional)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="shop-name"
                type="text"
                placeholder="e.g. Sharma Kirana Store"
                value={shopNameInput}
                onChange={(e) => setShopNameInput(e.target.value)}
                className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Saved</span>
                  </>
                ) : (
                  <span>Save Shop Name</span>
                )}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Default Voice Language
              </span>
              <span className="text-xs text-slate-500">
                Choose Hinglish (en-IN) or Hindi (hi-IN) when opening the Counter.
              </span>
            </div>

            <div className="inline-flex items-center self-start p-1 bg-slate-100 rounded-lg">
              {(['en-IN', 'hi-IN'] as SpeechLang[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    settings.defaultLang === lang
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'en-IN' ? 'Hinglish (en-IN)' : 'Hindi (hi-IN)'}
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>

      {/* Firebase Cloud Sync */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Cloud className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Firebase Cloud Sync</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {user
                  ? `Connected as ${user.displayName || user.email || 'Google Account'} — syncing in real time with Firestore.`
                  : 'Currently using local browser storage. Sign in with Google to sync across devices.'}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Data Backup & Reset */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Data Backup & Reset</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Currently storing {entries.length} {entries.length === 1 ? 'entry' : 'entries'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => exportEntriesToCSV(entries)}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download CSV Backup</span>
          </button>

          <button
            type="button"
            onClick={onResetSampleData}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Sample Data</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-rose-200 bg-rose-50 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All Entries</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllEntries();
                  setConfirmClear(false);
                }}
                className="px-3.5 py-2 min-h-[40px] rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap cursor-pointer"
              >
                Confirm Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
