import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  CornerDownLeft,
  Volume2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Radio,
  Undo2,
  Search,
} from 'lucide-react';
import { DEMO_SAMPLE_PHRASES } from '../data/sampleEntries';
import { AppLanguage, LedgerEntry, SpeechLang, VoiceStatus } from '../types/ledger';
import { formatINR, parseHinglishTranscript } from '../utils/hinglishParser';
import { t } from '../utils/languages';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface ProcessTranscriptOutcome {
  ok: boolean;
  kind: 'create' | 'pending' | 'correction' | 'repayment' | 'query' | 'unrecognized';
  message: string;
}

export interface UndoBannerInfo {
  id: string;
  message: string;
}

export interface PendingVoiceCommand {
  id: string;
  title: string;
  detail: string;
  transcript: string;
}

interface VoiceConsoleProps {
  entries: LedgerEntry[];
  onProcessTranscript: (transcript: string) => ProcessTranscriptOutcome;
  undoBanner: UndoBannerInfo | null;
  onUndo: () => void;
  warningToast: string | null;
  onDismissWarning: () => void;
  defaultLang?: SpeechLang;
  lang?: AppLanguage;
  pendingEntries?: PendingVoiceCommand[];
  onAcceptPending?: (id: string) => void;
  onDeclinePending?: (id: string) => void;
}

const COUNTER_MODE_PAUSE_MS = 1500;

