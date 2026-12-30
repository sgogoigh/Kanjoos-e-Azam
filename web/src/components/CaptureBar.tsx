"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Check, FileText, Mic, Radio, Send, Square, X } from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { float32ToPcm16, formatINR } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onExpenseAdded: (bannerMsg?: string) => void;
  /** Incremented by the header "Log by voice" CTA / mobile centre button to open the voice sheet. */
  voiceSignal?: number;
  /** Render only the voice sheet (tabs without a capture bar). */
  sheetOnly?: boolean;
}

type ParsedRow = Record<string, unknown>;

/** Saved items may arrive flat or nested under `expense` (backend shape); read either. */
function flatRows(rows: ParsedRow[]): ParsedRow[] {
  return rows.map((r) => (r && typeof r.expense === "object" && r.expense ? { ...r, ...(r.expense as ParsedRow) } : r));
}

const TIER_TAG: Record<string, string> = {
  need: "tag tag-need",
  want: "tag tag-want",
  impulse: "tag tag-impulse",
  fee: "tag tag-fee",
};

const WAVE = [8, 18, 26, 14, 22, 30, 16, 24, 10, 20, 12];

function languageName(code: string) {
  try {
    const base = (code || "en-IN").split("-")[0];
    return new Intl.DisplayNames(["en"], { type: "language" }).of(base === "od" ? "or" : base) || code;
  } catch {
    return code;
  }
}

// Script of what was actually heard; code-mixed speech often differs from the UI language.
const SCRIPT_LANG: [RegExp, string][] = [
  [/[\u0900-\u097F]/, "Hindi"],
  [/[\u0980-\u09FF]/, "Bengali"],
  [/[\u0A00-\u0A7F]/, "Punjabi"],
  [/[\u0A80-\u0AFF]/, "Gujarati"],
  [/[\u0B00-\u0B7F]/, "Odia"],
  [/[\u0B80-\u0BFF]/, "Tamil"],
  [/[\u0C00-\u0C7F]/, "Telugu"],
  [/[\u0C80-\u0CFF]/, "Kannada"],
  [/[\u0D00-\u0D7F]/, "Malayalam"],
  [/[\u0600-\u06FF]/, "Urdu"],
];

function heardLanguage(said: string, fallback: string, code: string) {
  const base = (code || "en").split("-")[0];
  for (const [re, name] of SCRIPT_LANG) {
    if (!re.test(said)) continue;
    // Shared scripts (Marathi, Nepali, Assamese...): trust the chosen language over the script guess.
    return base !== "en" && base !== "hi" ? fallback : name;
  }
  return fallback;
}

