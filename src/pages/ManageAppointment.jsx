import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';
import { mergeAptSettings, slotKey } from '../utils/appointmentOps';
import { APT_STATUSES } from '../utils/statuses';
import { slotsForBooking as daySlots } from '../utils/scheduleSlots';

const ManageAppointment = () => {
  const { clinicId, token } = useParams();
  const [clinic, setClinic] = useState(null);
  const [settings, setSettings] = useState(mergeAptSettings(null));
  const [apt, setApt] = useState(null);
  const [schedules, setSchedules] = useState({});
  const [bookedKeys, setBookedKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!clinicId || !token) return;
    setLoading(true);
    try {
      const resolve = httpsCallable(functions, 'resolveManageToken');
      const res = await resolve({ clinicId, token });
      setClinic(res.data?.clinic || null);
      setSettings(mergeAptSettings(res.data?.settings));
      setSchedules(res.data?.schedules || {});
      setBookedKeys(Array.isArray(res.data?.bookedKeys) ? res.data.bookedKeys : []);
      setApt(res.data?.apt || null);
    } catch {
      setApt(null);
    } finally {
      setLoading(false);
    }
  }, [clinicId, token]);

  useEffect(() => {
    load();
  }, [load]);

  const taken = useMemo(() => new Set(bookedKeys), [bookedKeys]);
  const altSlots = useMemo(() => {
    if (!apt || !newDate) return [];
    const info = daySlots(schedules, apt.branchId, apt.specialistId, newDate);
    return (info.slots || []).filter((t) => !taken.has(slotKey(apt.branchId, apt.specialistId, newDate, t)));
  }, [apt, newDate, schedules, taken]);

  const runAction = async (payload, successMessage) => {
    setBusy(true);
    try {
      const manage = httpsCallable(functions, 'manageAppointmentAction');
      await manage({ clinicId, token, ...payload });
      await load();
      setMsg(successMessage);
    } catch (err) {
      setMsg(err.message || 'تعذّر تنفيذ هذا التغيير');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => runAction({ action: 'confirm' }, 'تم تأكيد الموعد.');
  const cancel = () => runAction({ action: 'cancel', reason }, 'أُلغي الموعد. يمكنكِ اختيار وقت بديل بالأسفل.');
  const reschedule = () => {
    if (!newDate || !newTime) return;
    runAction({ action: 'reschedule', date: newDate, time: newTime }, 'تم تغيير الموعد.');
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
  if (!apt) return <div className="min-h-screen flex items-center justify-center text-gray-500">الرابط غير صالح أو انتهت صلاحيته.</div>;

  const statusLabel = APT_STATUSES.find((s) => s.id === apt.status)?.label || apt.status;
  const primary = clinic?.primaryColor || '#ec4899';
  const canModify = ['pending', 'confirmed'].includes(apt.status) && !busy;

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 shadow-sm space-y-4">
        <p className="text-xs text-gray-400">{clinic?.name}</p>
        <h1 className="text-2xl font-bold">إدارة الموعد</h1>
        <p className="font-bold">{apt.service}</p>
        <p className="text-sm text-gray-500">{apt.date} · {apt.time} · {apt.branchName}</p>
        <p className="text-sm">الحالة: {statusLabel}</p>
        {settings.cancellationPolicy && (
          <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-xl">{settings.cancellationPolicy}</p>
        )}
        {msg && <p className="text-sm text-emerald-700 bg-emerald-50 p-3 rounded-xl">{msg}</p>}

        {canModify && (
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={confirm} className="px-4 py-2 rounded-xl text-white font-bold disabled:opacity-40" style={{ backgroundColor: primary }}>تأكيد الموعد</button>
            <button disabled={busy} onClick={cancel} className="px-4 py-2 rounded-xl bg-rose-50 text-rose-600 font-bold disabled:opacity-40">إلغاء</button>
          </div>
        )}
        {canModify && (
          <div>
            <label className="text-sm">سبب الإلغاء (اختياري)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full mt-1 p-2.5 border rounded-xl" />
          </div>
        )}

        {['pending', 'confirmed', 'cancelled', 'noshow'].includes(apt.status) && (
          <div className="space-y-2 border-t pt-4">
            <h2 className="font-bold">إعادة الجدولة</h2>
            <input type="date" value={newDate} onChange={(e) => { setNewDate(e.target.value); setNewTime(''); }} className="w-full p-2.5 border rounded-xl" />
            <div className="grid grid-cols-3 gap-2">
              {altSlots.map((t) => (
                <button key={t} type="button" disabled={busy} onClick={() => setNewTime(t)} className={`p-2 border rounded-xl text-sm disabled:opacity-40 ${newTime === t ? 'font-bold' : ''}`} style={{ borderColor: newTime === t ? primary : undefined }}>{t}</button>
              ))}
            </div>
            <button disabled={!newDate || !newTime || busy} onClick={reschedule} className="w-full py-2 rounded-xl text-white font-bold disabled:opacity-40" style={{ backgroundColor: primary }}>حفظ الموعد الجديد</button>
          </div>
        )}

        {Array.isArray(apt.history) && apt.history.length > 0 && (
          <div className="text-xs text-gray-400 space-y-1">
            <p className="font-bold text-gray-500">سجل التغييرات</p>
            {apt.history.slice().reverse().map((h, i) => (
              <p key={i}>{new Date(h.at).toLocaleString('ar')} — {h.action} {h.reason ? `(${h.reason})` : ''}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ManageAppointment;
