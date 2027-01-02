"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import HoldToSpeak, { Waveform } from "@/components/ledger/HoldToSpeak";
import { api, API_BASE } from "@/lib/api";
import { formatINR, TIER_LABEL } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { enqueue, isOffline } from "@/lib/offlineQueue";
import { float32ToPcm16 } from "@/lib/platform";
import { getVoiceMode } from "@/lib/voiceMode";
import type { UserProfile } from "@/types/api";

export type ParsedRow = Record<string, unknown>;

interface Props {
  user: UserProfile;
  /** Called after entries are saved. `saved` carries the new rows so the ledger can highlight them. */
  onExpenseAdded: (bannerMsg?: string, saved?: ParsedRow[]) => void;
  /** Called when a typed entry is kept for later because the device is offline. */
  onQueued?: () => void;
}

/** Saved items may arrive flat or nested under `expense` (backend shape); read either. */
function flatRows(rows: ParsedRow[]): ParsedRow[] {
  return rows.map((r) => (r && typeof r.expense === "object" && r.expense ? { ...r, ...(r.expense as ParsedRow) } : r));
}

function loggedMsg(count: number) {
  return count === 1 ? "Logged 1 entry" : `Logged ${count} entries`;
}

const MIC_DENIED = "Microphone is off. Type instead, or allow it in browser settings.";
const NO_AMOUNT = "No amount found. Try: Blinkit 240 doodh aur chips";

