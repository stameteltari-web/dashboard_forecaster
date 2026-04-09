import React from 'react';
import { getThreeDayDates, countDaySelections, formatDateID } from '../../utils/wilayahHelpers';

export default function DayTabs({ activeDay, onDayChange, date, checkboxState }) {
  const dates = date ? getThreeDayDates(date) : [null, null, null];

  return (
    <div className="flex rounded-2xl bg-slate-100 p-1.5 gap-1">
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
              flex-1 py-3 px-4 rounded-xl text-center transition-all duration-200 relative
              ${isActive
                ? 'bg-white shadow-md text-slate-800'
                : 'text-slate-400 hover:text-slate-600 hover:bg-white/50'
              }
            `}
          >
            <div className="text-[11px] font-black uppercase tracking-wider">
              Hari {day}
            </div>
            {dateLabel && (
              <div className={`text-[9px] mt-0.5 ${isActive ? 'text-slate-500' : 'text-slate-400'}`}>
                {dateLabel}
              </div>
            )}
            {hasData && (
              <div className="flex items-center justify-center gap-1.5 mt-1.5">
                {rainCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-blue-100 text-blue-600 rounded-full text-[8px] font-bold">
                    <i className="fas fa-cloud-rain text-[7px]" />
                    {rainCount}
                  </span>
                )}
                {windCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded-full text-[8px] font-bold">
                    <i className="fas fa-wind text-[7px]" />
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
