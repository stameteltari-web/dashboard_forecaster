import React from 'react';
import { nttMap, warningCats, allKabupaten } from '../../utils/wilayahHelpers';
import MiniSwitcher from './MiniSwitcher';
import BatchSwitcherModal from './BatchSwitcherModal';

export default function WarningCategoryGrid({ day, checkboxState, exclusivity, disabled, viewMode = 'full' }) {
  const { 
    isDimmed, 
    handleCheckboxClick, 
    toggleIslandGroup, 
    switcher, 
    executeSwitcher, 
    closeSwitcher,
    batchSwitcher,
    executeBatchMoveAll,
    executeBatchEmptyOnly,
    closeBatchSwitcher
  } = exclusivity;

  const islandGroupButtons = Object.keys(nttMap);

  return (
    <>
      <div className={`grid gap-6 transition-all duration-500 ${
        viewMode === 'grid' ? 'grid-cols-1 md:grid-cols-2' : 
        viewMode === 'row' ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4' : 
        'grid-cols-1'
      }`}>
        {warningCats.map((cat) => {
          const key = `h${day}_${cat.id}`;
          const checked = checkboxState[key] || [];
          const count = checked.length;

          return (
            <div
              key={cat.id}
              className={`bg-white rounded-3xl border-2 shadow-sm overflow-hidden transition-all ${
                count > 0 ? `border-${cat.border}` : 'border-slate-100'
              }`}
            >
              {/* Category Header */}
              <div className={`${viewMode === 'row' ? 'px-4 py-2.5' : 'px-6 py-3.5'} flex items-center justify-between bg-linear-to-r ${getCategoryGradient(cat.id)}`}>
                <div className="flex items-center gap-3">
                  <div className={`${viewMode === 'row' ? 'w-6 h-6' : 'w-8 h-8'} rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm`}>
                    <i className={`fas ${getCategoryIcon(cat.id)} text-sm`} />
                  </div>
                  <div>
                    <span className={`${viewMode === 'row' ? 'text-[10px]' : 'text-[12px]'} font-black uppercase tracking-widest`}>{cat.label}</span>
                    {cat.sublabel && (
                      <span className={`${viewMode === 'row' ? 'hidden' : 'text-[10px] opacity-80 block font-medium'}`}>({cat.sublabel})</span>
                    )}
                  </div>
                </div>
                {count > 0 && (
                  <span className={`${viewMode === 'row' ? 'px-1.5 py-0.5 text-[8px]' : 'px-3 py-1 text-[10px]'} bg-white text-slate-900 rounded-full font-black shadow-sm`}>
                    {count} {viewMode === 'row' ? '' : 'TERPILIH'}
                  </span>
                )}
              </div>

              {/* Island Group Quick Toggles */}
              <div className={`${viewMode === 'row' ? 'px-3 py-2' : 'px-4 py-3'} bg-slate-50/50 border-b border-slate-100 flex flex-wrap gap-1.5`}>
                {islandGroupButtons.map((groupName) => {
                  const groupKabs = nttMap[groupName];
                  const allInChecked = groupKabs.every(k => checked.includes(k));
                  
                  return (
                    <button
                      key={groupName}
                      type="button"
                      onClick={() => toggleIslandGroup(day, cat.id, groupKabs, groupName)}
                      disabled={disabled}
                      className={`${viewMode === 'row' ? 'px-1.5 py-1 text-[7px]' : 'px-3 py-1.5 text-[9px]'} font-black rounded-xl transition-all border shadow-sm ${
                        allInChecked
                          ? `bg-${cat.bg} text-${cat.text} border-${cat.border}`
                          : 'bg-white text-slate-400 border-slate-200 hover:border-slate-400 hover:text-slate-600'
                      } disabled:opacity-40`}
                    >
                      {groupName}
                    </button>
                  );
                })}
                <div className="w-px h-4 bg-slate-200 mx-0.5"></div>
                <button
                  type="button"
                  onClick={() => toggleIslandGroup(day, cat.id, allKabupaten, 'Seluruh NTT')}
                  disabled={disabled}
                  className={`${viewMode === 'row' ? 'px-1.5 py-1 text-[7px]' : 'px-3 py-1.5 text-[9px]'} font-black rounded-xl transition-all border shadow-sm ${
                    checked.length === 22
                      ? `bg-${cat.bg} text-${cat.text} border-${cat.border}`
                      : 'bg-white text-slate-400 border-slate-200 hover:border-slate-400 hover:text-slate-600'
                  } disabled:opacity-40`}
                >
                   {viewMode === 'row' ? 'NTT' : 'SELURUH NTT'}
                </button>
              </div>

              {/* Checkbox Grid - Dynamic Columns Grouped */}
              <div className={`${viewMode === 'row' ? 'p-3' : 'p-6'} grid gap-x-4 gap-y-6 transition-all ${
                viewMode === 'row' ? 'grid-cols-1 h-[400px] overflow-y-auto custom-scrollbar' :
                viewMode === 'grid' ? 'grid-cols-2' : 
                'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}>
                {Object.entries(nttMap).map(([groupName, kabList]) => (
                  <div key={groupName} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 mb-2 border-b border-slate-100 pb-2">
                      <span className="w-2 h-2 rounded-full bg-slate-200" />
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        {groupName}
                      </span>
                    </div>
                    
                    <div className="space-y-1">
                      {kabList.map((kab) => {
                        const isChecked = checked.includes(kab);
                        const dimmed = isDimmed(day, cat.id, kab);

                        return (
                          <label
                            key={kab}
                            className={`flex items-center gap-3 py-1.5 px-2 rounded-xl cursor-pointer transition-all border ${
                              dimmed
                                ? 'opacity-30 grayscale'
                                : isChecked
                                  ? `bg-${cat.bg} border-${cat.border} font-bold text-slate-800`
                                  : 'bg-transparent border-transparent hover:bg-slate-50 text-slate-600'
                            } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onClick={(e) => handleCheckboxClick(e, day, cat.id, kab)}
                              className={`w-4 h-4 rounded-md accent-${cat.tw} transition-transform active:scale-90`}
                              disabled={disabled}
                            />
                            <span className="text-[11px] select-none truncate leading-none">
                              {kab}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <MiniSwitcher
        isOpen={switcher.isOpen}
        position={switcher.position}
        message={switcher.message}
        onSwitch={executeSwitcher}
        onCancel={closeSwitcher}
        progress={switcher.progress}
      />

      <BatchSwitcherModal
        isOpen={batchSwitcher.isOpen}
        onClose={closeBatchSwitcher}
        onEmptyOnly={() => executeBatchEmptyOnly()}
        onMoveAll={executeBatchMoveAll}
        groupName={batchSwitcher.groupName}
        targetCat={batchSwitcher.cat}
        otherCatsCount={batchSwitcher.otherCatsCount}
      />
    </>
  );
}

function getCategoryGradient(catId) {
  const gradients = {
    waspada: 'from-yellow-400 to-amber-500 text-white',
    siaga: 'from-orange-400 to-orange-600 text-white',
    awas: 'from-red-500 to-red-700 text-white',
    angin: 'from-indigo-500 to-indigo-700 text-white'
  };
  return gradients[catId] || 'from-slate-400 to-slate-600 text-white';
}

function getCategoryIcon(catId) {
  const icons = {
    waspada: 'fa-cloud-rain',
    siaga: 'fa-cloud-showers-heavy',
    awas: 'fa-bolt',
    angin: 'fa-wind'
  };
  return icons[catId] || 'fa-exclamation-triangle';
}
