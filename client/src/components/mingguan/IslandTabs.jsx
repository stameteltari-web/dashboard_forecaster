import React from 'react';
import { islandGroups } from '../../utils/wilayahHelpers';

export default function IslandTabs({ activeTab, onTabChange, compact = false, groups = islandGroups }) {
  return (
    <div className="flex border-b border-[#E6E7E8] overflow-x-auto custom-scrollbar bg-white rounded-t-xl">
      {groups.map((group) => {
        const isActive = activeTab === group.id;
        return (
          <button
            key={group.id}
            type="button"
            onClick={() => onTabChange(group.id)}
            className={`
              whitespace-nowrap font-display font-bold uppercase transition-all
              ${compact ? 'flex-1 px-2 py-2 text-xs tracking-wide text-center' : 'px-4 py-2.5 text-[11px] tracking-wide'}
              ${isActive 
                ? 'text-[#182168] border-b-3 border-[#1A499A] bg-[#4D99D3]/10' 
                : 'text-slate-500 border-b-3 border-transparent hover:text-[#182168] hover:bg-[#F5F7FA]'
              }
            `}
            title={group.label}
          >
            {group.short}
          </button>
        );
      })}
    </div>
  );
}
