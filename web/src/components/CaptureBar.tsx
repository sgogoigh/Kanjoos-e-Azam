"use client";

import { useRef, useState } from "react";
import { Camera, FileText, Mic, Radio, Send, Square, Sparkles } from "lucide-react";
import { api, API_BASE } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { float32ToPcm16, formatINR } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onExpenseAdded: (bannerMsg?: string) => void;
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

export default function CaptureBar({ user, onExpenseAdded }: Props) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"quick" | "sms">("quick");
  const [liveDictateMode, setLiveDictateMode] = useState(true);
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dictateWsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalBufferRef = useRef<string>("");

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

        ws.onopen = () => {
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

  return (
    <div className="ledger-sheet p-4 sm:p-5 space-y-3 border-l-[3px] border-l-[var(--accent-vermilion)]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent-vermilion)]" />
          <span className="font-editorial text-base font-semibold">{t("capture_title")}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLiveDictateMode(!liveDictateMode)}
            title="Toggle Sarvam Real-Time Dictate Streaming WebSocket vs Batch Saaras V4"
            className={`px-2.5 py-1 rounded-md font-mono-num text-[10px] font-bold cursor-pointer flex items-center gap-1 border ${
              liveDictateMode
                ? "bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion)]/40"
                : "bg-[var(--bg-inset)] text-[var(--text-muted)] border-[var(--border-subtle)]"
            }`}
          >
            <Radio className="w-3 h-3" /> {liveDictateMode ? "LIVE STREAM" : "BATCH STT"}
          </button>
          <button
            type="button"
            onClick={() => setMode("quick")}
            className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer border ${
              mode === "quick"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                : "bg-[var(--bg-inset)] text-[var(--text-muted)] border-[var(--border-subtle)]"
            }`}
          >
            Voice / Text
          </button>
          <button
            type="button"
            onClick={() => setMode("sms")}
            className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer flex items-center gap-1 border ${
              mode === "sms"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                : "bg-[var(--bg-inset)] text-[var(--text-muted)] border-[var(--border-subtle)]"
            }`}
          >
            <FileText className="w-3 h-3" /> {t("btn_sms_paste")}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-md text-xs font-bold bg-[var(--accent-jade-soft)] text-[var(--accent-jade)] border border-[var(--accent-jade)]/30 cursor-pointer flex items-center gap-1"
          >
            <Camera className="w-3 h-3" /> {t("btn_scan_bill")}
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

      {/* Main Input Row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleVoiceRecording}
          title="Speak expenses in 22 Indian languages (Sarvam Saaras V4)"
          className={`shrink-0 h-11 w-11 rounded-lg flex items-center justify-center transition cursor-pointer ${
            recording
              ? "bg-rose-600 text-white mic-recording"
              : "bg-[var(--accent-vermilion)] text-white hover:opacity-90"
          }`}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
        </button>

        {mode === "sms" ? (
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste bank / UPI debit SMS alerts here (account digits auto-redacted)..."
            className="flex-1 ledger-input px-3.5 py-2 font-mono-num text-xs"
          />
        ) : (
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleTextSubmit()}
            placeholder={t("capture_voice_hint")}
            className="flex-1 ledger-input px-3.5 py-2.5 text-sm"
          />
        )}

        <button
          type="button"
          disabled={Boolean(busy) || !text.trim()}
          onClick={() => handleTextSubmit()}
          className="shrink-0 h-11 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-surface)] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" /> {t("btn_log")}
        </button>
      </div>

      {/* Quick 1-Tap Examples localized to the user's selected Indian language */}
      {mode === "quick" && (
        <div className="flex flex-wrap gap-1.5">
          {(REGIONAL_SAMPLES[user.preferred_language] || REGIONAL_SAMPLES["en-IN"]).map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setText(sample);
              }}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-orange-50 border border-[#EAE2D6] text-[#6B655E] hover:text-[#1C1917] transition cursor-pointer"
            >
              Try: &ldquo;{sample.slice(0, 48)}{sample.length > 48 ? "..." : ""}&rdquo;
            </button>
          ))}
        </div>
      )}

      {busy && <p className="text-xs font-semibold text-[#0F766E] animate-pulse">{busy}</p>}
      {feedback && <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">{feedback}</p>}
      {error && <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{error}</p>}
    </div>
  );
}
