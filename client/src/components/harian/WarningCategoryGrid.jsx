import React from 'react';
import { nttMap, warningCats, allKabupaten } from '../../utils/wilayahHelpers';
import MiniSwitcher from './MiniSwitcher';
import BatchSwitcherModal from './BatchSwitcherModal';

const BMKG_WARNING_STYLES = {
  waspada: {
    header: 'from-[#FAC016] to-[#e0a800] text-[#182168]',
    cardBorder: 'border-[#FAC016]',
    activeBtn: 'bg-[#FAC016]/20 text-[#7F4924] border-[#FAC016]',
    checkedItem: 'bg-[#FAC016]/15 border-[#FAC016]/60 font-bold text-[#182168]',
    accent: 'accent-[#FAC016]',
  },
  siaga: {
    header: 'from-[#F36821] to-[#d95314] text-white',
    cardBorder: 'border-[#F36821]',
    activeBtn: 'bg-[#F36821]/15 text-[#F36821] border-[#F36821]',
    checkedItem: 'bg-[#F36821]/10 border-[#F36821]/50 font-bold text-[#7F4924]',
    accent: 'accent-[#F36821]',
  },
  awas: {
    header: 'from-[#DD101A] to-[#b30c14] text-white',
    cardBorder: 'border-[#DD101A]',
    activeBtn: 'bg-[#DD101A]/15 text-[#DD101A] border-[#DD101A]',
    checkedItem: 'bg-[#DD101A]/10 border-[#DD101A]/50 font-bold text-[#DD101A]',
    accent: 'accent-[#DD101A]',
  },
  angin: {
    header: 'from-[#182168] to-[#1A499A] text-white',
    cardBorder: 'border-[#1A499A]',
    activeBtn: 'bg-[#4D99D3]/20 text-[#182168] border-[#1A499A]',
    checkedItem: 'bg-[#4D99D3]/15 border-[#4D99D3] font-bold text-[#182168]',
    accent: 'accent-[#1A499A]',
  },
};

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
    closeBatchSwitcher,
  } = exclusivity;

  const islandGroupButtons = Object.keys(nttMap);

  return (
    <>
      <div
        className={`grid gap-6 transition-all duration-500 ${
          viewMode === 'grid'
            ? 'grid-cols-1 md:grid-cols-2'
            : viewMode === 'row'
              ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-1'
        }`}
      >
        {warningCats.map((cat) => {
          const key = `h${day}_${cat.id}`;
          const checked = checkboxState[key] || [];
          const count = checked.length;
          const style = BMKG_WARNING_STYLES[cat.id] || BMKG_WARNING_STYLES.angin;

          return (
            <div
              key={cat.id}
              className={`bg-white rounded-2xl border-2 shadow-sm overflow-hidden transition-all ${
                count > 0 ? style.cardBorder : 'border-[#E6E7E8]'
              }`}
            >
              {/* Category Header */}
              <div
                className={`${viewMode === 'row' ? 'px-4 py-2.5' : 'px-6 py-3.5'} flex items-center justify-between bg-linear-to-r ${style.header}`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`${viewMode === 'row' ? 'w-6 h-6' : 'w-8 h-8'} rounded-full bg-white/25 flex items-center justify-center backdrop-blur-sm`}
                  >
                    <i className={`fas ${getCategoryIcon(cat.id)} text-sm`} />
                  </div>
                  <div>
                    <span className={`${viewMode === 'row' ? 'text-xs' : 'text-[14px]'} font-display font-bold uppercase tracking-wide`}>
                      {cat.label}
                    </span>
                    {cat.sublabel && (
                      <span className={`${viewMode === 'row' ? 'hidden' : 'text-xs opacity-85 block font-semibold'}`}>
                        ({cat.sublabel})
                      </span>
                    )}
                  </div>
                </div>
                {count > 0 && (
                  <span
                    className={`${viewMode === 'row' ? 'px-1.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'} bg-white text-[#182168] rounded-full font-display font-bold shadow-sm`}
                  >
                    {count} {viewMode === 'row' ? '' : 'TERPILIH'}
                  </span>
                )}
              </div>

              {/* Island Group Quick Toggles */}
              <div className={`${viewMode === 'row' ? 'px-3 py-2' : 'px-4 py-3'} bg-slate-50/60 border-b border-[#E6E7E8] flex flex-wrap gap-1.5`}>
                {islandGroupButtons.map((groupName) => {
                  const groupKabs = nttMap[groupName];
                  const allInChecked = groupKabs.every((k) => checked.includes(k));

                  return (
                    <button
                      key={groupName}
                      type="button"
                      onClick={() => toggleIslandGroup(day, cat.id, groupKabs, groupName)}
                      disabled={disabled}
                      className={`${viewMode === 'row' ? 'px-1.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'} font-display font-bold rounded-xl transition-all border shadow-xs ${
                        allInChecked
                          ? style.activeBtn
                          : 'bg-white text-slate-500 border-[#E6E7E8] hover:border-slate-400 hover:text-[#182168]'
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
                  className={`${viewMode === 'row' ? 'px-1.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'} font-display font-bold rounded-xl transition-all border shadow-xs ${
                    checked.length === 22
                      ? style.activeBtn
                      : 'bg-white text-slate-500 border-[#E6E7E8] hover:border-slate-400 hover:text-[#182168]'
                  } disabled:opacity-40`}
                >
                  {viewMode === 'row' ? 'NTT' : 'SELURUH NTT'}
                </button>
              </div>

              {/* Checkbox Grid - Dynamic Columns Grouped */}
              <div
                className={`${viewMode === 'row' ? 'p-3' : 'p-6'} grid gap-x-4 gap-y-6 transition-all ${
                  viewMode === 'row'
                    ? 'grid-cols-1 h-[400px] overflow-y-auto custom-scrollbar'
                    : viewMode === 'grid'
                      ? 'grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                }`}
              >
                {Object.entries(nttMap).map(([groupName, kabList]) => (
                  <div key={groupName} className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 mb-2 border-b border-[#E6E7E8] pb-2">
                      <span className="w-2 h-2 rounded-full bg-[#4D99D3]/50" />
                      <span className="text-xs font-display font-bold uppercase text-slate-500 tracking-wide">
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
                                  ? style.checkedItem
                                  : 'bg-transparent border-transparent hover:bg-[#F5F7FA] text-slate-600'
                            } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleCheckboxClick(e, day, cat.id, kab)}
                              className={`w-4 h-4 rounded-md ${style.accent} transition-transform active:scale-90`}
                              disabled={disabled}
                            />
                            <span className="text-[15px] select-none truncate leading-none">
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

function getCategoryIcon(catId) {
  const icons = {
    waspada: 'fa-cloud-rain',
    siaga: 'fa-cloud-showers-heavy',
    awas: 'fa-bolt',
    angin: 'fa-wind',
  };
  return icons[catId] || 'fa-exclamation-triangle';
}