const REGIONAL_SAMPLES: Record<string, string[]> = {
  "ta-IN": [
    "இன்று Blinkit-இல் 240 ரூபாய்க்கு பால் மற்றும் சிப்ஸ், ஆட்டோ 180 ரூபாய்",
    "Zomato பிரியாணி 340 ரூபாய், 4 நண்பர்கள் பகிர்வு",
  ],
  "te-IN": [
    "ఈరోజు Blinkit లో 240 రూపాయలకు పాలు మరియు చిప్స్, ఆటో 180 రూపాయలు",
    "HITEC City నుండి Ameerpet ఆటో 230 రూపాయలు, కాఫీ 40",
  ],
  "kn-IN": [
    "ಇಂದು Blinkit ನಲ್ಲಿ 240 ರೂಪಾಯಿಗೆ ಹಾಲು ಮತ್ತು ಚಿಪ್ಸ್, ಇಂದಿರಾನಗರದಿಂದ ಮೆಜೆಸ್ಟಿಕ್ ಆಟೋ 180",
    "ಫಿಲ್ಟರ್ ಕಾಫಿ 35, Zomato ಬಿರಿಯಾನಿ 320 ರೂಪಾಯಿ",
  ],
  "bn-IN": [
    "আজ Blinkit থেকে 240 টাকায় দুধ আর চিপস, অটো ভাড়া 150 টাকা",
    "চা 20 টাকা, Zomato বিরিয়ানি 310 টাকা",
  ],
  "mr-IN": [
    "आज Blinkit वरून 240 रुपयांचे दूध आणि चिप्स, अंधेरी ते BKC ऑटो 220 रुपये",
    "चहा 25 रुपये, Swiggy पाव भाजी 240 रुपये",
  ],
  "gu-IN": [
    "આજે Blinkit પરથી 240 રૂપિયાનું દૂધ અને ચિપ્સ, રિક્ષા 150 રૂપિયા",
    "ચા 20 રૂપિયા, Zomato પनीર 310 રૂપિયા",
  ],
  "ml-IN": [
    "ഇന്ന് Blinkit-ൽ നിന്ന് 240 രൂപയ്ക്ക് പാലും ചിപ്സും, ഓട്ടോ 160 രൂപ",
    "ചായ 20 രൂപ, Swiggy ബിരിയാണി 290 രൂപ",
  ],
  "pa-IN": [
    "ਅੱਜ Blinkit ਤੋਂ 240 ਰੁਪਏ ਦਾ ਦੁੱਧ ਅਤੇ ਚਿਪਸ, ਆਟੋ 150 ਰੁਪਏ",
    "ਚਾਹ 25 ਰੁਪਏ, Zomato ਬਿਰਿਆਨੀ 320 ਰੁਪਏ",
  ],
  "od-IN": [
    "ଆଜି Blinkit ରୁ 240 ଟଙ୍କାର କ୍ଷୀର ଏବଂ ଚିପ୍ସ, ଅଟୋ 120 ଟଙ୍କା",
  ],
  "as-IN": [
    "আজি Blinkit ৰ পৰা 240 টকাৰ গাখীৰ আৰু চিপছ, অটো 130 টকা",
  ],
  "en-IN": [
    "Coffee 40, Indiranagar to Majestic auto 180, Blinkit 245 milk and chips",
    "Zepto 248: Doritos 50, Diet Coke 40, Milk 68, Handling Fee 45",
    "Paid 2400 at Meghana Foods for 4 friends, Rahul Priya Amit owe me",
  ],
  "hi-IN": [
    "Chai 20, Indiranagar se Majestic auto 180, Blinkit 245 doodh aur chips",
    "Zepto 248: Doritos 50, Diet Coke 40, Milk 68, Handling Fee 45",
    "Paid 2400 at Meghana Foods for 4 friends, Rahul Priya Amit owe me",
  ],
};