export function VoiceConsole({
  entries,
  onProcessTranscript,
  undoBanner,
  onUndo,
  warningToast,
  onDismissWarning,
  defaultLang = 'hi-IN',
  lang = 'hi',
  pendingEntries = [],
  onAcceptPending,
  onDeclinePending,
}: VoiceConsoleProps) {
  const [transcript, setTranscript] = useState('');
  const [speechLang, setSpeechLang] = useState<SpeechLang>(defaultLang);
  const [isListening, setIsListening] = useState(false);
  const [counterMode, setCounterMode] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>({ state: 'idle' });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const clearStatusTimerRef = useRef<number | null>(null);
  const pauseCommitTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);

  const counterModeRef = useRef(false);
  const keepListeningRef = useRef(false);
  const speechLangRef = useRef<SpeechLang>(speechLang);
  const committedResultIndexRef = useRef(0);
  const bufferedTextRef = useRef('');
  const onProcessRef = useRef(onProcessTranscript);

  useEffect(() => {
    setSpeechLang(defaultLang);
    speechLangRef.current = defaultLang;
  }, [defaultLang]);

  useEffect(() => {
    counterModeRef.current = counterMode;
  }, [counterMode]);

  useEffect(() => {
    speechLangRef.current = speechLang;
  }, [speechLang]);

  useEffect(() => {
    onProcessRef.current = onProcessTranscript;
  }, [onProcessTranscript]);

  useEffect(() => {
    if (pendingEntries.length === 0) setShowConfirmation(false);
    else if (!counterMode && !isListening) setShowConfirmation(true);
  }, [pendingEntries.length, counterMode, isListening]);

  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const scheduleIdleReset = (ms = 3200) => {
    if (clearStatusTimerRef.current) {
      window.clearTimeout(clearStatusTimerRef.current);
    }
    clearStatusTimerRef.current = window.setTimeout(() => {
      setStatus((prev) => {
        if (prev.state === 'saved' || prev.state === 'updated' || prev.state === 'query') {
          return counterModeRef.current && keepListeningRef.current
            ? { state: 'listening', message: 'Counter Mode ready — speak next customer...' }
            : { state: 'idle' };
        }
        return prev;
      });
    }, ms);
  };

  const clearPauseTimer = () => {
    if (pauseCommitTimerRef.current) {
      window.clearTimeout(pauseCommitTimerRef.current);
      pauseCommitTimerRef.current = null;
    }
  };

  const clearRestartTimer = () => {
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      keepListeningRef.current = false;
      clearPauseTimer();
      clearRestartTimer();
      if (clearStatusTimerRef.current) {
        window.clearTimeout(clearStatusTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup error
        }
      }
    };
  }, []);

  const livePreview = useMemo(() => {
    if (!transcript.trim()) return null;
    return parseHinglishTranscript(transcript, entries);
  }, [transcript, entries]);

  const applyOutcomeStatus = (result: ProcessTranscriptOutcome) => {
    if (result.ok) {
      setTranscript('');
      if (result.kind === 'query') {
        setStatus({ state: 'query', message: result.message });
      } else if (result.kind === 'pending') {
        setStatus({ state: 'updated', message: result.message });
      } else if (result.kind === 'correction' || result.kind === 'repayment') {
        setStatus({ state: 'updated', message: result.message });
      } else {
        setStatus({ state: 'saved', message: result.message });
      }
      scheduleIdleReset();
    } else if (result.kind === 'unrecognized') {
      setTranscript('');
      setStatus(
        counterModeRef.current && keepListeningRef.current
          ? { state: 'listening', message: 'Counter Mode ready — speak next customer...' }
          : { state: 'idle' }
      );
    } else {
      setStatus({ state: 'error', message: result.message });
    }
  };

  const handleSubmitTranscript = (textToProcess?: string) => {
    const value = (textToProcess ?? transcript).trim();
    if (!value) return;
    const result = onProcessRef.current(value);
    applyOutcomeStatus(result);
  };

  const flushCounterBuffer = () => {
    clearPauseTimer();
    const pending = bufferedTextRef.current.trim();
    if (!pending) return;
    bufferedTextRef.current = '';
    const result = onProcessRef.current(pending);
    applyOutcomeStatus(result);
  };

  const stopListening = (disableCounter = false) => {
    const wasCounterMode = counterModeRef.current;
    keepListeningRef.current = false;
    if (wasCounterMode && bufferedTextRef.current.trim()) flushCounterBuffer();
    clearPauseTimer();
    clearRestartTimer();
    if (disableCounter) {
      counterModeRef.current = false;
      setCounterMode(false);
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    setIsListening(false);
    if (wasCounterMode) setShowConfirmation(true);
    setStatus({ state: 'idle' });
  };

  const startListening = (continuousOverride?: boolean) => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      setCounterMode(false);
      counterModeRef.current = false;
      keepListeningRef.current = false;
      setStatus({
        state: 'error',
        message:
          'Browser voice input is unavailable here. You can type or use keyboard/Wispr Flow dictation directly in the box below.',
      });
      inputRef.current?.focus();
      return;
    }

    const useCounterMode = continuousOverride ?? counterModeRef.current;
    keepListeningRef.current = true;
    clearPauseTimer();
    clearRestartTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = new SpeechRec();
    recognition.lang = speechLangRef.current;
    recognition.continuous = useCounterMode;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    committedResultIndexRef.current = 0;
    bufferedTextRef.current = '';
    let singleTurnFinalBuffer = '';

    recognition.onstart = () => {
      setIsListening(true);
      setStatus({
        state: 'listening',
        message: useCounterMode
          ? 'Counter Mode active — each command is queued for review after a short pause'
          : speechLangRef.current === 'hi-IN'
            ? 'Listening (Hindi)... बोलिए'
            : 'Listening (Hinglish)... Speak now',
      });
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (counterModeRef.current) {
        // Collect everything from committedResultIndexRef onward as current utterance
        const pieces: string[] = [];
        let latestFinalIdx = committedResultIndexRef.current;

        for (let i = committedResultIndexRef.current; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript?.trim();
          if (text) {
            pieces.push(text);
          }
          if (res.isFinal) {
            latestFinalIdx = i + 1;
          }
        }

        const utterance = pieces.join(' ').trim();
        bufferedTextRef.current = utterance;
        setTranscript(utterance);

        if (utterance) {
          clearPauseTimer();
          pauseCommitTimerRef.current = window.setTimeout(() => {
            committedResultIndexRef.current = Math.max(
              committedResultIndexRef.current,
              latestFinalIdx
            );
            flushCounterBuffer();
          }, COUNTER_MODE_PAUSE_MS);
        }
        return;
      }

      // Standard single-tap mode
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? '';
        if (res.isFinal) {
          singleTurnFinalBuffer += `${piece} `;
        } else {
          interim += piece;
        }
      }

      const combined = `${singleTurnFinalBuffer}${interim}`.trim();
      setTranscript(combined);

      if (singleTurnFinalBuffer.trim()) {
        const finalClean = singleTurnFinalBuffer.trim();
        singleTurnFinalBuffer = '';
        const result = onProcessRef.current(finalClean);
        applyOutcomeStatus(result);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        keepListeningRef.current = false;
        counterModeRef.current = false;
        setCounterMode(false);
        setIsListening(false);
        setStatus({
          state: 'error',
          message:
            'Microphone permission is blocked. Allow mic access in your browser address bar, or type / use Wispr Flow dictation below.',
        });
      } else if (event.error === 'no-speech') {
        if (counterModeRef.current && keepListeningRef.current) {
          // Stay ready in Counter Mode
          return;
        }
        setIsListening(false);
        setStatus({
          state: 'error',
          message: 'No speech detected. Tap the microphone and speak clearly, or type below.',
        });
      } else if (event.error === 'aborted') {
        if (!keepListeningRef.current) {
          setIsListening(false);
        }
      } else {
        keepListeningRef.current = false;
        setIsListening(false);
        setStatus({
          state: 'error',
          message: `Voice input stopped (${event.error}). You can type or dictate directly in the input box below.`,
        });
      }
    };

    recognition.onend = () => {
      if (counterModeRef.current && keepListeningRef.current) {
        flushCounterBuffer();
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          if (counterModeRef.current && keepListeningRef.current) {
            startListening(true);
          }
        }, 120);
        return;
      }

      setIsListening(false);
      setStatus((prev) => (prev.state === 'listening' ? { state: 'idle' } : prev));
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      keepListeningRef.current = false;
      setIsListening(false);
      setStatus({
        state: 'error',
        message: 'Could not start microphone. Please type or dictate directly below.',
      });
    }
  };

  const toggleMic = () => {
    if (isListening) {
      stopListening(false);
    } else {
      startListening(counterMode);
    }
  };

  const handleToggleCounterMode = () => {
    const next = !counterMode;
    setCounterMode(next);
    counterModeRef.current = next;

    if (next) {
      startListening(true);
    } else {
      stopListening(true);
    }
  };

  const handleLanguageChange = (nextLang: SpeechLang) => {
    setSpeechLang(nextLang);
    speechLangRef.current = nextLang;
    if (isListening) {
      startListening(counterModeRef.current);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmitTranscript();
    }
  };

  const handleRunDemoPhrase = (phrase: string) => {
    setTranscript(phrase);
    handleSubmitTranscript(phrase);
  };

  const handleSpeakPhrase = (phrase: string) => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = 'en-IN';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section
      aria-label="Voice and dictation entry console"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-100">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
            {t('speak_prompt', lang)}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {t('speak_sub', lang)}
          </p>
        </div>

        <div
          role="group"
          aria-label="Speech recognition language"
          className="inline-flex items-center self-start sm:self-auto p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            onClick={() => handleLanguageChange('hi-IN')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              speechLang === 'hi-IN'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            हिन्दी (hi-IN)
          </button>
          <button
            type="button"
            onClick={() => handleLanguageChange('en-IN')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              speechLang === 'en-IN'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hinglish (en-IN)
          </button>
        </div>
      </div>

      {/* Central Tap to Speak Button + Counter Mode Toggle */}
      <div className="py-6 flex flex-col items-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={toggleMic}
            aria-pressed={isListening}
            aria-label={isListening ? 'Stop listening' : 'Tap to speak'}
            className={`group relative flex items-center justify-center w-20 h-20 rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 cursor-pointer ${
              isListening
                ? 'bg-rose-600 hover:bg-rose-700 text-white ring-8 ring-rose-100'
                : 'bg-teal-700 hover:bg-teal-800 text-white ring-4 ring-teal-50'
            }`}
          >
            {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={counterMode}
            onClick={handleToggleCounterMode}
            className={`inline-flex items-center gap-2.5 px-4 py-2.5 min-h-[48px] rounded-xl border text-xs sm:text-sm font-semibold transition-colors shrink-0 cursor-pointer ${
              counterMode
                ? 'bg-teal-700 border-teal-700 text-white hover:bg-teal-800'
                : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span>{t('counter_mode', lang)}</span>
            <span
              className={`ml-1 text-[11px] font-bold px-1.5 py-0.5 rounded ${
                counterMode ? 'bg-teal-900/40 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {counterMode ? t('on_label', lang) : t('off_label', lang)}
            </span>
          </button>
        </div>

        <div className="mt-3 flex flex-col items-center gap-1.5 min-h-[44px]">
          <button
            type="button"
            onClick={toggleMic}
            className="text-base font-bold font-display text-slate-900 hover:text-teal-700 transition-colors cursor-pointer"
          >
            {isListening
              ? counterMode
                ? t('counter_listening', lang)
                : t('listening', lang)
              : t('tap_to_speak', lang)}
          </button>

          {status.state === 'listening' && (
            <p className="text-sm font-medium text-rose-700">{status.message}</p>
          )}

          {status.state === 'saved' && (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Saved — {status.message}</span>
            </p>
          )}

          {status.state === 'updated' && (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>Updated — {status.message}</span>
            </p>
          )}

          {status.state === 'query' && (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
              <Search className="w-4 h-4 shrink-0 text-teal-700" />
              <span>{status.message}</span>
            </p>
          )}

          {status.state === 'error' && (
            <p
              role="alert"
              className="inline-flex items-start sm:items-center gap-1.5 text-xs sm:text-sm font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 max-w-xl text-left sm:text-center"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-amber-700" />
              <span>{status.message}</span>
            </p>
          )}

          {status.state === 'idle' && (
            <p className="text-xs text-slate-500">
              {speechSupported
                ? 'Try: "Ramesh ko 250 udhaar", "Ramesh ne 100 wapas diye", or "Ramesh ka kitna baaki hai?"'
                : 'Mic speech API unavailable — type or dictate directly in the box below'}
            </p>
          )}
        </div>

        {/* 3-Second Auto-Logged / Action Undo Banner */}
        {undoBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 w-full max-w-xl flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2 min-w-0 text-left">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-medium truncate">{undoBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md bg-white border border-emerald-300 text-xs font-bold text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{t('undo', lang)}</span>
            </button>
          </div>
        )}

        {/* Gentle Warning Toast for Unrecognized Commands */}
        {warningToast && (
          <div
            role="alert"
            className="mt-3 w-full max-w-xl flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs sm:text-sm text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="font-medium">{warningToast}</span>
            </div>
            <button
              type="button"
              onClick={onDismissWarning}
              className="px-2.5 py-1 min-h-[32px] rounded text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('dismiss', lang)}
            </button>
          </div>
        )}
      </div>

      {/* Live Transcript / Dictation Input Box */}
      <div className="space-y-2.5">
        <label htmlFor="bolkhata-transcript" className="block text-xs font-semibold text-slate-600">
          {t('live_transcript', lang)}
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <textarea
            ref={inputRef}
            id="bolkhata-transcript"
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              lang === 'hi'
                ? 'उदा. "रमेश, ₹400, वापस कर दिए", "रमेश 400 वापस", "रमेश को 250 उधार", "विक्रम 1 हजार उधार"'
                : 'e.g. "Ramesh, ₹400, वापस कर दिए", "Ramesh ko 250 udhaar", or "₹400 have been returned"'
            }
            className="flex-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 resize-none"
          />
          <button
            type="button"
            onClick={() => handleSubmitTranscript()}
            disabled={!transcript.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>{t('run_command', lang)}</span>
            <CornerDownLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Live Parsed Intent Preview */}
        {livePreview && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 pt-1">
            {livePreview.kind === 'create' && (
              <>
                <span className="font-semibold text-slate-800">New Entry:</span>
                <span>{livePreview.customerName}</span>
                <span aria-hidden="true">·</span>
                <span>{livePreview.items}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatINR(livePreview.amount)}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    livePreview.paymentType === 'Udhaar' ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {livePreview.paymentType}
                </span>
              </>
            )}

            {livePreview.kind === 'correction' && (
              <>
                <span className="font-semibold text-teal-700">Self-Correction:</span>
                <span>
                  {livePreview.targetCustomerHint
                    ? `Updates ${livePreview.targetCustomerHint}`
                    : 'Updates latest entry'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800">{livePreview.summary}</span>
              </>
            )}

            {livePreview.kind === 'repayment' && (
              <>
                <span className="font-semibold text-emerald-700">Udhaar Repayment:</span>
                <span>{livePreview.customerName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {livePreview.isFullSettlement
                    ? 'Full Pending Balance'
                    : formatINR(livePreview.amount ?? 0)}
                </span>
              </>
            )}

            {livePreview.kind === 'query' && (
              <>
                <span className="font-semibold text-slate-800">Voice Query:</span>
                <span>
                  {livePreview.customerQuery
                    ? `Check pending balance for ${livePreview.customerQuery}`
                    : `Filter view → ${livePreview.filterType ?? 'All'}`}
                </span>
              </>
            )}

            {livePreview.kind === 'unrecognized' && (
              <span className="text-amber-700 font-medium">
                Add an amount (e.g. 200) or a command like &ldquo;show udhaar&rdquo;.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Demo Sample Phrases Bar */}
      <div className="mt-6 pt-4 border-t border-slate-100">
        <div className="flex flex-col gap-2.5">
          <span className="text-xs font-semibold text-slate-500">
            Demo Sample Phrases:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {DEMO_SAMPLE_PHRASES.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleRunDemoPhrase(item.phrase)}
                  title={item.hint}
                  className="px-3 py-2 min-h-[40px] text-left text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <span className="font-semibold text-teal-800">{item.label}:</span> “{item.phrase}”
                </button>
                {ttsSupported && (
                  <button
                    type="button"
                    onClick={() => handleSpeakPhrase(item.phrase)}
                    aria-label={`Hear sample phrase: ${item.phrase}`}
                    title="Hear spoken phrase"
                    className="px-2.5 py-2 min-h-[40px] min-w-[40px] flex items-center justify-center border-l border-slate-200 text-slate-500 hover:text-teal-700 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {showConfirmation && pendingEntries.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowConfirmation(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="voice-confirmation-title"
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="border-b border-slate-200 px-5 py-4 sm:px-6">
              <h2 id="voice-confirmation-title" className="text-xl font-bold text-slate-900">Accept or Deny</h2>
              <p className="mt-1 text-sm text-slate-600">
                Review {pendingEntries.length === 1 ? 'this command' : `all ${pendingEntries.length} commands`}. Changes are applied only after you accept them.
              </p>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
              {pendingEntries.map((entry) => (
                <article key={entry.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-4">
                    <p className="text-lg font-bold text-slate-900">{entry.title}</p>
                    <p className="text-sm text-slate-600">{entry.detail}</p>
                    <p className="mt-2 text-xs text-slate-500">Heard: “{entry.transcript}”</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button type="button" onClick={() => onAcceptPending?.(entry.id)} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-base font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
                      <CheckCircle2 className="h-5 w-5" /> Accept
                    </button>
                    <button type="button" onClick={() => onDeclinePending?.(entry.id)} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 py-3 text-base font-bold text-white hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-800">
                      <XCircle className="h-5 w-5" /> Deny
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
