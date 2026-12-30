"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, PhoneCall, PhoneOff, Send, Square, Sunrise, Volume2 } from "lucide-react";
import { api, API_BASE, getStoredToken } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { float32ToPcm16, playBase64Audio } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface ChatTurn {
  role: "user" | "coach";
  text: string;
  model?: string;
  audio?: { audio_base64: string; mime_type: string } | null;
}

const REGIONAL_QUICK_QUESTIONS: Record<string, string[]> = {
  "ta-IN": [
    "இந்த மாதம் convenience fees மற்றும் impulse செலவு எவ்வளவு?",
    "இன்று ₹600 சினிமா செல்லலாமா? என் daily budget பாதிக்குமா?",
    "என் சேமிப்பு இலக்கை விரைவாக அடைய என்ன செய்யலாம்?",
  ],
  "bn-IN": [
    "এই মাসে convenience fees আর impulse খরচ কত হয়েছে?",
    "আজ ₹600 মুভি দেখলে কি আমার ডেইলি বাজেট ভেঙে যাবে?",
    "আমার গোল জারে আরও দ্রুত টাকা জমানোর উপায় কী?",
  ],
  "kn-IN": [
    "ಈ ತಿಂಗಳು convenience fees ಮತ್ತು impulse ಖರ್ಚು ಎಷ್ಟು ಆಗಿದೆ?",
    "ಇಂದು ₹600 ಸಿನಿಮಾಗೆ ಹೋದರೆ ನನ್ನ ದೈನಂದಿನ ಬಜೆಟ್ ಮುರಿಯುತ್ತದೆಯೇ?",
    "ನನ್ನ ಉಳಿತಾಯ ಗುರಿಯನ್ನು ವೇಗವಾಗಿ ತಲುಪುವುದು ಹೇಗೆ?",
  ],
  "te-IN": [
    "ఈ నెల convenience fees మరియు impulse ఖర్చు ఎంత?",
    "ఈరోజు ₹600 సినిమాకి వెళ్ళవచ్చా?",
    "నా సేవింగ్స్ గోల్ త్వరగా చేరుకోవడం ఎలా?",
  ],
  "mr-IN": [
    "या महिन्यात convenience fees आणि impulse खर्च किती झाला?",
    "आज ₹600 चित्रपट पाहिला तर माझे बजेट बिघडेल का?",
    "माझे बचत ध्येय लवकर कसे पूर्ण करू?",
  ],
  "hi-IN": [
    "Iss mahine convenience fees aur impulse pe kitna kharch hua?",
    "Can I afford a ₹600 movie outing tonight without breaking my daily goal?",
    "How can I reach my Goa Friends Trip jar faster this month?",
  ],
  "en-IN": [
    "How much did I lose to convenience fees and impulse buys this month?",
    "Can I afford a ₹600 movie outing tonight without breaking my daily goal?",
    "How can I reach my top Savings Goal Jar faster this month?",
  ],
};