export default function CaptureBar({ user, onExpenseAdded, voiceSignal = 0, sheetOnly = false }: Props) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"quick" | "sms">("quick");
  const [liveDictateMode, setLiveDictateMode] = useState(true);
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Voice full-sheet (presentation state only; capture logic below is unchanged).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedRow[] | null>(null);
  const mountSignalRef = useRef(voiceSignal);
  const orbRef = useRef<HTMLButtonElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dictateWsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalBufferRef = useRef<string>("");

  // Open the sheet when the signal changes after mount (not when a new tab mounts this component).
  useEffect(() => {
    if (voiceSignal !== mountSignalRef.current) {
      mountSignalRef.current = voiceSignal;
      setParsed(null);
      setHeard(null);
      setError(null);
      setSheetOpen(true);
    }
  }, [voiceSignal]);

  useEffect(() => {
    if (!sheetOpen) return;
    const id = window.setTimeout(() => orbRef.current?.focus(), 50);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") closeSheet();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen]);

  function closeSheet() {
    if (recording) {
      if (dictateWsRef.current) stopLiveDictation();
      else {
        mediaRecorderRef.current?.stop();
        setRecording(false);
      }
    }
    setSheetOpen(false);
  }

  function openSheetAndRecord() {
    setParsed(null);
    setHeard(null);
    setSheetOpen(true);
    toggleVoiceRecording();
  }

  async function handleTextSubmit(inputStr?: string) {
    const val = (inputStr ?? text).trim();
    if (!val) return;
    setBusy(mode === "sms" ? "Redacting & parsing SMS batch..." : "Sarvam 105B + Prism extracting & classifying...");
    setError(null);
    setFeedback(null);
    try {
      const res = await api.parseText(val, mode === "sms" ? "sms" : "manual", true);
      const count = res.saved_expenses.length;
      if (count === 0 && res.duplicates_skipped > 0) {
        setFeedback(`Skipped ${res.duplicates_skipped} duplicate SMS transaction(s).`);
      } else if (count === 0) {
        setError("Couldn't find a valid rupee amount. Try e.g. 'Blinkit 240 milk aur chips'.");
      } else {
        setText("");
        setHeard(val);
        setParsed(flatRows(res.saved_expenses));
        setFeedback(`Logged ${count} expense(s) via ${res.sarvam_model_used}!`);
        onExpenseAdded(`Logged ${count} expense(s) cleanly!`);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function stopLiveDictation() {
    setRecording(false);
    if (dictateWsRef.current && dictateWsRef.current.readyState === WebSocket.OPEN) {
      dictateWsRef.current.send(JSON.stringify({ type: "end" }));
    }
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function toggleVoiceRecording() {
    if (recording) {
      if (dictateWsRef.current) {
        stopLiveDictation();
      } else {
        mediaRecorderRef.current?.stop();
        setRecording(false);
      }
      return;
    }
    setError(null);
    setFeedback(null);

    if (liveDictateMode) {
      try {
        const wsBase = API_BASE.replace(/^http/, "ws");
        const lang = encodeURIComponent(user.preferred_language || "auto");
        const speechMode = user.speech_style === "codemix" ? "codemix" : "transcribe";
        const { ticket } = await api.wsTicket();
        const ws = new WebSocket(
          `${wsBase}/api/sarvam/ws/dictate?language_code=${lang}&mode=${speechMode}&ticket=${encodeURIComponent(ticket)}`
        );
        dictateWsRef.current = ws;
        finalBufferRef.current = "";

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;

        const onOpen = () => {
          setRecording(true);
          setBusy("🔴 Live Sarvam Dictate Streaming — speak naturally, words appear live...");
          const source = audioCtx.createMediaStreamSource(stream);
          const processor = audioCtx.createScriptProcessor(4096, 1, 1);
          processor.onaudioprocess = (ev) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const pcm16 = float32ToPcm16(ev.inputBuffer.getChannelData(0), audioCtx.sampleRate, 16000);
            ws.send(pcm16.buffer);
          };
          source.connect(processor);
          processor.connect(audioCtx.destination);
        };
        // The socket can finish opening while getUserMedia is still awaiting; don't miss that event.
        if (ws.readyState === WebSocket.OPEN) onOpen();
        else ws.onopen = onOpen;

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data as string);
            if (msg.event === "transcript.partial" && msg.text) {
              setText(`${finalBufferRef.current} ${msg.text}`.trim());
            } else if ((msg.event === "transcript.final" || msg.event === "dictation.final") && msg.text) {
              finalBufferRef.current = `${finalBufferRef.current} ${msg.text}`.trim();
              setText(finalBufferRef.current);
            } else if (msg.event === "output.final") {
              const finalText = (msg.text || finalBufferRef.current).trim();
              setText(finalText);
              setBusy(null);
              if (finalText) {
                setFeedback(`Live Dictated via Sarvam Dictate Streaming! Review or hit Log.`);
              }
            } else if (msg.event === "error") {
              setError(`Live Dictate error: ${msg.detail}`);
              stopLiveDictation();
              setBusy(null);
            }
          } catch {}
        };

        ws.onerror = () => {
          setError("Live Dictate WebSocket unavailable — toggle to Batch Saaras V4 or check backend.");
          stopLiveDictation();
          setBusy(null);
        };

        ws.onclose = () => {
          dictateWsRef.current = null;
          setRecording(false);
          setBusy(null);
        };
        return;
      } catch (e) {
        setError(`Mic / Live Dictate error: ${(e as Error).message}`);
        stopLiveDictation();
        return;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        setBusy("Sarvam Saaras V4 transcribing -> Sarvam 105B extracting -> Prism scoring...");
        try {
          const res = await api.parseVoice(blob, user.preferred_language, true);
          const count = res.parse_result.saved_expenses.length;
          setHeard(res.transcript);
          setParsed(flatRows(res.parse_result.saved_expenses));
          setFeedback(`Heard (${res.stt_model}): "${res.transcript}" · Logged ${count} expense(s)!`);
          onExpenseAdded(`Voice logged ${count} expense(s)`);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(null);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch (e) {
      setError(`Mic access blocked: ${(e as Error).message}`);
    }
  }

  async function handleReceiptFile(file: File | undefined) {
    if (!file) return;
    setBusy("Sarvam Vision Document AI scanning receipt line items & fees...");
    setError(null);
    setFeedback(null);
    try {
      const res = await api.scanReceipt(file, true);
      const cand = res.candidate as { merchant?: string; amount?: number; convenience_fee_total?: number };
      setFeedback(
        `Scanned via ${res.model}: ${cand.merchant || "Receipt"} ${formatINR(Number(cand.amount || 0))}` +
          (cand.convenience_fee_total ? ` (Fees: ${formatINR(cand.convenience_fee_total)})` : "")
      );
      onExpenseAdded("Receipt scanned & logged!");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const langName = languageName(user.preferred_language);
  const samples = REGIONAL_SAMPLES[user.preferred_language] || REGIONAL_SAMPLES["en-IN"];
  const phase: "idle" | "listening" | "working" | "review" | "done" = recording
    ? "listening"
    : busy
    ? "working"
    : parsed && parsed.length
    ? "done"
    : text.trim()
    ? "review"
    : "idle";
  const kicker = {
    idle: `Tap to speak · ${langName}`,
    listening: `Listening · ${heardLanguage(text, langName, user.preferred_language)}`,
    working: "Munim-ji is writing it down",
    review: `Heard you · ${heardLanguage(text, langName, user.preferred_language)}`,
    done: "Added to your ledger",
  }[phase];
  const transcript = phase === "done" ? heard : text;
  const gloss =
    phase === "done" && parsed?.[0]
      ? String(parsed[0].description || parsed[0].merchant || "")
      : phase === "review"
      ? "Check the words, then add it to your ledger."
      : phase === "idle"
      ? "Speak an expense in your language. Code-mix is fine."
      : "";

  // Portaled to <body>: backdrop-filter on ancestor sheets would otherwise trap position:fixed.
  const sheet = sheetOpen ? createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-night/70 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && closeSheet()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Voice capture"
        className="dusk-panel w-full sm:max-w-[420px] h-[100dvh] sm:h-auto sm:max-h-[94vh] sm:rounded-[28px] overflow-y-auto flex flex-col fade-up shadow-[0_50px_90px_-30px_rgba(0,0,0,.8)] sm:border sm:border-hero-line"
      >
        <div className="flex items-center justify-between px-5 pt-5">
          <button
            type="button"
            onClick={() => setLiveDictateMode(!liveDictateMode)}
            disabled={recording}
            title="Toggle Sarvam Real-Time Dictate Streaming WebSocket vs Batch Saaras V4"
            className="inline-flex items-center gap-1.5 rounded-full glass-soft px-2.5 py-1 font-mono-num text-xs text-hero-ink-2 cursor-pointer disabled:opacity-50"
          >
            <Radio className="w-3 h-3" /> {liveDictateMode ? "LIVE STREAM" : "BATCH STT"}
          </button>
          <button
            type="button"
            onClick={closeSheet}
            aria-label="Close voice capture"
            className="h-9 w-9 rounded-full glass-soft grid place-items-center text-hero-ink-2 hover:text-hero-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex flex-col items-center text-center px-[22px] pt-4 pb-6">
          <p className="hero-kicker" aria-live="polite">
            {kicker}
          </p>

          {/* Orb with concentric pulse rings */}
          <div className="relative w-[150px] h-[150px] mt-6 mb-5 grid place-items-center rounded-full bg-[radial-gradient(circle,rgba(242,165,65,.35),rgba(200,90,118,.08)_60%,transparent_70%)]">
            <span aria-hidden="true" className="absolute inset-2 rounded-full border border-hero-accent/30" />
            <span aria-hidden="true" className="absolute -inset-3.5 rounded-full border border-hero-accent/15" />
            {recording && (
              <>
                <span aria-hidden="true" className="orb-ring" />
                <span aria-hidden="true" className="orb-ring [animation-delay:1.1s]" />
              </>
            )}
            <button
              ref={orbRef}
              type="button"
              onClick={toggleVoiceRecording}
              disabled={Boolean(busy) && !recording}
              aria-pressed={recording}
              aria-label={recording ? "Stop recording" : "Start recording"}
              className={`relative w-[76px] h-[76px] rounded-full btn-voice grid place-items-center shadow-[0_0_40px_rgba(242,120,80,.6)] cursor-pointer disabled:opacity-60 ${
                recording ? "orb-pulse" : ""
              }`}
            >
              {recording ? <Square className="w-6 h-6" /> : <Mic className="w-7 h-7" />}
            </button>
          </div>

          {/* Waveform */}
          <div className="flex gap-1 items-center h-[30px]" aria-hidden="true">
            {WAVE.map((h, i) => (
              <i
                key={i}
                className={`w-1 rounded-[3px] bg-saffron ${recording ? "wave-bar" : "opacity-70"}`}
                style={{ height: h, animationDelay: `${(i % 5) * 0.12}s` }}
              />
            ))}
          </div>

          {/* Native-script transcript + English gloss */}
          <div className="mt-4 min-h-[64px] w-full" aria-live="polite">
            {transcript ? (
              <p className="indic-display text-[21px] text-hero-ink" lang={user.preferred_language}>
                &ldquo;{transcript}&rdquo;
              </p>
            ) : (
              <p className="font-editorial font-light text-[22px] text-hero-ink-2">
                {recording ? "Bolo, Munim-ji sun raha hai…" : "Kya kharcha hua aaj?"}
              </p>
            )}
            {gloss && <p className="text-[13px] text-hero-ink-3 mt-1.5">{gloss}</p>}
          </div>

          {busy && !recording && (
            <div className="mt-4 w-full space-y-2" role="status">
              <div className="flex justify-center flex-wrap gap-1.5">
                {["Hearing · Saaras V4", "Extracting · Sarvam 105B", "Scoring · Prism"].map((step) => (
                  <span key={step} className="rounded-full glass-soft px-2.5 py-1 font-mono-num text-xs text-hero-ink-2">
                    {step}
                  </span>
                ))}
              </div>
              <p className="text-xs text-hero-ink-3 animate-pulse">{busy}</p>
            </div>
          )}

          {/* Parsed result card */}
          {phase === "done" && parsed && (
            <div className="mt-5 w-full rounded-[20px] glass-soft p-4 text-left space-y-3">
              {parsed.slice(0, 3).map((row, i) => {
                const tier = String(row.intent_tier || "need");
                return (
                  <div key={i} className={i > 0 ? "pt-3 border-t border-hero-line" : ""}>
                    <div className="flex justify-between py-1 text-[13px] text-hero-ink-3">
                      <span>Amount</span>
                      <b className="font-mono-num font-normal text-hero-ink">{formatINR(Number(row.amount || 0))}</b>
                    </div>
                    <div className="flex justify-between gap-3 py-1 text-[13px] text-hero-ink-3">
                      <span>Category</span>
                      <b className="font-mono-num font-normal text-hero-ink text-right">
                        {String(row.category || "other").replaceAll("_", " ")} · {tier}
                      </b>
                    </div>
                    {Boolean(row.merchant) && (
                      <div className="flex justify-between gap-3 py-1 text-[13px] text-hero-ink-3">
                        <span>Merchant</span>
                        <b className="font-normal text-hero-ink truncate">{String(row.merchant)}</b>
                      </div>
                    )}
                    {Number(row.convenience_fee_total || 0) > 0 && (
                      <div className="flex justify-between py-1 text-[13px] text-hero-ink-3">
                        <span>Hidden fees</span>
                        <b className="font-mono-num font-normal text-hero-accent">{formatINR(Number(row.convenience_fee_total))}</b>
                      </div>
                    )}
                    <span className={`${TIER_TAG[tier] || "tag"} mt-1`}>{tier}</span>
                  </div>
                );
              })}
              {parsed.length > 3 && <p className="font-mono-num text-xs text-hero-ink-3">+{parsed.length - 3} more</p>}
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 w-full rounded-xl border border-verm/40 bg-verm/15 px-3 py-2 text-[13px] text-hero-ink">
              {error}
            </p>
          )}

          {phase === "idle" && !error && (
            <div className="mt-5 flex flex-wrap justify-center gap-1.5">
              {samples.slice(0, 2).map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setText(sample)}
                  className="rounded-full glass-soft px-3 py-1.5 text-xs text-hero-ink-2 hover:text-hero-ink cursor-pointer max-w-full truncate"
                  lang={user.preferred_language}
                >
                  {sample.slice(0, 38)}
                  {sample.length > 38 ? "…" : ""}
                </button>
              ))}
            </div>
          )}

          <div className="mt-auto pt-6 w-full space-y-2">
            {phase === "done" ? (
              <>
                <button type="button" onClick={closeSheet} className="btn btn-cream w-full h-[46px] rounded-2xl text-sm">
                  <Check className="w-4 h-4" /> Done
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setParsed(null);
                    setHeard(null);
                    setFeedback(null);
                  }}
                  className="w-full h-10 text-[13px] text-hero-ink-2 hover:text-hero-ink cursor-pointer"
                >
                  Log another
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={Boolean(busy) || recording || !text.trim()}
                onClick={() => handleTextSubmit()}
                className="btn btn-cream w-full h-[46px] rounded-2xl text-sm"
              >
                Add to ledger
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  ) : null;

  if (sheetOnly) return sheet;

  return (
    <section className="ledger-sheet px-[22px] py-5 space-y-3.5" aria-label={t("capture_title")}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="font-editorial text-xl tracking-[-0.01em]">{t("capture_title")}</h2>
          <p className="text-[13px] text-ink-3">{t("capture_voice_hint")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLiveDictateMode(!liveDictateMode)}
            title="Toggle Sarvam Real-Time Dictate Streaming WebSocket vs Batch Saaras V4"
            aria-pressed={liveDictateMode}
            className={`chip font-mono-num text-xs ${liveDictateMode ? "bg-verm-soft text-verm-ink border-verm/40" : ""}`}
          >
            <Radio className="w-3 h-3" /> {liveDictateMode ? "LIVE STREAM" : "BATCH STT"}
          </button>
          <button type="button" onClick={() => setMode("quick")} data-active={mode === "quick"} className="chip">
            Voice / Text
          </button>
          <button type="button" onClick={() => setMode("sms")} data-active={mode === "sms"} className="chip">
            <FileText className="w-3.5 h-3.5" /> {t("btn_sms_paste")}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="chip bg-jade-soft text-jade-ink border-jade/30 hover:text-jade-ink"
          >
            <Camera className="w-3.5 h-3.5" /> {t("btn_scan_bill")}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            className="hidden"
            onChange={(e) => handleReceiptFile(e.target.files?.[0])}
          />
        </div>
      </div>

      {/* Main input row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (recording ? toggleVoiceRecording() : openSheetAndRecord())}
          title="Speak expenses in 22 Indian languages (Sarvam Saaras V4)"
          aria-label={recording ? "Stop recording" : "Speak an expense"}
          className={`shrink-0 h-11 w-11 rounded-full btn-voice grid place-items-center cursor-pointer ${recording ? "mic-recording" : ""}`}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
        </button>

        {mode === "sms" ? (
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste bank / UPI debit SMS alerts here (account digits auto-redacted)..."
            aria-label="Bank SMS alerts"
            className="flex-1 ledger-input px-3.5 py-2 font-mono-num text-[13px]"
          />
        ) : (
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleTextSubmit()}
            placeholder={t("capture_voice_hint")}
            aria-label={t("capture_voice_hint")}
            className="flex-1 min-w-0 ledger-input px-3.5 py-2.5 text-sm"
          />
        )}

        <button
          type="button"
          disabled={Boolean(busy) || !text.trim()}
          onClick={() => handleTextSubmit()}
          className="btn btn-ink shrink-0 h-11 px-4"
        >
          <Send className="w-3.5 h-3.5" /> {t("btn_log")}
        </button>
      </div>

      {/* Quick 1-tap examples localized to the user's selected Indian language */}
      {mode === "quick" && (
        <div className="flex flex-wrap gap-1.5">
          {samples.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setText(sample);
              }}
              lang={user.preferred_language}
              className="chip text-xs max-w-full"
            >
              <span className="text-ink-3">Try</span>
              <span className="truncate">
                &ldquo;{sample.slice(0, 48)}
                {sample.length > 48 ? "..." : ""}&rdquo;
              </span>
            </button>
          ))}
        </div>
      )}

      {busy && (
        <p role="status" className="notice animate-pulse">
          {busy}
        </p>
      )}
      {feedback && <p className="notice notice-ok">{feedback}</p>}
      {error && (
        <p role="alert" className="notice notice-err">
          {error}
        </p>
      )}
      {sheet}
    </section>
  );
}
