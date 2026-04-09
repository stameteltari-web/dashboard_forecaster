import React from 'react';
import { islandGroups } from '../../utils/wilayahHelpers';

export default function IslandTabs({ activeTab, onTabChange }) {
  return (
    <div className="flex border-b border-slate-200 overflow-x-auto custom-scrollbar bg-white rounded-t-xl">
      {islandGroups.map((group) => {
        const isActive = activeTab === group.id;
        return (
          <button
            key={group.id}
            type="button"
            onClick={() => onTabChange(group.id)}
            className={`
              whitespace-nowrap px-6 py-4 text-[11px] font-black uppercase tracking-widest transition-all
              ${isActive 
                ? 'text-blue-600 border-b-4 border-blue-600 bg-blue-50/30' 
                : 'text-slate-400 border-b-4 border-transparent hover:text-slate-600 hover:bg-slate-50'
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
