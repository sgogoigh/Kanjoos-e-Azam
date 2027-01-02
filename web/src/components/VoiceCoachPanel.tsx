"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { api, API_BASE, getStoredToken } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { float32ToPcm16, playBase64Audio } from "@/lib/platform";
import type { UserProfile } from "@/types/api";

interface ChatTurn {
  role: "user" | "coach";
  text: string;
  audio?: { audio_base64: string; mime_type: string } | null;
}

type CallState = "" | "calling" | "oncall" | "ended" | "failed";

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
    "How can I reach my top savings goal faster this month?",
  ],
};

export default function VoiceCoachPanel({ user }: { user: UserProfile }) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: "coach",
      text: `${t("greeting_namaste")} ${user.name}. Ask me what is left to spend today, what quick delivery cost you, or what dinner should cost tonight.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);

  // Feature 9: Full-Duplex "Call Munim-ji Live" WebSocket state
  const [callActive, setCallActive] = useState(false);
  const [callState, setCallState] = useState<CallState>("");
  const [micError, setMicError] = useState<string>("");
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
    setMicError("");
    // A call that never connected has failed; one that was up has ended.
    setCallState((prev) => (prev === "" || prev === "failed" ? prev : prev === "calling" ? "failed" : "ended"));
  }

  async function startLiveCall() {
    if (callActive) {
      endLiveCall();
      return;
    }
    const token = getStoredToken();
    if (!token) return;
    setCallState("calling");
    setMicError("");
    try {
      const wsBase = API_BASE.replace(/^http/, "ws");
      const { ticket } = await api.wsTicket();
      const wsUrl = `${wsBase}/api/sarvam/ws/call-munimji?ticket=${encodeURIComponent(ticket)}&language_code=${encodeURIComponent(user.preferred_language)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = async () => {
        setCallActive(true);
        setCallState("oncall");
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
          setMicError(`Microphone is unavailable (${(micErr as Error).message}). Type your question instead.`);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.event === "user.partial") {
            setLivePartial(msg.text || "");
          } else if (msg.event === "user.final") {
            setLivePartial("");
            setMessages((prev) => [...prev, { role: "user", text: msg.text }]);
          } else if (msg.event === "coach.thinking") {
            setCallState("oncall");
          } else if (msg.event === "coach.text") {
            setCallState("oncall");
            setMessages((prev) => [...prev, { role: "coach", text: msg.text }]);
          } else if (msg.event === "coach.audio" && msg.audio_base64) {
            audioQueueRef.current.push(msg.audio_base64);
            drainAudioQueue();
          } else if (msg.event === "coach.complete") {
            setCallState("oncall");
          } else if (msg.event === "error") {
            setCallState("failed");
          }
        } catch {}
      };

      ws.onclose = () => {
        endLiveCall();
      };
    } catch {
      endLiveCall();
      setCallState("failed");
    }
  }

  async function sendText(prompt?: string) {
    const q = (prompt ?? input).trim();
    if (!q || busy) return;
    setInput("");
    if (callActive && wsRef.current?.readyState === WebSocket.OPEN) {
      setMessages((prev) => [...prev, { role: "user", text: q }]);
      wsRef.current.send(JSON.stringify({ type: "text_turn", text: q }));
      return;
    }
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setBusy(true);
    try {
      const res = await api.coachChat(q, true, user.preferred_language);
      setMessages((prev) => [...prev, { role: "coach", text: res.reply, audio: res.audio }]);
      if (res.audio?.audio_base64) {
        playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
      }
    } catch (e) {
      setMessages((prev) => [...prev, { role: "coach", text: `Something went wrong. ${(e as Error).message}` }]);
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
          { role: "user", text: res.transcript },
          { role: "coach", text: res.reply, audio: res.audio },
        ]);
        if (res.audio?.audio_base64) {
          playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
        }
      } catch (e) {
        setMessages((prev) => [...prev, { role: "coach", text: `Could not hear that. ${(e as Error).message}` }]);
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
        { role: "coach", text: res.reply, audio: res.audio },
      ]);
      if (res.audio?.audio_base64) {
        playBase64Audio(res.audio.audio_base64, res.audio.mime_type).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }

  const quickQuestions = REGIONAL_QUICK_QUESTIONS[user.preferred_language] || REGIONAL_QUICK_QUESTIONS["en-IN"];

  const statusText: Record<CallState, string> = {
    "": "",
    calling: t("call_calling", "Calling"),
    oncall: t("call_on", "On call"),
    ended: t("call_ended", "Call ended"),
    failed: t("call_failed", "Couldn't connect. Try again."),
  };

  return (
    <section aria-label={t("coach_title")} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="section-title">{t("coach_title")}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={playMorningBriefing} disabled={busy} className="quiet">
            {t("coach_briefing")}
          </button>
          <button type="button" onClick={startLiveCall} aria-pressed={callActive} className="btn-primary">
            {callActive ? "End call" : t("coach_live_call")}
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {callState && <p className="notice">{statusText[callState]}</p>}
        {micError && <p className="notice err">{micError}</p>}
        {livePartial && (
          <p className="text-body text-ink-2" lang={user.preferred_language}>
            {livePartial}
          </p>
        )}
      </div>

      <div className="sheet">
        <ul className="max-h-[440px] overflow-y-auto" aria-live="polite">
          {messages.map((m, idx) => (
            <li key={idx} className="border-b border-rule px-5 py-3">
              <p className="meta">{m.role === "user" ? "You" : "Munim-ji"}</p>
              <p className="whitespace-pre-wrap text-body text-ink-1">{m.text}</p>
              {m.role === "coach" && m.audio?.audio_base64 && (
                <button
                  type="button"
                  onClick={() => playBase64Audio(m.audio!.audio_base64, m.audio!.mime_type)}
                  className="linkbtn min-h-11"
                >
                  {t("coach_play_reply", "Play reply")}
                </button>
              )}
            </li>
          ))}
        </ul>
        {busy && (
          <p role="status" className="empty-inline">
            Munim-ji is checking your numbers.
          </p>
        )}
      </div>

      <div className="flex flex-col items-start">
        {quickQuestions.map((q) => (
          <button type="button" key={q} onClick={() => sendText(q)} lang={user.preferred_language} className="linkbtn min-h-11">
            {q}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMic}
          aria-pressed={recording}
          aria-label={recording ? "Stop recording" : t("btn_speak")}
          className="quiet"
        >
          {recording ? <Square aria-hidden="true" size={18} strokeWidth={1.75} /> : <Mic aria-hidden="true" size={18} strokeWidth={1.75} />}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendText()}
          placeholder={t("coach_ask_hint", "Ask about your money")}
          aria-label={t("coach_ask_hint", "Ask about your money")}
          className="input min-w-0 flex-1"
        />
        <button type="button" onClick={() => sendText()} disabled={busy || !input.trim()} className="quiet">
          {t("coach_ask", "Ask")}
        </button>
      </div>
    </section>
  );
}
