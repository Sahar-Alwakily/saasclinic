import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cleanLocation } from '../utils/location';

// خريطة مجانية (OpenStreetMap) بدون مفتاح: الضغط أو سحب الدبوس يحدد موقع المحل.
// النقطة تُثبَّت فورًا عند الضغط، والعنوان التلقائي يصل لاحقًا دون أن
// يستبدل عنوانًا كُتب يدويًا.
const DEFAULT_CENTER = [31.25, 34.79]; // الجنوب افتراضيًا، ويمكن تحريك الخريطة لأي مكان

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:#059669;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35);transform:rotate(-45deg)"></div>',
  iconSize: [26, 26],
  iconAnchor: [13, 24],
});

async function reverseAddress(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ar`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return '';
    const data = await res.json();
    return String(data.display_name || '').slice(0, 300);
  } catch {
    return '';
  }
}

export default function LocationPicker({ value, onChange }) {
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const elRef = useRef(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  // آخر onChange دائمًا، حتى لا يعمل ضغط الخريطة على نسخة قديمة من النموذج
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // عنوان موجود عند الفتح يُعامل كيدوي فلا يُستبدل، إلا إذا مُسح
  const manualAddressRef = useRef(!!String(value?.address || '').trim());
  const autoAddressRef = useRef('');
  const requestSeqRef = useRef(0);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState('');

  const place = (lat, lng, { pan = false } = {}) => {
    const seq = ++requestSeqRef.current;
    // تثبيت فوري: الدبوس يظهر من أول ضغطة دون انتظار خدمة العناوين
    onChangeRef.current({ lat, lng, address: valueRef.current?.address || '' });
    if (pan) mapRef.current?.setView([lat, lng], 16);
    reverseAddress(lat, lng).then((address) => {
      if (!address || seq !== requestSeqRef.current) return; // ضغطة أحدث سبقت هذه
      if (manualAddressRef.current) return; // العنوان اليدوي لا يُستبدل تلقائيًا
      const current = cleanLocation(valueRef.current);
      if (!current || Math.abs(current.lat - lat) > 1e-6 || Math.abs(current.lng - lng) > 1e-6) return;
      autoAddressRef.current = address;
      onChangeRef.current({ lat, lng, address });
    });
  };
  const placeRef = useRef(place);
  placeRef.current = place;

  useEffect(() => {
    if (!elRef.current || mapRef.current) return undefined;
    const start = cleanLocation(valueRef.current);
    const map = L.map(elRef.current, { scrollWheelZoom: false, tapTolerance: 15 })
      .setView(start ? [start.lat, start.lng] : DEFAULT_CENTER, start ? 15 : 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);
    mapRef.current = map;
    map.on('click', (e) => placeRef.current(e.latlng.lat, e.latlng.lng));
    // الحجم النهائي قد يتغير بعد فتح النافذة؛ بدونه تنحرف أول ضغطة عن مكانها
    const raf = requestAnimationFrame(() => map.invalidateSize());
    const t = setTimeout(() => map.invalidateSize(), 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const clean = cleanLocation(value);
    if (!map) return;
    if (!clean) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = L.marker([clean.lat, clean.lng], { draggable: true, icon: pinIcon }).addTo(map);
      markerRef.current.on('dragend', () => {
        const p = markerRef.current.getLatLng();
        placeRef.current(p.lat, p.lng);
      });
    } else {
      const prev = markerRef.current.getLatLng();
      markerRef.current.setLatLng([clean.lat, clean.lng]);
      // قيمة جاءت من الخارج (تعديل فرع آخر) — حرّك العرض إليها
      if (Math.abs(prev.lat - clean.lat) > 1e-6 || Math.abs(prev.lng - clean.lng) > 1e-6) {
        map.panTo([clean.lat, clean.lng]);
      }
    }
  }, [value?.lat, value?.lng]);

  const useMyLocation = () => {
    if (!navigator.geolocation) return setNote('هذا الجهاز لا يدعم تحديد الموقع، اضغط على الخريطة لتحديد النقطة');
    setLocating(true);
    setNote('');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); placeRef.current(pos.coords.latitude, pos.coords.longitude, { pan: true }); },
      () => { setLocating(false); setNote('تعذّر الحصول على الموقع الحالي، اضغط على الخريطة لتحديد النقطة'); },
      { timeout: 10000 },
    );
    return undefined;
  };

  const editAddress = (text) => {
    // مسح العنوان يعيد السماح بالتعبئة التلقائية عند الضغط التالي
    manualAddressRef.current = !!text.trim() && text !== autoAddressRef.current;
    const clean = cleanLocation(valueRef.current);
    onChangeRef.current({ ...(clean || {}), address: text });
  };

  const clearPin = () => {
    requestSeqRef.current += 1; // إلغاء أي تعبئة عنوان قيد الانتظار
    onChangeRef.current({ address: valueRef.current?.address || '' });
  };

  const clean = cleanLocation(value);
  const hasAddressOnly = !clean && !!String(value?.address || '').trim();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 text-[12px] font-bold text-[#334155]">اضغط على الخريطة لتحديد موقع المحل، أو اسحب الدبوس</p>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="ms-auto shrink-0 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-[#F2FAF6] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] disabled:opacity-60"
        >
          {locating ? 'جارٍ تحديد الموقع…' : '📍 موقعي الحالي'}
        </button>
      </div>
      <div ref={elRef} dir="ltr" className="h-56 w-full overflow-hidden rounded-2xl border border-[#DCEBE2] [&_.leaflet-container]:h-full" />
      {note && <p className="text-[11.5px] font-bold text-[#B45309]">{note}</p>}
      {clean ? (
        <p className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-[#047857]">
          <span className="min-w-0 break-words">✅ تم تحديد الموقع{clean.address ? `: ${clean.address}` : ''}</span>
          <button
            type="button"
            onClick={clearPin}
            className="shrink-0 rounded-full border border-[#DCEBE2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5F6F7E] transition hover:border-[#DC2626] hover:text-[#DC2626]"
          >
            إزالة النقطة
          </button>
        </p>
      ) : (
        <p className="text-[11.5px] text-[#6B7280]">
          {hasAddressOnly
            ? 'العنوان مكتوب، لكن يلزم تحديد نقطة على الخريطة حتى يُحفظ الموقع.'
            : 'لم يُحدد الموقع بعد، وهو اختياري — يمكن إضافته لاحقًا من الفروع.'}
        </p>
      )}
      <input
        type="text"
        value={value?.address || ''}
        onChange={(e) => editAddress(e.target.value)}
        placeholder="العنوان المكتوب (الشارع، الحي، البلد)"
        aria-label="العنوان المكتوب"
        className="w-full min-w-0 rounded-xl border border-[#DCEBE2] bg-[#F6FBF7]/60 px-3 py-2.5 text-sm outline-none focus:border-[#059669] focus:bg-white"
      />
      <p className="text-[11px] text-[#6B7280]">يمكن تعديل العنوان يدويًا، ولن يتم استبداله تلقائيًا عند تحريك النقطة.</p>
    </div>
  );
}
