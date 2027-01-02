import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaComments, FaTimes, FaPaperPlane, FaMicrophone, FaStop } from 'react-icons/fa';
import { useClinic } from '../../context/ClinicContext';
import { useClinicSnapshot } from '../../hooks/useClinicSnapshot';
import { spokenLocal } from '../../utils/consoleBrief';
import { planConsoleCommand } from '../../utils/consoleCommands';
import { runConsoleAction } from '../../utils/consoleActions';
import { askGemini } from '../../utils/geminiChat';

// التعرف الصوتي من المتصفح نفسه (Web Speech API) — بدون أي خدمة خارجية.
// مو كل متصفح بيدعمه؛ وقتها بيضل السؤال بالكتابة شغال وبيبين السبب.
const SpeechRecognitionImpl = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
  : null;

const ConsoleChat = ({ embedded = false }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { clinicPath, clinicId, isAdmin } = useClinic();
  const brief = useClinicSnapshot(pathname);
  const [open, setOpen] = useState(embedded);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      system: true,
      text: 'أهلين. احكي عادي بصوتك أو اكتب — مواعيد اليوم، كم زبون عندي، أو شو ناقص لأكمل؟',
    },
  ]);
  const scroller = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceSupported = !!SpeechRecognitionImpl;

  useEffect(() => {
    if (open && !embedded) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, embedded]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open, busy]);

  useEffect(() => () => {
    try { recognitionRef.current?.abort(); } catch { /* خلص */ }
  }, []);

  const send = async (override) => {
    const q = String(override ?? draft).trim();
    if (!q || busy) return;
    setDraft('');
    const prior = messages;
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const planned = planConsoleCommand(brief, q, prior);
      let reply;
      if (planned?.action) {
        if (!isAdmin) reply = { answer: 'بس صاحب المحل بيعدّل هون.', links: planned.links || [] };
        else {
          try {
            const done = await runConsoleAction(planned.action, { clinicPath, clinicId });
            reply = { answer: done.answer, links: planned.links || [] };
          } catch {
            reply = { answer: 'ما انحفظ. جرّب من الصفحة نفسها.', links: planned.links || [] };
          }
        }
      } else if (planned) {
        reply = planned;
      } else {
        const local = spokenLocal(brief, q, prior);
        if (local.understood === false) {
          reply = await askGemini({
            briefText: brief.text,
            history: prior,
            question: q,
            pathname,
            clinicId,
          });
        } else {
          reply = local;
        }
      }
      setMessages((m) => [...m, { role: 'assistant', text: reply.answer, links: reply.links || [] }]);
      // التنقّل للصفحة المطلوبة بدون إغلاق اللوحة، حتى يضل الرد ظاهرًا.
      // بصفحة المساعد نفسها جواب «شو ناقص» بيضل هون وما بيطيّر المحادثة.
      if (reply.navigate && !(embedded && reply.setupReply)) navigate(reply.navigate);
    } catch {
      const local = spokenLocal(brief, q, prior);
      setMessages((m) => [...m, {
        role: 'assistant',
        text: local.answer,
        links: local.links || [],
      }]);
    } finally {
      setBusy(false);
      if (!embedded) inputRef.current?.focus();
    }
  };

  const stopListening = () => {
    try { recognitionRef.current?.stop(); } catch { /* خلص */ }
    setListening(false);
  };

  const startListening = () => {
    if (listening) {
      stopListening();
      return;
    }
    if (!voiceSupported) {
      setVoiceNote('هالمتصفح ما بيدعم السؤال بالصوت. اكتب سؤالك هون وبيجاوبك عادي.');
      return;
    }
    setVoiceNote('');
    const recognition = new SpeechRecognitionImpl();
    recognitionRef.current = recognition;
    recognition.lang = 'ar';
    recognition.interimResults = true;
    recognition.continuous = false;
    let finalText = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalText += transcript;
        else interim += transcript;
      }
      setDraft((finalText + interim).trim());
    };
    recognition.onerror = (event) => {
      setListening(false);
      const code = event?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setVoiceNote('ما انسمح باستخدام المايك. اسمح للمتصفح بالمايك من إعدادات الموقع، أو اكتب سؤالك.');
      } else if (code === 'no-speech') {
        setVoiceNote('ما سمعت شي. قرّب من المايك واحكي مرة ثانية، أو اكتب سؤالك.');
      } else if (code === 'language-not-supported') {
        setVoiceNote('هالمتصفح ما بيفهم عربي بالصوت. اكتب سؤالك هون وبيجاوبك عادي.');
      } else if (code !== 'aborted') {
        setVoiceNote('الصوت ما اشتغل هالمرة. اكتب سؤالك هون وبيجاوبك عادي.');
      }
    };
    recognition.onend = () => {
      setListening(false);
      const heard = finalText.trim();
      if (heard) send(heard);
    };
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setVoiceNote('الصوت ما اشتغل هالمرة. اكتب سؤالك هون وبيجاوبك عادي.');
    }
  };

  // بصفحة /assistant المساعد نفسه معروض داخل الصفحة، فما في زر عائم مكرر
  if (!embedded && pathname === '/assistant') return null;

  const panel = (
    <div className={embedded
      ? 'flex h-[min(34rem,calc(100dvh-16rem))] min-h-[22rem] flex-col overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] dark:border-white/10 dark:bg-[#111827]'
      : 'fixed z-[60] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] w-[min(24rem,calc(100vw-1.5rem))] h-[min(36rem,calc(100dvh-5rem))] rounded-3xl bg-white dark:bg-[#111827] border border-[#DCEBE2] dark:border-white/10 shadow-2xl flex flex-col overflow-hidden'}
    >
      <header className="px-4 py-3 bg-[#059669] text-white flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-product text-lg leading-none">مساعدة ذكية</p>
          <p className="text-[11px] text-white/70 mt-1">اسألها عن محلك بصوتك أو بالكتابة</p>
        </div>
        {!embedded && (
          <div className="flex items-center gap-1">
            <button type="button" className="p-2 rounded-lg hover:bg-white/10" aria-label="إغلاق" onClick={() => setOpen(false)}>
              <FaTimes />
            </button>
          </div>
        )}
      </header>

      <div ref={scroller} className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.map((m, i) => (
          <div key={`${m.role}-${i}`} className={`text-sm leading-relaxed ${m.role === 'user' ? 'mr-8' : 'ml-4'}`}>
            <div className={`rounded-2xl px-3 py-2 whitespace-pre-wrap ${m.role === 'user' ? 'bg-[#059669] text-white' : 'bg-[#F2FAF6] dark:bg-[#1A2C38]'}`}>
              {m.text}
            </div>
            {m.links?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {m.links.map((l) => (
                  <Link
                    key={`${l.path}-${l.label}`}
                    to={l.path}
                    className="text-[11px] px-2 py-1 rounded-full bg-[#059669] text-white"
                    onClick={() => { if (!embedded) setOpen(false); }}
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-xs text-stone-400">عم بتقرأ وبترد...</p>}
        {listening && <p className="text-xs font-bold text-[#047857]" role="status">عم بسمعك… احكي سؤالك</p>}
        {voiceNote && <p className="text-xs font-bold text-[#B45309]" role="status">{voiceNote}</p>}
      </div>

      <form
        className="p-3 flex gap-2"
        onSubmit={(e) => { e.preventDefault(); send(); }}
      >
        <button
          type="button"
          onClick={startListening}
          disabled={busy}
          className={`w-12 shrink-0 rounded-xl flex items-center justify-center disabled:opacity-40 ${listening ? 'bg-[#DC2626] text-white' : 'bg-[#ECFDF5] text-[#047857] border border-[#C9EEE0]'}`}
          aria-label={listening ? 'وقف السماع' : 'اسأل بصوتك'}
          aria-pressed={listening}
          title={voiceSupported ? 'اسأل بصوتك' : 'هالمتصفح ما بيدعم الصوت — اكتب سؤالك'}
        >
          {listening ? <FaStop /> : <FaMicrophone />}
        </button>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="flex-1 min-w-0 p-3 rounded-xl bg-[#F2FAF6] dark:bg-[#1A2C38] outline-none focus:ring-2 focus:ring-[#059669]/30 text-sm"
          placeholder={listening ? 'عم بسمعك…' : 'اكتب أو احكي اللي بدك ياه...'}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !draft.trim()} className="w-12 shrink-0 rounded-xl bg-[#059669] text-white flex items-center justify-center disabled:opacity-40" aria-label="إرسال">
          <FaPaperPlane />
        </button>
      </form>
    </div>
  );

  if (embedded) return panel;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`fixed z-[55] bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] w-14 h-14 rounded-2xl bg-[#059669] text-white shadow-lg flex items-center justify-center ${open ? 'hidden' : ''}`}
        aria-label="افتح المساعدة الذكية"
      >
        <FaComments />
      </button>
      {open && panel}
    </>
  );
};

export default ConsoleChat;
