import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  Database,
  Download,
  Globe,
  LogIn,
  LogOut,
  Palette,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import { AppLanguage, AppTheme, LedgerEntry, ShopNiche, ShopSettings } from '../types/ledger';
import { exportEntriesToCSV } from '../utils/hinglishParser';
import { APP_THEMES, SHOP_NICHES, SUPPORTED_LANGUAGES, t } from '../utils/languages';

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
  onOpenGetStarted?: () => void;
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
  onOpenGetStarted,
}: SettingsPageProps) {
  const [ownerNameInput, setOwnerNameInput] = useState(settings.ownerName || '');
  const [shopNameInput, setShopNameInput] = useState(settings.shopName || '');
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(false);

  const handleSaveShopSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...settings,
      ownerName: ownerNameInput.trim(),
      shopName: shopNameInput.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleNicheChange = (niche: ShopNiche) => {
    onUpdateSettings({
      ...settings,
      shopNiche: niche,
    });
  };

  const handleThemeChange = (theme: AppTheme) => {
    onUpdateSettings({
      ...settings,
      theme,
    });
  };

  const handleLanguageChange = (lang: AppLanguage) => {
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
    onUpdateSettings({
      ...settings,
      language: lang,
      defaultLang: meta?.speechCode || 'hi-IN',
    });
  };

  const handleTriggerReset = () => {
    onResetSampleData();
    setResetFeedback(true);
    window.setTimeout(() => setResetFeedback(false), 2500);
  };

  const lang = settings.language || 'hi';
  const currentNicheMeta = SHOP_NICHES.find((n) => n.id === settings.shopNiche) || SHOP_NICHES[0];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {t('settings_title', lang)}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t('settings_desc', lang)}
          </p>
        </div>

        {onOpenGetStarted && (
          <button
            type="button"
            onClick={onOpenGetStarted}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 text-white text-xs sm:text-sm font-bold hover:from-amber-700 hover:to-orange-700 shadow-xs cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t('open_wizard_btn', lang)}</span>
          </button>
        )}
      </div>

      {/* Language Picker (Hindi, English & Regional Indian Languages) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Globe className="w-5 h-5 text-amber-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {t('lang_title', lang)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('lang_desc', lang)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {SUPPORTED_LANGUAGES.map((l) => {
            const isSelected = (settings.language || 'hi') === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => handleLanguageChange(l.code)}
                className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-amber-600 bg-amber-50/80 text-amber-950 font-bold shadow-xs ring-1 ring-amber-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                }`}
              >
                <p className="text-xs font-bold">
                  {l.flag} {l.nativeName}
                </p>
                <p className="text-[10px] text-slate-500">{l.englishName}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Shop Profile Section */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {t('merchant_title', lang)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('merchant_desc', lang)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveShopSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="owner-name-settings" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t('owner_name', lang)}
              </label>
              <input
                id="owner-name-settings"
                type="text"
                placeholder={lang === 'hi' ? 'उदा. रमेश कुमार' : 'e.g. Ramesh Kumar'}
                value={ownerNameInput}
                onChange={(e) => setOwnerNameInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="shop-name-settings" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t('shop_name_label', lang)}
              </label>
              <input
                id="shop-name-settings"
                type="text"
                placeholder={lang === 'hi' ? 'उदा. श्री गणेश किराना स्टोर' : 'e.g. Sharma Kirana Store'}
                value={shopNameInput}
                onChange={(e) => setShopNameInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 min-h-[40px] rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>{t('saved_msg', lang)}</span>
                </>
              ) : (
                <span>{t('save_changes', lang)}</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Shop Niche / Category */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {t('niche_title', lang)}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('currently_active', lang)}
            <strong className="text-slate-900">{currentNicheMeta.icon} {currentNicheMeta.labels[lang] || currentNicheMeta.labels['hi']}</strong>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {SHOP_NICHES.map((niche) => {
            const isSelected = settings.shopNiche === niche.id;
            return (
              <button
                key={niche.id}
                type="button"
                onClick={() => handleNicheChange(niche.id)}
                className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-amber-600 bg-amber-50/80 shadow-xs ring-1 ring-amber-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <span className="text-xl block mb-1">{niche.icon}</span>
                <p className="text-xs font-bold text-slate-900 truncate">{niche.labels[lang] || niche.labels['hi']}</p>
                <p className="text-[10px] text-slate-500 truncate">{niche.descriptions[lang] || niche.descriptions['hi']}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* App Theme Picker */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-amber-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {t('theme_title', lang)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('theme_desc', lang)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {APP_THEMES.map((theme) => {
            const isSelected = (settings.theme || 'saffron') === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => handleThemeChange(theme.id)}
                className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'border-amber-600 bg-amber-50/80 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 font-bold"
                  style={{ backgroundColor: theme.colorHex }}
                >
                  {isSelected ? <Check className="w-4 h-4" /> : ''}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">{theme.names[lang] || theme.names['hi']}</p>
                  <p className="text-[10px] text-slate-500 truncate">{theme.descriptions[lang] || theme.descriptions['hi']}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Firebase Cloud Sync */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Cloud className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t('cloud_title', lang)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {user
                  ? `${user.displayName || user.email || 'Google'} - ${t('saved_msg', lang)}`
                  : t('cloud_local', lang)}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('sign_out', lang)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? t('connecting', lang) : t('sign_in', lang)}</span>
            </button>
          )}
        </div>
      </section>

      {/* Data Backup & Reset (PROMINENT RESET SAMPLE DATA BUTTON IN SETTINGS) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-amber-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {t('data_title', lang)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {`${entries.length} ${t('total_recorded', lang)}`}
            </p>
          </div>
        </div>

        {/* Dedicated Reset Sample Data Box */}
        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
              {t('reset_sample_title', lang)}
            </h3>
            <p className="text-xs text-amber-900 mt-0.5">
              {t('reset_sample_desc', lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleTriggerReset}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-amber-700 text-white text-xs font-bold hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{resetFeedback ? t('saved_msg', lang) : t('reset_sample_btn', lang)}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {/* CSV Download */}
          <button
            type="button"
            onClick={() => exportEntriesToCSV(entries)}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{t('download_csv_btn', lang)}</span>
          </button>

          {/* Clear All */}
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('clear_all_btn', lang)}</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAllEntries();
                  setConfirmClear(false);
                }}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap cursor-pointer"
              >
                {t('clear_all_confirm_btn', lang)}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t('cancel', lang)}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
