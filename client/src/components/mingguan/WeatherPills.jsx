import React from 'react';
import { weatherOptions, rainOptions } from '../../utils/wilayahHelpers';

export default function WeatherPills({ selectedA, selectedB, onChange, isRain = false, disabled = false }) {
  const options = isRain ? rainOptions : weatherOptions;
  
  const handlePillClick = (val) => {
    if (disabled) return;
    onChange(val);
  };

  const getPillColor = (val, isSelected) => {
    if (!isSelected) return 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100 hover:text-slate-600';
    
    // Light Blue for standard weather, vibrant Green for rain
    return isRain
      ? 'bg-emerald-500 text-white border-emerald-600 shadow-md transform scale-105'
      : 'bg-blue-500 text-white border-blue-600 shadow-md transform scale-105';
  };

  // Determine which pills are visually "selected" (to highlight a range if B is specified)
  const isPillSelected = (val) => {
    if (!selectedA || selectedA === '-') return false;
    if (selectedB === '-' || !selectedB) return val === selectedA;

    // Both A and B are selected -> highlight the range
    const weightA = options.find(o => o.value === selectedA)?.weight || 0;
    const weightB = options.find(o => o.value === selectedB)?.weight || 0;
    const currentWeight = options.find(o => o.value === val)?.weight || 0;

    return currentWeight >= weightA && currentWeight <= weightB;
  };

  return (
    <div className="flex flex-wrap gap-1.5 p-3 bg-slate-50 border border-slate-100 rounded-xl">
      {options.map(opt => {
        const selected = isPillSelected(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => handlePillClick(opt.value)}
            className={`px-3 py-1.5 rounded-full text-[10px] font-black tracking-tight border transition-all duration-200 ${getPillColor(opt.value, selected)} disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {opt.value}
          </button>
        );
      })}
    </div>
  );
}