export default function VoiceCoachPanel({ user }: { user: UserProfile }) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: "coach",
      text: `${t("greeting_namaste")} ${user.name}! Ask me anything about your ${t("daily_safe_to_spend")}, quick-commerce leaks, or tonight's dinner budget in ${user.preferred_language}.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);

  // Feature 9: Full-Duplex "Call Munim-ji Live" WebSocket state
  const [callActive, setCallActive] = useState(false);
  const [callStatus, setCallStatus] = useState<string>("");
  const [livePartial, setLivePartial] = useState<string>("");
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const playingQueueRef = useRef(false);

  const mrRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      endLiveCall();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function drainAudioQueue() {
    if (playingQueueRef.current) return;
    playingQueueRef.current = true;
    while (audioQueueRef.current.length > 0) {
      const b64 = audioQueueRef.current.shift();
      if (b64) {
        try {
          await playBase64Audio(b64, "audio/mpeg");
        } catch {
          try {
            await playBase64Audio(b64, "audio/wav");
          } catch {}
        }
      }
    }
    playingQueueRef.current = false;
  }

  function endLiveCall() {
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "end" }));
      }
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setCallActive(false);
    setLivePartial("");
    setCallStatus("");
  }

  async function startLiveCall() {
    if (callActive) {
      endLiveCall();
      return;
    }
    const token = getStoredToken();
    if (!token) return;
    setCallStatus("Connecting full-duplex Sarvam voice call...");
    try {
      const wsBase = API_BASE.replace(/^http/, "ws");
      const { ticket } = await api.wsTicket();
      const wsUrl = `${wsBase}/api/sarvam/ws/call-munimji?ticket=${encodeURIComponent(ticket)}&language_code=${encodeURIComponent(user.preferred_language)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = async () => {
        setCallActive(true);
        setCallStatus("Connected — speak naturally in your language!");
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamRef.current = stream;
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          proc.onaudioprocess = (ev) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const pcm = float32ToPcm16(ev.inputBuffer.getChannelData(0), ctx.sampleRate, 16000);
            ws.send(pcm.buffer);
          };
          src.connect(proc);
          proc.connect(ctx.destination);
        } catch (micErr) {
          setCallStatus(`Mic unavailable (${(micErr as Error).message}) — you can still type turns on the live call!`);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event === "user.partial") {
            setLivePartial(msg.text || "");
          } else if (msg.event === "user.final") {
            setLivePartial("");
            setMessages((prev) => [...prev, { role: "user", text: `📞 ${msg.text}` }]);
          } else if (msg.event === "coach.thinking") {
            setCallStatus("Munim-ji is checking your budget...");
          } else if (msg.event === "coach.text") {
            setCallStatus("Munim-ji speaking live...");
            setMessages((prev) => [...prev, { role: "coach", text: `📞 ${msg.text}`, model: `Live Call · ${msg.model || "sarvam-105b-conversations"}` }]);
          } else if (msg.event === "coach.audio" && msg.audio_base64) {
            audioQueueRef.current.push(msg.audio_base64);
            drainAudioQueue();
          } else if (msg.event === "coach.complete") {
            setCallStatus("Listening — go ahead and speak!");
          } else if (msg.event === "error") {
            setCallStatus(`Call error: ${msg.detail}`);
          }
        } catch {}
      };

      ws.onclose = () => {
        endLiveCall();
      };
    } catch (e) {
      setCallStatus(`Could not start live call: ${(e as Error).message}`);
      endLiveCall();
    }
  }

  async function sendText(prompt?: string) {
    const q = (prompt ?? input).trim();
    if (!q || busy) return;
    setInput("");
    if (callActive && wsRef.current?.readyState === WebSocket.OPEN) {
      setMessages((prev) => [...prev, { role: "user", text: `📞 ${q}` }]);
      wsRef.current.send(JSON.stringify({ type: "text_turn", text: q }));
      return;
    }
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
      stream.getTracks().forEach((tr) => tr.stop());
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
      setMessages((prev) => [
        ...prev,
        { role: "coach", text: `🌅 ${res.reply}`, model: "sarvam-105b-conversations + bulbul", audio: res.audio },
      ]);
      if (res.audio?.audio_base64) {
        playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }

  const quickQuestions = REGIONAL_QUICK_QUESTIONS[user.preferred_language] || REGIONAL_QUICK_QUESTIONS["en-IN"];

  return (
    <section aria-label={t("coach_title")} className="dusk-panel rounded-[22px] flex flex-col min-h-[620px] shadow-[0_30px_60px_-34px_rgba(40,20,60,.7)]">
      <div className="px-6 pt-6 pb-4 flex flex-wrap items-end justify-between gap-3 border-b border-hero-line">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative h-12 w-12 shrink-0 rounded-full btn-voice grid place-items-center font-editorial text-xl" aria-hidden="true">
            मु
            {callActive && <span className="orb-ring" />}
          </div>
          <div className="min-w-0">
            <p className="hero-kicker">Voice studio · {user.preferred_language}</p>
            <h2 className="font-editorial font-light text-[26px] leading-tight tracking-[-0.01em]">{t("coach_title")}</h2>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={startLiveCall}
            aria-pressed={callActive}
            className={`btn h-10 ${callActive ? "btn-voice orb-pulse" : "btn-cream"}`}
          >
            {callActive ? <PhoneOff className="w-4 h-4" /> : <PhoneCall className="w-4 h-4" />}
            {callActive ? "End Live Call" : t("coach_live_call")}
          </button>
          <button onClick={playMorningBriefing} disabled={busy} className="btn h-10 glass-soft text-hero-ink">
            <Sunrise className="w-4 h-4 text-hero-accent" /> {t("coach_briefing")}
          </button>
        </div>
      </div>

      {callStatus && (
        <div role="status" className="mx-6 mt-4 rounded-xl glass-soft px-4 py-2.5 text-[13px] text-hero-ink-2 flex flex-wrap items-center justify-between gap-2">
          <span>📞 {callStatus}</span>
          {livePartial && (
            <span className="indic-display italic text-hero-ink" lang={user.preferred_language}>
              &ldquo;{livePartial}&rdquo;
            </span>
          )}
        </div>
      )}

      <div className="flex-1 px-6 py-5 space-y-3.5 overflow-y-auto max-h-[440px]" aria-live="polite">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"} fade-up`}>
            <div
              className={`max-w-[82%] px-4 py-3 text-[14.5px] leading-relaxed ${
                m.role === "user"
                  ? "rounded-[18px] rounded-br-md bg-hero-ink text-cream-ink"
                  : "rounded-[18px] rounded-bl-md glass-soft text-hero-ink"
              }`}
            >
              <p className="whitespace-pre-wrap indic-display text-[14.5px]">{m.text}</p>
              {m.role === "coach" && (m.audio || m.model) && (
                <div className="flex items-center justify-between gap-3 mt-2 pt-2 border-t border-hero-line">
                  <span className="font-mono-num text-[11px] text-hero-ink-3">{m.model}</span>
                  {m.audio?.audio_base64 && (
                    <button
                      onClick={() => playBase64Audio(m.audio!.audio_base64, m.audio!.mime_type)}
                      className="inline-flex items-center gap-1 text-xs text-hero-accent cursor-pointer hover:underline"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> {t("btn_speak")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div role="status" className="flex items-center gap-2 text-[13px] text-hero-ink-3">
            <span className="flex gap-1" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className="w-1 h-3 rounded-[3px] bg-hero-accent wave-bar" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
            Munim-ji is checking your numbers &amp; speaking…
          </div>
        )}
      </div>

      <div className="px-6 pt-4 pb-6 border-t border-hero-line space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {quickQuestions.map((q) => (
            <button
              key={q}
              onClick={() => sendText(q)}
              lang={user.preferred_language}
              className="text-[13px] px-3 py-1.5 rounded-full glass-soft text-hero-ink-2 hover:text-hero-ink cursor-pointer text-left"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleMic}
            aria-pressed={recording}
            aria-label={recording ? "Stop recording" : "Ask by voice"}
            className={`h-11 w-11 shrink-0 rounded-full btn-voice grid place-items-center cursor-pointer ${recording ? "mic-recording" : ""}`}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendText()}
            placeholder={t("capture_voice_hint")}
            aria-label={t("capture_voice_hint")}
            className="flex-1 min-w-0 hero-input px-4 py-2.5 text-sm"
          />
          <button onClick={() => sendText()} disabled={busy || !input.trim()} className="btn btn-cream h-11 px-4">
            <Send className="w-4 h-4" /> {t("btn_log")}
          </button>
        </div>
      </div>
    </section>
  );
}
