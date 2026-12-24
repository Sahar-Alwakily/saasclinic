import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cleanLocation } from '../utils/location';

// خريطة مجانية (OpenStreetMap) بدون مفتاح: كبسة أو سحب الدبوس بيحدد موقع المحل.
const DEFAULT_CENTER = [31.25, 34.79]; // الجنوب افتراضياً، والزبون بيحرّك الخريطة لمكانه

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
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState('');

  const place = async (lat, lng, { pan = false } = {}) => {
    const address = await reverseAddress(lat, lng);
    onChange({ lat, lng, address: address || valueRef.current?.address || '' });
    if (pan) mapRef.current?.setView([lat, lng], 16);
  };

  useEffect(() => {
    if (!elRef.current || mapRef.current) return undefined;
    const start = cleanLocation(valueRef.current);
    const map = L.map(elRef.current, { scrollWheelZoom: false })
      .setView(start ? [start.lat, start.lng] : DEFAULT_CENTER, start ? 15 : 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);
    mapRef.current = map;
    map.on('click', (e) => place(e.latlng.lat, e.latlng.lng));
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => { clearTimeout(t); map.remove(); mapRef.current = null; markerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        place(p.lat, p.lng);
      });
    } else {
      markerRef.current.setLatLng([clean.lat, clean.lng]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng]);

  const useMyLocation = () => {
    if (!navigator.geolocation) return setNote('تلفونك ما بيدعم تحديد الموقع، كبّس على الخريطة');
    setLocating(true);
    setNote('');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); place(pos.coords.latitude, pos.coords.longitude, { pan: true }); },
      () => { setLocating(false); setNote('ما قدرنا نجيب موقعك، كبّس على الخريطة بنفسك'); },
      { timeout: 10000 },
    );
  };

  const clean = cleanLocation(value);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[12px] font-bold text-[#334155]">كبّس على الخريطة وين محلك، أو اسحب الدبوس</p>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="ms-auto rounded-full border border-[#DCEBE2] bg-[#F2FAF6] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] disabled:opacity-60"
        >
          {locating ? 'عم نجيب موقعك…' : '📍 موقعي الحالي'}
        </button>
      </div>
      <div ref={elRef} dir="ltr" className="h-56 w-full overflow-hidden rounded-2xl border border-[#DCEBE2] [&_.leaflet-container]:h-full" />
      {note && <p className="text-[11.5px] font-bold text-[#B45309]">{note}</p>}
      {clean ? (
        <p className="text-[12px] font-bold text-[#047857]">
          ✅ تحدد الموقع{clean.address ? `: ${clean.address}` : ''}
        </p>
      ) : (
        <p className="text-[11.5px] text-[#6B7280]">لسا ما تحدد، وهاد اختياري — بتقدر تضيفه بعدين من الفروع.</p>
      )}
      <input
        type="text"
        value={value?.address || ''}
        onChange={(e) => onChange({ ...(clean || {}), address: e.target.value })}
        placeholder="العنوان المكتوب (الشارع، الحي، البلد)"
        className="w-full rounded-xl border border-[#DCEBE2] bg-[#F6FBF7]/60 px-3 py-2.5 text-sm outline-none focus:border-[#059669] focus:bg-white"
      />
    </div>
  );
}
