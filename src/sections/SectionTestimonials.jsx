import React from 'react';
import { useTheme } from '../engine/ThemeContext';
import { copyOr, siteCopy } from './siteCopy';
import { useSectionSkin } from './sectionSkin';

export default function SectionTestimonials({ settings = {} }) {
  const skin = useSectionSkin();
  const { clinic } = useTheme();
  // آراء حقيقية بس، مكتوبة من صاحب المحل — بدون آراء جاهزة،
  // والقسم بيختفي كلياً لحد ما ينكتب رأي فعلي.
  const items = (Array.isArray(settings.items) ? settings.items : [])
    .filter((n) => String(n?.quote || '').trim());
  if (!items.length) return null;

  return (
    <section id="testimonials" className={skin.wrap}>
      <div className={skin.inner}>
        <h2 className={skin.title}>{copyOr(settings.title, siteCopy(clinic).testimonialsTitle)}</h2>
        <div className="grid md:grid-cols-3 gap-5">
          {items.map((n, i) => (
            <blockquote key={`${n.name || i}`} className={`p-7 border ${skin.radius}`} style={{ backgroundColor: skin.cardBg, borderColor: skin.border }}>
              <p className="leading-relaxed mb-4">“{n.quote}”</p>
              <footer className="text-xs tracking-wide opacity-50">{n.name}</footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  );
}
