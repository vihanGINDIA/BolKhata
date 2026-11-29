import React, { useState } from 'react';
import { AppLanguage } from '../types/ledger';
import { SUPPORTED_LANGUAGES, t } from '../utils/languages';
import {
  AppUserSession,
  loginWithRealtimeDb,
  registerWithRealtimeDb,
} from '../services/realtimeDbAuth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: AppLanguage;
  onSuccess: (session: AppUserSession) => void;
  initialTab?: 'login' | 'signup';
  isRestrictedPrompt?: boolean;
  restrictedFeatureName?: string;
  onContinueTesting?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  lang,
  onSuccess,
  initialTab = 'login',
  isRestrictedPrompt = false,
  restrictedFeatureName,
  onContinueTesting,
}) => {
  const [tab, setTab] = useState<'login' | 'signup'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
  const isCompactFont = langMeta?.isCompactFont ?? false;

  if (!isOpen) return null;

  const getLocalizedAuthError = (codeOrMsg: string): string => {
    if (codeOrMsg.includes('auth/wrong-password') || codeOrMsg.includes('auth/invalid-credential')) {
      return lang === 'hi'
        ? 'गलत पासवर्ड! कृपया सही पासवर्ड दर्ज करें।'
        : 'Incorrect password! Please check and retry.';
    }
    if (codeOrMsg.includes('auth/user-not-found')) {
      return lang === 'hi'
        ? 'इस ईमेल से खाता नहीं मिला। कृपया "साइन इन (नया खाता)" टैब पर क्लिक करके नया खाता बनाएं।'
        : 'No account found with this email. Please switch to the Sign In / Register tab to create one.';
    }
    if (codeOrMsg.includes('auth/email-already-in-use')) {
      return lang === 'hi'
        ? 'यह ईमेल पहले से पंजीकृत है। कृपया "लॉगिन" टैब चुनें और पासवर्ड दर्ज करें।'
        : 'This email is already registered. Please switch to the Login tab.';
    }
    if (codeOrMsg.includes('auth/weak-password')) {
      return lang === 'hi'
        ? 'पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।'
        : 'Password must be at least 4 characters.';
    }
    if (codeOrMsg.includes('PERMISSION_DENIED') || codeOrMsg.includes('permission_denied')) {
      return lang === 'hi'
        ? 'Firebase Realtime Database सुरक्षा नियम: कृपया Firebase Console > Realtime Database > Rules में ".read": true, ".write": true सेट करें।'
        : 'Firebase Realtime Database: Please check Realtime Database Rules in Firebase Console (allow read/write for testing).';
    }
    return codeOrMsg;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage(
        lang === 'hi'
          ? 'कृपया वैध Gmail या ईमेल पता दर्ज करें।'
          : 'Please enter a valid Gmail / email address.'
      );
      return;
    }

    if (password.length < 4) {
      setErrorMessage(
        lang === 'hi'
          ? 'पासवर्ड कम से कम 4 अक्षरों का होना चाहिए।'
          : 'Password must be at least 4 characters.'
      );
      return;
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        // Authenticate via Realtime Database: checks password parameter under email key
        const session = await loginWithRealtimeDb(cleanEmail, password);
        onSuccess(session);
        onClose();
      } else {
        // Create user in Realtime Database under email key
        const session = await registerWithRealtimeDb(cleanEmail, password, displayName);
        onSuccess(session);
        onClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(getLocalizedAuthError(msg));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🎙️</span>
            <div>
              <h2 className={`font-bold leading-tight ${isCompactFont ? 'text-base sm:text-lg' : 'text-lg'}`}>
                बोलखाता (BolKhata)
              </h2>
              <p className="text-xs text-amber-100 opacity-90">
                {t('auth_modal_title', lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white text-2xl font-light leading-none p-1 rounded hover:bg-white/10"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {/* Feature Gate Alert */}
        {isRestrictedPrompt && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 p-3 sm:p-3.5 flex items-start gap-2.5">
            <span className="text-amber-600 dark:text-amber-400 text-lg flex-shrink-0 mt-0.5">⚠️</span>
            <div className="text-xs text-amber-900 dark:text-amber-200">
              <span className="font-semibold block mb-0.5">
                {restrictedFeatureName
                  ? `${restrictedFeatureName} · ${t('test_mode_limit_title', lang)}`
                  : t('test_mode_limit_title', lang)}
              </span>
              <span>{t('test_mode_limit_desc', lang)}</span>
            </div>
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[80vh]">
          {/* Two Tabs: Login vs Sign In */}
          <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMessage(null);
              }}
              className={`py-2 px-3 rounded-lg font-medium transition-all text-center ${
                isCompactFont ? 'text-xs sm:text-sm' : 'text-sm'
              } ${
                tab === 'login'
                  ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {t('auth_tab_login', lang)}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                setErrorMessage(null);
              }}
              className={`py-2 px-3 rounded-lg font-medium transition-all text-center ${
                isCompactFont ? 'text-xs sm:text-sm' : 'text-sm'
              } ${
                tab === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {t('auth_tab_signup', lang)}
            </button>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {errorMessage}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('merchant_name_input', lang)}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="उदा. रमेश कुमार / Ramesh Kumar"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('email_label', lang)} *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vyapari@gmail.com"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('password_label', lang)} *
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                >
                  {showPassword ? 'छुपाएं' : 'दिखाएं'}
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={busy}
              className={`w-full py-2.5 px-4 rounded-xl font-bold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 transition shadow-md flex items-center justify-center gap-2 ${
                isCompactFont ? 'text-xs sm:text-sm' : 'text-sm'
              } ${busy ? 'opacity-70 cursor-wait' : ''}`}
            >
              {busy ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>सत्यापित हो रहा है...</span>
                </>
              ) : tab === 'login' ? (
                t('btn_login', lang)
              ) : (
                t('btn_signup', lang)
              )}
            </button>
          </form>

          {/* Localhost Test Mode Information & Continue Testing button */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center space-y-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('test_mode_notice', lang)}
            </p>
            {onContinueTesting && (
              <button
                type="button"
                onClick={() => {
                  onContinueTesting();
                  onClose();
                }}
                className="text-xs text-amber-600 dark:text-amber-400 font-medium hover:underline py-1"
              >
                {t('continue_testing_btn', lang)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