function micMessage(e: unknown, denied = MIC_DENIED) {
  const name = (e as { name?: string })?.name || "";
  return name === "NotAllowedError" || name === "SecurityError" || name === "NotFoundError" ? denied : `Couldn't start the microphone. ${(e as Error).message}`;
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

export default function CaptureBar({ user, onExpenseAdded, onQueued }: Props) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"quick" | "sms">("quick");
  const [liveDictateMode, setLiveDictateMode] = useState(true);
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedRow[] | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dictateWsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalBufferRef = useRef<string>("");
  // Hold to speak: releasing the button logs what was heard ("Release to log").
  const submitOnFinalRef = useRef(false);
  // A release that lands before the socket or recorder is ready stops it as soon as it starts.
  const pendingStopRef = useRef(false);

  // Voice mode is chosen in Settings (Live, or After you stop).
  useEffect(() => {
    setLiveDictateMode(getVoiceMode() === "live");
  }, []);

  useEffect(() => {
    if (recording && pendingStopRef.current) {
      pendingStopRef.current = false;
      stopCapture();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  async function handleTextSubmit(inputStr?: string) {
    const val = (inputStr ?? text).trim();
    if (!val) return;
    setError(null);
    setFeedback(null);
    if (isOffline()) {
      enqueue(val, mode === "sms" ? "sms" : "manual");
      setText("");
      setHeard(val);
      setParsed(null);
      onQueued?.();
      return;
    }
    setBusy("Reading");
    try {
      const res = await api.parseText(val, mode === "sms" ? "sms" : "manual", true);
      const count = res.saved_expenses.length;
      if (count === 0 && res.duplicates_skipped > 0) {
        setFeedback(res.duplicates_skipped === 1 ? "Skipped 1 duplicate SMS entry." : `Skipped ${res.duplicates_skipped} duplicate SMS entries.`);
      } else if (count === 0) {
        setError(NO_AMOUNT);
      } else {
        setText("");
        setHeard(val);
        const rows = flatRows(res.saved_expenses);
        setParsed(rows);
        onExpenseAdded(loggedMsg(count), rows);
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
    setActiveStream(null);
  }

  /** Release of the hold button: stop listening and log what was heard. */
  function stopCapture() {
    if (dictateWsRef.current) {
      submitOnFinalRef.current = true;
      stopLiveDictation();
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      setRecording(false);
    } else {
      pendingStopRef.current = true;
    }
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
    setParsed(null);
    setHeard(null);
    pendingStopRef.current = false;
    submitOnFinalRef.current = false;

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
        setActiveStream(stream);
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;

        const onOpen = () => {
          setRecording(true);
          setBusy(null);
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
              if (finalText && submitOnFinalRef.current) {
                submitOnFinalRef.current = false;
                handleTextSubmit(finalText);
              } else if (finalText) {
                setFeedback("Check the words, then press Enter to log.");
              }
            } else if (msg.event === "error") {
              setError(`Live voice stopped: ${msg.detail}`);
              stopLiveDictation();
              setBusy(null);
            }
          } catch {}
        };

        ws.onerror = () => {
          setError("Live voice isn't available right now. Type instead, or set Voice mode to After you stop in Settings.");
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
        setError(micMessage(e, t("mic_denied", MIC_DENIED)));
        stopLiveDictation();
        return;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setActiveStream(stream);
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setActiveStream(null);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        setBusy("Reading");
        try {
          const res = await api.parseVoice(blob, user.preferred_language, true);
          const count = res.parse_result.saved_expenses.length;
          setHeard(res.transcript);
          if (count === 0) {
            setError(NO_AMOUNT);
          } else {
            const rows = flatRows(res.parse_result.saved_expenses);
            setParsed(rows);
            onExpenseAdded(loggedMsg(count), rows);
          }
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
      setError(micMessage(e, t("mic_denied", MIC_DENIED)));
    }
  }

  async function handleReceiptFile(file: File | undefined) {
    if (!file) return;
    setBusy("Reading the bill");
    setError(null);
    setFeedback(null);
    try {
      const res = await api.scanReceipt(file, true);
      const cand = res.candidate as { merchant?: string; amount?: number; convenience_fee_total?: number };
      setHeard(null);
      setFeedback(
        `Read ${cand.merchant || "the bill"}: ${formatINR(Number(cand.amount || 0))}` +
          (cand.convenience_fee_total ? `, fees ${formatINR(cand.convenience_fee_total)}` : "") +
          "."
      );
      onExpenseAdded(loggedMsg(1));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const samples = REGIONAL_SAMPLES[user.preferred_language] || REGIONAL_SAMPLES["en-IN"];
  const first = parsed?.[0];
  const loggedAs = first
    ? [
        String(first.merchant || first.description || ""),
        formatINR(Number(first.user_share_amount || first.amount || 0)),
        TIER_LABEL[String(first.intent_tier || "need")] || String(first.intent_tier || ""),
      ]
        .filter(Boolean)
        .join(", ") + (parsed && parsed.length > 1 ? `, and ${parsed.length - 1} more` : "")
    : "";

  let status: React.ReactNode = null;
  if (recording) {
    status = (
      <div className="heard">
        <Waveform stream={activeStream} />
        <span>{t("listening", "Listening")}</span>
        {text && <q lang={user.preferred_language}>{text}</q>}
      </div>
    );
  } else if (busy) {
    status = (
      <p className="heard">
        <span>{busy}</span>
        {heard && <q lang={user.preferred_language}>{heard}</q>}
      </p>
    );
  } else if (error) {
    status = (
      <p className="inline-error" role="alert">
        <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
        <span>{error}</span>
      </p>
    );
  } else if (heard) {
    status = (
      <p className="heard">
        <span>{t("heard_label", "Heard")}</span>
        <q lang={user.preferred_language}>{heard}</q>
        <span>{parsed ? `logged as ${loggedAs}` : "Waiting to sync"}</span>
      </p>
    );
  } else if (feedback) {
    status = <p className="heard">{feedback}</p>;
  }

  return (
    <section aria-label={t("capture_title")}>
      <h2 className="sr-only">{t("capture_title")}</h2>
      <div className="capture">
        <HoldToSpeak
          recording={recording}
          disabled={Boolean(busy)}
          onStart={() => {
            if (!recording) toggleVoiceRecording();
          }}
          onStop={stopCapture}
          holdLabel={t("btn_hold_speak", "Hold to speak")}
          releaseLabel={t("btn_release_log", "Release to log")}
        />
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && !recording) handleTextSubmit();
          }}
        >
          {mode === "sms" ? (
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste bank or UPI debit SMS here. Account numbers are hidden before saving."
              aria-label={t("btn_sms_paste")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleTextSubmit();
                }
              }}
            />
          ) : (
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Or type it: ${samples[0].split(",")[0]}`}
              aria-label={t("capture_voice_hint")}
              lang={user.preferred_language}
              enterKeyHint="done"
            />
          )}
          <button type="submit" className="sr-only" disabled={Boolean(busy) || !text.trim()}>
            {t("btn_log")}
          </button>
          <kbd aria-hidden="true">{mode === "sms" ? "Ctrl Enter" : "Enter"}</kbd>
        </form>
      </div>

      <div className="capture-tools">
        <button type="button" className="linkbtn muted" onClick={() => setMode(mode === "sms" ? "quick" : "sms")} aria-pressed={mode === "sms"}>
          {mode === "sms" ? t("capture_voice_hint") : t("btn_sms_paste")}
        </button>
        <button type="button" className="linkbtn muted" onClick={() => fileInputRef.current?.click()}>
          {t("btn_scan_bill")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf"
          capture="environment"
          className="hidden"
          onChange={(e) => handleReceiptFile(e.target.files?.[0])}
        />
        {mode === "quick" && !text && samples[1] && (
          <button type="button" className="linkbtn muted" onClick={() => setText(samples[1])} lang={user.preferred_language}>
            Try: {samples[1].length > 44 ? `${samples[1].slice(0, 44)}...` : samples[1]}
          </button>
        )}
      </div>

      <div aria-live="polite">{status}</div>
    </section>
  );
}
