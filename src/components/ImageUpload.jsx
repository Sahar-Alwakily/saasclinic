import React, { useRef, useState } from 'react';
import { FaImage, FaTimes, FaUpload } from 'react-icons/fa';
import { uploadImageToCloudinary } from '../utils/cloudinary';

export default function ImageUpload({ label, value, onChange, round = false, compact = false }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const url = await uploadImageToCloudinary(file);
      if (url) onChange(url);
    } catch (err) {
      setError(err?.message || 'ما انرفعت الصورة. جرّب صورة أصغر أو صيغة jpg/png.');
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <div className="shrink-0">
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={pick} />
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} title={label || 'ارفع صورة'}
          className="relative block h-14 w-14 overflow-hidden rounded-2xl border border-dashed border-[#A7F3D0] bg-[#F0FDF9] text-[#059669] transition hover:border-[#059669] disabled:opacity-60">
          {value ? <img src={value} alt="" className="h-full w-full object-cover" />
            : <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[9px] font-bold"><FaImage size={16} />{busy ? '...' : 'صورة'}</span>}
        </button>
        {value && <button type="button" onClick={() => onChange('')} className="mt-0.5 flex items-center gap-0.5 text-[10px] font-bold text-[#B91C1C]"><FaTimes size={9} /> إزالة</button>}
        {error && <p className="mt-0.5 max-w-[7rem] text-[10px] font-bold text-[#B91C1C]">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {label && <span className="text-xs font-bold">{label}</span>}
      <div className="flex items-center gap-3">
        <div
          className={`shrink-0 overflow-hidden bg-[#F7F8F6] border border-[#E5E9EC] ${round ? 'w-16 h-16 rounded-full' : 'w-24 h-16 rounded-2xl'}`}
        >
          {value
            ? <img src={value} alt="" className="w-full h-full object-cover" />
            : <div className="w-full h-full flex items-center justify-center text-[#c0c5cc]"><FaImage /></div>}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={pick} />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="w-full px-3 py-2 rounded-full bg-[#059669] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition hover:bg-[#047857] disabled:opacity-60"
          >
            <FaUpload /> {busy ? 'عم تنرفع...' : value ? 'غيّر الصورة' : 'ارفع صورة'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-[11px] font-bold text-[#9A3F32] inline-flex items-center gap-1"
            >
              <FaTimes /> إزالة
            </button>
          )}
        </div>
      </div>
      {error && <p className="text-[11.5px] font-bold text-[#B91C1C]">{error}</p>}
    </div>
  );
}
