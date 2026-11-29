import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Building2,
  Check,
  CheckCircle2,
  Database,
  Globe,
  Palette,
  RotateCcw,
  Sparkles,
  Store,
  UserCheck,
  X,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
} from 'lucide-react';
import { AppLanguage, AppTheme, ShopNiche, ShopSettings } from '../types/ledger';
import { APP_THEMES, SHOP_NICHES, SUPPORTED_LANGUAGES, t } from '../utils/languages';

interface GetStartedModalProps {
  currentSettings: ShopSettings;
  onSaveSettings: (settings: ShopSettings, initialDataChoice: 'zero' | 'sample' | 'keep') => void;
  user: User | null;
  onClose: () => void;
  isFirstTime?: boolean;
}

export const GetStartedModal: React.FC<GetStartedModalProps> = ({
  currentSettings,
  onSaveSettings,
  user,
  onClose,
  isFirstTime = false,
}) => {
  // Step 1: Language
  // Step 2: Shop & Merchant Profile
  // Step 3: Shop Niche / Category
  // Step 4: Color Theme
  // Step 5: Ledger Data Choice
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedLanguage, setSelectedLanguage] = useState<AppLanguage>(currentSettings.language || 'hi');
  const [ownerName, setOwnerName] = useState(currentSettings.ownerName || user?.displayName || 'रमेश कुमार');
  const [shopName, setShopName] = useState(currentSettings.shopName || 'श्री गणेश किराना स्टोर');
  const [selectedNiche, setSelectedNiche] = useState<ShopNiche>(currentSettings.shopNiche || 'kirana');
  const [selectedTheme, setSelectedTheme] = useState<AppTheme>(currentSettings.theme || 'saffron');
  const [dataChoice, setDataChoice] = useState<'sample' | 'zero'>('sample');

  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLanguage);
  const isCompactFont = langMeta?.isCompactFont ?? false;

  const handleFinish = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const speechCode = langMeta?.speechCode || 'hi-IN';

    onSaveSettings(
      {
        ...currentSettings,
        shopName: shopName.trim() || 'श्री गणेश किराना स्टोर',
        ownerName: ownerName.trim() || user?.displayName || 'दुकानदार',
        shopNiche: selectedNiche,
        theme: selectedTheme,
        language: selectedLanguage,
        defaultLang: speechCode,
        isOnboarded: true,
      },
      dataChoice
    );

    onClose();
  };

  const stepsList = [
    { num: 1, title: t('lang_title', selectedLanguage), icon: Globe },
    { num: 2, title: t('step_shop', selectedLanguage), icon: Store },
    { num: 3, title: t('step_niche', selectedLanguage), icon: Building2 },
    { num: 4, title: t('step_theme', selectedLanguage), icon: Palette },
    { num: 5, title: t('step_data', selectedLanguage), icon: Database },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-started-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
    >
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col my-auto max-h-[94vh] ring-1 ring-black/5">
        {/* Top Header Banner - Sleek Professional Header */}
        <div className="relative bg-gradient-to-r from-slate-900 via-amber-950 to-orange-950 p-6 sm:p-7 text-white shrink-0 overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-8 -left-8 w-40 h-40 bg-orange-500/15 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-2xl shadow-lg ring-2 ring-white/20 shrink-0">
                🎙️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="get-started-title" className="text-xl sm:text-2xl font-black font-display tracking-tight text-white">
                    {t('app_name', selectedLanguage)}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                    {t('setup_shop', selectedLanguage)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 font-medium">
                  {t('bolkhata_subtitle', selectedLanguage)}
                </p>
              </div>
            </div>

            {!isFirstTime && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 hover:text-white transition-all cursor-pointer backdrop-blur-xs"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Stepper Progress Bar */}
          <div className="relative z-10 mt-6 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              {stepsList.map((s, idx) => {
                const isCurrent = step === s.num;
                const isDone = step > s.num;
                const Icon = s.icon;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setStep(s.num as 1 | 2 | 3 | 4 | 5)}
                    className="flex-1 flex flex-col items-center gap-1.5 group cursor-pointer"
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                        isCurrent
                          ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-300 scale-105'
                          : isDone
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/10 text-white/60 group-hover:bg-white/20 group-hover:text-white'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Icon className="w-3.5 h-3.5" />}
                    </div>
                    <span
                      className={`text-[10px] sm:text-xs truncate max-w-[70px] sm:max-w-[85px] transition-colors ${
                        isCurrent ? 'font-bold text-amber-300' : isDone ? 'text-white/80' : 'text-white/50'
                      }`}
                    >
                      {s.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7 overflow-y-auto space-y-6 flex-1 bg-slate-50/50">
          {/* STEP 1: LANGUAGE FIRST */}
          {step === 1 && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Globe className="w-5 h-5 text-amber-600" />
                  <span>{t('lang_title', selectedLanguage)}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {t('lang_desc', selectedLanguage)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SUPPORTED_LANGUAGES.map((l) => {
                  const isSelected = selectedLanguage === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setSelectedLanguage(l.code)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer relative shadow-2xs ${
                        isSelected
                          ? 'border-amber-600 bg-amber-50/90 shadow-md ring-2 ring-amber-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                      <span className="text-xl mb-1 block">{l.flag}</span>
                      <p className={`font-bold text-slate-900 ${l.isCompactFont ? 'text-sm' : 'text-base'}`}>
                        {l.nativeName}
                      </p>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        {l.englishName}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Status Note */}
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200/80 text-xs text-amber-900 flex items-center gap-2.5 shadow-2xs">
                <span className="text-lg">💡</span>
                <span className="font-medium">
                  {selectedLanguage === 'hi'
                    ? 'हिन्दी भाषा सक्रिय है। आप इसे कभी भी सेटिंग्स या ऊपरी मेनू से बदल सकते हैं।'
                    : `चुनी गई भाषा: ${langMeta?.nativeName} (${langMeta?.englishName})। सारा बही-खाता इसी भाषा में चलेगा।`}
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: Shop & Merchant Profile */}
          {step === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Store className="w-5 h-5 text-amber-600" />
                  <span>{t('step_shop', selectedLanguage)}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {t('merchant_desc', selectedLanguage)}
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t('shop_name_label', selectedLanguage)} *
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="उदा. श्री गणेश किराना स्टोर"
                    className="w-full px-4 py-3 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium bg-slate-50/50 focus:bg-white transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    {t('owner_name', selectedLanguage)} *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="उदा. रमेश कुमार"
                    className="w-full px-4 py-3 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium bg-slate-50/50 focus:bg-white transition-all"
                  />
                </div>

                {user && (
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>प्रमाणीकृत खाता: <strong>{user.email || user.displayName}</strong></span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Shop Niche / Category */}
          {step === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-amber-600" />
                  <span>{t('niche_title', selectedLanguage)}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  दुकान के प्रकार के अनुसार बोलखाता में आवश्यक सामान और बोलचाल के शब्द स्वतः अनुकूलित होंगे।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHOP_NICHES.map((niche) => {
                  const isSelected = selectedNiche === niche.id;
                  const label = niche.labels[selectedLanguage] || niche.labels['hi'] || niche.labels['en'];
                  const desc = niche.descriptions[selectedLanguage] || niche.descriptions['hi'] || niche.descriptions['en'];

                  return (
                    <button
                      key={niche.id}
                      type="button"
                      onClick={() => setSelectedNiche(niche.id)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer relative flex items-start gap-3.5 shadow-2xs ${
                        isSelected
                          ? 'border-amber-600 bg-amber-50/80 shadow-md ring-2 ring-amber-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-2xl shrink-0 p-2 bg-white rounded-xl shadow-xs border border-slate-100">
                        {niche.icon}
                      </span>
                      <div className="flex-1 min-w-0 pr-5">
                        <p className={`font-bold text-slate-900 truncate ${isCompactFont ? 'text-xs sm:text-sm' : 'text-sm'}`}>
                          {label}
                        </p>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                          {desc}
                        </p>
                      </div>
                      {isSelected && (
                        <div className="absolute top-3.5 right-3.5 w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: Color Theme */}
          {step === 4 && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Palette className="w-5 h-5 text-amber-600" />
                  <span>{t('step_theme', selectedLanguage)}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {t('theme_desc', selectedLanguage)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {APP_THEMES.map((theme) => {
                  const isSelected = selectedTheme === theme.id;
                  const themeName = theme.names[selectedLanguage] || theme.names['hi'] || theme.names['en'];
                  const themeDesc = theme.descriptions[selectedLanguage] || theme.descriptions['hi'] || theme.descriptions['en'];

                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => setSelectedTheme(theme.id)}
                      className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer relative flex items-center gap-3.5 shadow-2xs ${
                        isSelected
                          ? 'border-amber-600 bg-amber-50/70 shadow-md ring-2 ring-amber-500/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shrink-0 shadow-sm"
                        style={{ backgroundColor: theme.colorHex }}
                      >
                        ✓
                      </div>
                      <div className="flex-1 min-w-0 pr-4">
                        <p className={`font-bold text-slate-900 truncate ${isCompactFont ? 'text-xs sm:text-sm' : 'text-sm'}`}>
                          {themeName}
                        </p>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                          {themeDesc}
                        </p>
                      </div>
                      {isSelected && (
                        <div className="absolute top-4 right-4 w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: Initial Ledger Data Choice */}
          {step === 5 && (
            <div className="space-y-4 animate-fade-in">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Database className="w-5 h-5 text-amber-600" />
                  <span>{t('step_data', selectedLanguage)}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  अपनी दुकान के लिए बही-खाता कैसे शुरू करना चाहते हैं?
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Option 1: Clean Slate (Zero Data) */}
                <button
                  type="button"
                  onClick={() => setDataChoice('zero')}
                  className={`p-5 rounded-2xl border-2 text-left transition-all cursor-pointer relative flex flex-col justify-between shadow-2xs ${
                    dataChoice === 'zero'
                      ? 'border-emerald-600 bg-emerald-50/90 shadow-md ring-2 ring-emerald-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center text-2xl mb-3.5 shadow-2xs">
                      ✨
                    </div>
                    <p className={`font-bold text-slate-900 ${isCompactFont ? 'text-xs sm:text-sm' : 'text-base'}`}>
                      {t('clean_slate', selectedLanguage)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      खाता बिल्कुल खाली (0 प्रविष्टियां) रहेगा। आप अपने पहले असली ग्राहक से नई उधारी व रोकड़ लिखना शुरू करेंगे।
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-emerald-200/60 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>दुकानदार के लिए अनुशंसित</span>
                  </div>
                  {dataChoice === 'zero' && (
                    <div className="absolute top-4 right-4 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>

                {/* Option 2: Keep Demo Sample Data */}
                <button
                  type="button"
                  onClick={() => setDataChoice('sample')}
                  className={`p-5 rounded-2xl border-2 text-left transition-all cursor-pointer relative flex flex-col justify-between shadow-2xs ${
                    dataChoice === 'sample'
                      ? 'border-amber-600 bg-amber-50/90 shadow-md ring-2 ring-amber-500/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center text-2xl mb-3.5 shadow-2xs">
                      🧪
                    </div>
                    <p className={`font-bold text-slate-900 ${isCompactFont ? 'text-xs sm:text-sm' : 'text-base'}`}>
                      {t('ready_demo', selectedLanguage)}
                    </p>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      5 डेमो प्रविष्टियां (रमेश, सुरेश, आदि) पहले से लोड रहेंगी ताकि आप आवाज व उधारी फीचर्स तुरंत टेस्ट कर सकें।
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-amber-200/60 flex items-center gap-1.5 text-xs font-bold text-amber-800">
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>परीक्षण हेतु डेमो डेटा</span>
                  </div>
                  {dataChoice === 'sample' && (
                    <div className="absolute top-4 right-4 w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t('back_btn', selectedLanguage)}</span>
              </button>
            ) : !isFirstTime ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {t('dismiss', selectedLanguage)}
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer"
              >
                <span>{t('next_btn', selectedLanguage)}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white text-xs sm:text-sm font-bold transition shadow-md hover:shadow-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{t('finish_setup', selectedLanguage)}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
