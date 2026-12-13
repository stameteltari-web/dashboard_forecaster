import React from 'react';
import { getThreeDayDates, countDaySelections, formatDateID } from '../../utils/wilayahHelpers';

export default function DayTabs({ activeDay, onDayChange, date, checkboxState, vertical = false }) {
  const dates = date ? getThreeDayDates(date) : [null, null, null];

  return (
    <div
      className={
        vertical
          ? 'flex flex-col gap-1.5 bg-white/95 backdrop-blur-md p-2 rounded-2xl border border-[#E6E7E8] shadow-xl'
          : 'flex rounded-xl bg-slate-100 border border-slate-200/80 p-1 gap-1.5 shadow-xs'
      }
    >
      {[1, 2, 3].map((day) => {
        const isActive = activeDay === day;
        const { rainCount, windCount } = countDaySelections(checkboxState, day);
        const dateLabel = dates[day - 1] ? formatDateID(dates[day - 1]) : '';
        const hasData = rainCount > 0 || windCount > 0;

        return (
          <button
            key={day}
            type="button"
            onClick={() => onDayChange(day)}
            className={`
              transition-all duration-200 relative rounded-lg
              ${vertical ? 'px-3 py-2 text-left min-w-[128px]' : 'flex-1 py-1.5 px-3 flex items-center justify-center gap-2.5'}
              ${isActive
                ? 'bg-[#182168] shadow-sm text-white'
                : 'text-slate-600 hover:text-[#182168] hover:bg-white/80'
              }
            `}
          >
            <div className={vertical ? 'flex items-center justify-between gap-2' : 'flex items-center gap-2'}>
              <span className="text-xs font-display font-bold uppercase tracking-wide">
                Hari {day}
              </span>
              {dateLabel && (
                <span className={`text-xs font-semibold ${isActive ? 'text-[#7CC4FA]' : 'text-slate-500'}`}>
                  {dateLabel}
                </span>
              )}
            </div>

            {hasData && (
              <div className={`flex items-center gap-1 ${vertical ? 'mt-1' : ''}`}>
                {rainCount > 0 && (
                  <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${isActive ? 'bg-[#FAC016] text-[#182168]' : 'bg-[#4D99D3]/15 text-[#1A499A]'}`}>
                    <i className="fas fa-cloud-rain text-[11px]" />
                    {rainCount}
                  </span>
                )}
                {windCount > 0 && (
                  <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${isActive ? 'bg-[#4D99D3] text-white' : 'bg-[#182168]/10 text-[#182168]'}`}>
                    <i className="fas fa-wind text-[11px]" />
                    {windCount}
                  </span>
                )}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
