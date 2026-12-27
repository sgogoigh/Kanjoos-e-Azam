"use client";

import { useRef, useState } from "react";
import { Mic, Send, Square, Sunrise, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { playBase64Audio } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface ChatTurn {
  role: "user" | "coach";
  text: string;
  model?: string;
  audio?: { audio_base64: string; mime_type: string } | null;
}

const QUICK_QUESTIONS = [
  "Iss mahine convenience fees aur impulse pe kitna kharch hua?",
  "Can I afford a ₹600 movie outing tonight without breaking my daily goal?",
  "How can I reach my Goa Friends Trip jar faster this month?",
];

export default function VoiceCoachPanel({ user }: { user: UserProfile }) {
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: "coach",
      text: `Namaste ${user.name}! Ask me anything about your daily Safe-to-Spend, Blinkit leaks, Goa Jar, or tonight's dinner budget in your preferred language (${user.preferred_language}).`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function sendText(prompt?: string) {
    const q = (prompt ?? input).trim();
    if (!q || busy) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setBusy(true);
    try {
      const res = await api.coachChat(q, true, user.preferred_language);
      setMessages((prev) => [...prev, { role: "coach", text: res.reply, model: res.model_used, audio: res.audio }]);
      if (res.audio?.audio_base64) {
        playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
      }
    } catch (e) {
      setMessages((prev) => [...prev, { role: "coach", text: `Oops: ${(e as Error).message}` }]);
    } finally {
      setBusy(false);
    }
  }

  async function toggleMic() {
    if (recording) {
      mrRef.current?.stop();
      setRecording(false);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream);
    chunksRef.current = [];
    mr.ondataavailable = (ev) => ev.data.size > 0 && chunksRef.current.push(ev.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
      setBusy(true);
      try {
        const res = await api.coachVoice(blob, user.preferred_language);
        setMessages((prev) => [
          ...prev,
          { role: "user", text: `🎙️ ${res.transcript}` },
          { role: "coach", text: res.reply, model: `${res.stt_model} + ${res.model_used}`, audio: res.audio },
        ]);
        if (res.audio?.audio_base64) {
          playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
        }
      } catch (e) {
        setMessages((prev) => [...prev, { role: "coach", text: `Voice coach error: ${(e as Error).message}` }]);
      } finally {
        setBusy(false);
      }
    };
    mrRef.current = mr;
    mr.start();
    setRecording(true);
  }

  async function playMorningBriefing() {
    setBusy(true);
    try {
      const res = await api.morningBriefing(true);
      setMessages((prev) => [...prev, { role: "coach", text: `🌅 ${res.reply}`, model: "sarvam-105b-conversations + bulbul", audio: res.audio }]);
      if (res.audio?.audio_base64) {
        playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-3xl bg-white border border-[#EAE2D6] overflow-hidden flex flex-col min-h-[520px]">
      <div className="bg-[#122620] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold">Munim-ji / Kanjoos Multilingual Voice Coach</h3>
          <p className="text-xs text-emerald-100/80">
            Powered by Sarvam Saaras V4 + Sarvam-105B-Conversations + Bulbul TTS ({user.preferred_language} · {user.persona})
          </p>
        </div>
        <button
          onClick={playMorningBriefing}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#122620] px-3.5 py-2 text-xs font-extrabold cursor-pointer"
        >
          <Sunrise className="w-4 h-4" /> 15s Morning Briefing
        </button>
      </div>

      <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px] bg-[#FAF7F2]">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                m.role === "user" ? "bg-[#122620] text-white" : "bg-white border border-[#EAE2D6] text-[#1C1917]"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.role === "coach" && (m.audio || m.model) && (
                <div className="flex items-center justify-between gap-3 mt-2 pt-2 border-t border-[#EAE2D6]/60 text-[11px] text-[#6B655E]">
                  <span>{m.model}</span>
                  {m.audio?.audio_base64 && (
                    <button
                      onClick={() => playBase64Audio(m.audio!.audio_base64, m.audio!.mime_type)}
                      className="inline-flex items-center gap-1 font-bold text-[#0F766E] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Replay Voice
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs font-semibold text-[#0F766E] animate-pulse">Munim-ji is checking your numbers & speaking...</p>}
      </div>

      <div className="p-4 border-t border-[#EAE2D6] bg-white space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => sendText(q)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-orange-50 border border-[#EAE2D6] font-semibold cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleMic}
            className={`h-11 w-11 shrink-0 rounded-2xl flex items-center justify-center cursor-pointer ${
              recording ? "bg-rose-600 text-white mic-recording" : "bg-[#EA580C] text-white"
            }`}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendText()}
            placeholder="Ask Munim-ji in Hindi, Tamil, Telugu, Bengali, Kannada, or Hinglish..."
            className="flex-1 rounded-2xl border border-[#EAE2D6] bg-[#FAF7F2] px-4 py-2.5 text-sm"
          />
          <button
            onClick={() => sendText()}
            disabled={busy || !input.trim()}
            className="h-11 px-4 rounded-2xl bg-[#122620] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" /> Ask
          </button>
        </div>
      </div>
    </div>
  );
}
