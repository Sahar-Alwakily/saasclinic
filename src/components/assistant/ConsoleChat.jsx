import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaComments, FaTimes, FaPaperPlane } from 'react-icons/fa';
import { useClinic } from '../../context/ClinicContext';
import { useClinicSnapshot } from '../../hooks/useClinicSnapshot';
import { spokenLocal } from '../../utils/consoleBrief';
import { planConsoleCommand } from '../../utils/consoleCommands';
import { runConsoleAction } from '../../utils/consoleActions';
import { askGemini } from '../../utils/geminiChat';

const ConsoleChat = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { clinicPath, clinicId, isAdmin } = useClinic();
  const brief = useClinicSnapshot(pathname);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      system: true,
      text: 'أهلين. احكي عادي — مواعيد، أوقات فاضية، أو شو ما شغّلك هسا.',
    },
  ]);
  const scroller = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open, busy]);

  const send = async () => {
    const q = draft.trim();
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
      // التنقّل للصفحة المطلوبة بدون إغلاق اللوحة، حتى يضل الرد ظاهرًا
      if (reply.navigate) navigate(reply.navigate);
    } catch {
      const local = spokenLocal(brief, q, prior);
      setMessages((m) => [...m, {
        role: 'assistant',
        text: local.answer,
        links: local.links || [],
      }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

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

      {open && (
        <div className="fixed z-[60] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] w-[min(24rem,calc(100vw-1.5rem))] h-[min(36rem,calc(100dvh-5rem))] rounded-3xl bg-white dark:bg-[#111827] border border-[#DCEBE2] dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
          <header className="px-4 py-3 bg-[#059669] text-white flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-product text-lg leading-none">مساعدة ذكية</p>
              <p className="text-[11px] text-white/50 mt-1">اسألها عن محلك بكلام عادي</p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" className="p-2 rounded-lg hover:bg-white/10" aria-label="إغلاق" onClick={() => setOpen(false)}>
                <FaTimes />
              </button>
            </div>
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
                        onClick={() => setOpen(false)}
                      >
                        {l.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="text-xs text-stone-400">عم بتقرأ وبترد...</p>}
          </div>

          <form
            className="p-3 flex gap-2"
            onSubmit={(e) => { e.preventDefault(); send(); }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 p-3 rounded-xl bg-[#F2FAF6] dark:bg-[#1A2C38] outline-none focus:ring-2 focus:ring-[#059669]/30 text-sm"
              placeholder="اكتب اللي بدك ياه..."
              disabled={busy}
            />
            <button type="submit" disabled={busy || !draft.trim()} className="w-12 rounded-xl bg-[#059669] text-white flex items-center justify-center disabled:opacity-40" aria-label="إرسال">
              <FaPaperPlane />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

export default ConsoleChat;
