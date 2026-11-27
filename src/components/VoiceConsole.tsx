import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, CornerDownLeft, Volume2, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { DEMO_SAMPLE_PHRASES } from '../data/sampleEntries';
import { LedgerEntry, VoiceStatus } from '../types/ledger';
import { formatINR, parseHinglishTranscript } from '../utils/hinglishParser';

type SpeechLang = 'en-IN' | 'hi-IN';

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

interface VoiceConsoleProps {
  entries: LedgerEntry[];
  onProcessTranscript: (transcript: string) => { ok: boolean; kind: 'create' | 'correction'; message: string };
}

export function VoiceConsole({ entries, onProcessTranscript }: VoiceConsoleProps) {
  const [transcript, setTranscript] = useState('');
  const [speechLang, setSpeechLang] = useState<SpeechLang>('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>({ state: 'idle' });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const clearStatusTimerRef = useRef<number | null>(null);
  const latestEntriesRef = useRef<LedgerEntry[]>(entries);

  useEffect(() => {
    latestEntriesRef.current = entries;
  }, [entries]);

  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const scheduleIdleReset = (ms = 3600) => {
    if (clearStatusTimerRef.current) {
      window.clearTimeout(clearStatusTimerRef.current);
    }
    clearStatusTimerRef.current = window.setTimeout(() => {
      setStatus((prev) => (prev.state === 'saved' || prev.state === 'updated' ? { state: 'idle' } : prev));
    }, ms);
  };

  useEffect(() => {
    return () => {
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

  const handleSubmitTranscript = (textToProcess?: string) => {
    const value = (textToProcess ?? transcript).trim();
    if (!value) return;

    const result = onProcessTranscript(value);
    if (result.ok) {
      setTranscript('');
      setStatus({
        state: result.kind === 'correction' ? 'updated' : 'saved',
        message: result.message,
      });
      scheduleIdleReset();
    } else {
      setStatus({
        state: 'error',
        message: result.message,
      });
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    setIsListening(false);
  };

  const startListening = () => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      setStatus({
        state: 'error',
        message:
          'Browser voice input is unavailable here. You can type or use keyboard/Wispr Flow dictation directly in the box below.',
      });
      inputRef.current?.focus();
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = new SpeechRec();
    recognition.lang = speechLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalBuffer = '';

    recognition.onstart = () => {
      setIsListening(true);
      setStatus({
        state: 'listening',
        message: speechLang === 'hi-IN' ? 'Listening (Hindi)... बोलिए' : 'Listening (Hinglish)... Speak now',
      });
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalBuffer += `${piece} `;
        } else {
          interim += piece;
        }
      }

      const combined = `${finalBuffer}${interim}`.trim();
      setTranscript(combined);

      if (finalBuffer.trim()) {
        const finalClean = finalBuffer.trim();
        const result = onProcessTranscript(finalClean);
        if (result.ok) {
          setTranscript('');
          setStatus({
            state: result.kind === 'correction' ? 'updated' : 'saved',
            message: result.message,
          });
          scheduleIdleReset();
        } else {
          setStatus({ state: 'error', message: result.message });
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setStatus({
          state: 'error',
          message:
            'Microphone permission is blocked. Allow mic access in your browser address bar, or type / use Wispr Flow dictation below.',
        });
      } else if (event.error === 'no-speech') {
        setStatus({
          state: 'error',
          message: 'No speech detected. Tap the microphone and speak clearly, or type below.',
        });
      } else if (event.error === 'aborted') {
        setStatus({ state: 'idle' });
      } else {
        setStatus({
          state: 'error',
          message: `Voice input stopped (${event.error}). You can type or dictate directly in the input box below.`,
        });
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setStatus((prev) => (prev.state === 'listening' ? { state: 'idle' } : prev));
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setStatus({
        state: 'error',
        message: 'Could not start microphone. Please type or dictate directly below.',
      });
    }
  };

  const toggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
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
            Speak or Dictate Sale Entry
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Speak naturally in Hinglish or Hindi, or dictate via Wispr Flow / keyboard.
          </p>
        </div>

        <div
          role="group"
          aria-label="Speech recognition language"
          className="inline-flex items-center self-start sm:self-auto p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setSpeechLang('en-IN')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              speechLang === 'en-IN'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hinglish (en-IN)
          </button>
          <button
            type="button"
            onClick={() => setSpeechLang('hi-IN')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              speechLang === 'hi-IN'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hindi (hi-IN)
          </button>
        </div>
      </div>

      {/* Central Tap to Speak Button + Status Feedback */}
      <div className="py-6 flex flex-col items-center text-center">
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

        <div className="mt-3 flex flex-col items-center gap-1 min-h-[44px]">
          <button
            type="button"
            onClick={toggleMic}
            className="text-base font-bold font-display text-slate-900 hover:text-teal-700 transition-colors cursor-pointer"
          >
            {isListening ? 'Listening... Tap to stop' : 'Tap to Speak'}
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
                ? 'Try: "Ramesh ji 450 udhaar aata aur tel" or "Nahi 450 nahi 400 karo"'
                : 'Mic speech API unavailable — type or dictate directly in the box below'}
            </p>
          )}
        </div>
      </div>

      {/* Live Transcript / Dictation Input Box */}
      <div className="space-y-2.5">
        <label htmlFor="bolkhata-transcript" className="block text-xs font-semibold text-slate-600">
          Live Transcript / Dictation Box (supports direct typing & Wispr Flow)
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <textarea
            ref={inputRef}
            id="bolkhata-transcript"
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='e.g. "Suresh ji 320 rupaye udhaar chini aur chai" or "cash kar do"'
            className="flex-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 resize-none"
          />
          <button
            type="button"
            onClick={() => handleSubmitTranscript()}
            disabled={!transcript.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Save Entry</span>
            <CornerDownLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Live Parsed Preview */}
        {livePreview && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 pt-1">
            {livePreview.kind === 'create' ? (
              <>
                <span className="font-semibold text-slate-800">Preview:</span>
                <span>{livePreview.customerName}</span>
                <span aria-hidden="true">·</span>
                <span>{livePreview.items}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {livePreview.amount > 0 ? formatINR(livePreview.amount) : '₹0 (add amount)'}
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
            ) : (
              <>
                <span className="font-semibold text-teal-700">Correction detected:</span>
                <span>
                  {livePreview.targetCustomerHint
                    ? `Updates ${livePreview.targetCustomerHint}`
                    : 'Updates latest entry'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800">{livePreview.summary}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Demo Sample Phrases Bar */}
      <div className="mt-6 pt-4 border-t border-slate-100">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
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
    </section>
  );
}
