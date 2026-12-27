"use client";

import { useRef, useState } from "react";
import { Camera, FileText, Mic, Send, Square, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface Props {
  user: UserProfile;
  onExpenseAdded: (bannerMsg?: string) => void;
}

const SAMPLE_PROMPTS = [
  "Chai 20, Indiranagar se Majestic auto 180, Blinkit 245 milk aur chips",
  "Zepto 248: Doritos 50, Diet Coke 40, Milk 68, Handling Fee 45",
  "Paid 2400 at Meghana Foods for 4 friends, Rahul Priya Amit owe me",
];

export default function CaptureBar({ user, onExpenseAdded }: Props) {
  const [mode, setMode] = useState<"quick" | "sms">("quick");
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  async function toggleVoiceRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError(null);
    setFeedback(null);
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
    <div className="rounded-3xl bg-white border border-[#EAE2D6] p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#EA580C]" />
          <span className="text-sm font-extrabold text-[#122620]">Zero-Friction Multi-Modal Capture</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("quick")}
            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
              mode === "quick" ? "bg-[#122620] text-white" : "bg-[#FAF7F2] text-[#6B655E]"
            }`}
          >
            Voice / Hinglish
          </button>
          <button
            type="button"
            onClick={() => setMode("sms")}
            className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer flex items-center gap-1 ${
              mode === "sms" ? "bg-[#122620] text-white" : "bg-[#FAF7F2] text-[#6B655E]"
            }`}
          >
            <FileText className="w-3 h-3" /> Bank SMS Paste
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer flex items-center gap-1"
          >
            <Camera className="w-3 h-3" /> Scan Bill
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
          className={`shrink-0 h-12 w-12 rounded-2xl flex items-center justify-center transition cursor-pointer ${
            recording
              ? "bg-rose-600 text-white mic-recording"
              : "bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-md shadow-orange-600/25"
          }`}
        >
          {recording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {mode === "sms" ? (
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste bank / UPI debit SMS alerts here (account digits auto-redacted)..."
            className="flex-1 rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2 text-sm focus:outline-none focus:border-[#0F766E]"
          />
        ) : (
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleTextSubmit()}
            placeholder='Speak or type: "Chai 20, Indiranagar se Majestic auto 180, Blinkit 240 chips aur doodh"'
            className="flex-1 rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-3 text-sm focus:outline-none focus:border-[#0F766E]"
          />
        )}

        <button
          type="button"
          disabled={Boolean(busy) || !text.trim()}
          onClick={() => handleTextSubmit()}
          className="shrink-0 h-12 px-4 rounded-2xl bg-[#122620] hover:bg-[#1b3a31] text-white text-sm font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-4 h-4" /> Log
        </button>
      </div>

      {/* Quick 1-Tap Examples */}
      {mode === "quick" && (
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setText(sample);
              }}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-orange-50 border border-[#EAE2D6] text-[#6B655E] hover:text-[#1C1917] transition cursor-pointer"
            >
              Try: &ldquo;{sample.slice(0, 44)}...&rdquo;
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
