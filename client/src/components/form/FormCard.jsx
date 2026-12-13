import React from 'react';
import Icon from './Icon';
import { CARD_CLASS, CARD_TITLE_CLASS, TONES } from './styles';

/**
 * Card section form. Satu-satunya gaya card untuk form produk (skill bmkg-form-ui).
 * tone: default | info | success | warning | danger (warna aksen garis kiri & ikon).
 */
export default function FormCard({
  title,
  subtitle,
  icon,
  actions,
  tone = 'default',
  padding = 'p-5',
  className = '',
  bodyClassName = '',
  children,
}) {
  const t = TONES[tone] || TONES.default;
  const hasHeader = title || actions;
  return (
    <section className={`${CARD_CLASS} ${className}`}>
      {hasHeader && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-[#E6E7E8]">
          <div className="flex items-center gap-3 min-w-0">
            <span className={`w-1 self-stretch rounded-full ${t.bar}`} aria-hidden="true" />
            {icon && (
              <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${t.icon}`}>
                <Icon icon={icon} size={18} />
              </span>
            )}
            <div className="min-w-0">
              {title && <h3 className={CARD_TITLE_CLASS}>{title}</h3>}
              {subtitle && <p className="text-[13px] text-slate-600 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={`${padding} ${bodyClassName}`}>{children}</div>
    </section>
  );
}
