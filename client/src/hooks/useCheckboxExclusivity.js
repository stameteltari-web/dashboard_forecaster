import { useState, useCallback, useRef, useEffect } from 'react';
import { rainCats } from '../utils/wilayahHelpers';

/**
 * Custom hook that manages checkbox mutual exclusivity for rain categories.
 * A kabupaten checked in Waspada becomes dimmed in Siaga/Awas (and vice versa).
 * Angin is independent - no exclusivity with rain categories.
 */
export function useCheckboxExclusivity(checkboxState, setCheckboxState) {
  const [switcher, setSwitcher] = useState({
    isOpen: false,
    position: { x: 0, y: 0 },
    message: '',
    kabupaten: '',
    fromCat: '',
    toCat: '',
    day: 1,
    progress: 100
  });

  const [batchSwitcher, setBatchSwitcher] = useState({
    isOpen: false,
    kabupatenList: [],
    groupName: '',
    day: 1,
    cat: '',
    otherCatsCount: 0
  });

  const switcherTimer = useRef(null);
  const progressInterval = useRef(null);

  // Clean up timers on unmount
  useEffect(() => {
    const activeSwitcherTimer = switcherTimer.current;
    const activeProgressInterval = progressInterval.current;
    return () => {
      if (activeSwitcherTimer) clearTimeout(activeSwitcherTimer);
      if (activeProgressInterval) clearInterval(activeProgressInterval);
    };
  }, []);

  /**
   * Check if a kabupaten is checked in another rain category for a given day.
   * Returns the category id if found, null otherwise.
   */
  const getActiveIn = useCallback((day, currentCat, kab) => {
    if (!rainCats.includes(currentCat)) return null;

    for (const cat of rainCats) {
      if (cat === currentCat) continue;
      const key = `h${day}_${cat}`;
      if (checkboxState[key]?.includes(kab)) {
        return cat;
      }
    }
    return null;
  }, [checkboxState]);

  /**
   * Check if a kabupaten is dimmed (exists in another rain category).
   */
  const isDimmed = useCallback((day, cat, kab) => {
    return getActiveIn(day, cat, kab) !== null;
  }, [getActiveIn]);

  /**
   * Toggle a checkbox on/off.
   */
  const toggleCheckbox = useCallback((day, cat, kab) => {
    const key = `h${day}_${cat}`;
    setCheckboxState(prev => {
      const current = prev[key] || [];
      const isChecked = current.includes(kab);
      return {
        ...prev,
        [key]: isChecked ? current.filter(k => k !== kab) : [...current, kab]
      };
    });
  }, [setCheckboxState]);

  /**
   * Close the switcher tooltip.
   */
  const closeSwitcher = useCallback(() => {
    if (switcherTimer.current) clearTimeout(switcherTimer.current);
    if (progressInterval.current) clearInterval(progressInterval.current);
    setSwitcher(prev => ({ ...prev, isOpen: false, progress: 100 }));
  }, []);

  /**
   * Execute the switch: remove from old category, add to new category.
   */
  const executeSwitcher = useCallback(() => {
    const { day, fromCat, toCat, kabupaten } = switcher;
    const oldKey = `h${day}_${fromCat}`;
    const newKey = `h${day}_${toCat}`;

    setCheckboxState(prev => ({
      ...prev,
      [oldKey]: (prev[oldKey] || []).filter(k => k !== kabupaten),
      [newKey]: [...(prev[newKey] || []), kabupaten]
    }));

    closeSwitcher();
  }, [switcher, setCheckboxState, closeSwitcher]);

  /**
   * Handle checkbox click with exclusivity logic.
   * Returns true if the click was handled (switcher shown), false if normal toggle.
   */
  const handleCheckboxClick = useCallback((e, day, cat, kab) => {
    // Angin is independent, no exclusivity
    if (cat === 'angin') {
      toggleCheckbox(day, cat, kab);
      return false;
    }

    const activeIn = getActiveIn(day, cat, kab);

    if (activeIn) {
      // Kabupaten exists in another rain category - show switcher
      // Event change checkbox tidak membawa koordinat; ambil dari klik aslinya.
      // Bila lewat keyboard (koordinat 0), pakai posisi elemen checkbox.
      const native = e?.nativeEvent || e;
      let anchorX = native?.clientX;
      let anchorY = native?.clientY;
      if (!anchorX && !anchorY && e?.target?.getBoundingClientRect) {
        const r = e.target.getBoundingClientRect();
        anchorX = r.left + r.width / 2;
        anchorY = r.top;
      }

      setSwitcher({
        isOpen: true,
        // Titik jangkar = posisi kursor; MiniSwitcher menempatkan kotak di atas/bawahnya.
        position: { x: anchorX || 200, y: anchorY || 200 },
        message: `${kab} ada di ${activeIn.toUpperCase()}. Pindah ke ${cat.toUpperCase()}?`,
        kabupaten: kab,
        fromCat: activeIn,
        toCat: cat,
        day,
        progress: 100
      });

      // Start countdown
      if (switcherTimer.current) clearTimeout(switcherTimer.current);

      // Trigger CSS transition from 100 to 0
      setTimeout(() => {
        setSwitcher(prev => ({ ...prev, progress: 0 }));
      }, 50);

      switcherTimer.current = setTimeout(() => {
        closeSwitcher();
      }, 10000);

      return true;
    }

    // Normal toggle
    toggleCheckbox(day, cat, kab);

    // If switcher is already open, clicking another checkbox resets the timer
    setSwitcher(prev => {
      if (!prev.isOpen) return prev;
      if (switcherTimer.current) clearTimeout(switcherTimer.current);
      
      switcherTimer.current = setTimeout(() => {
        closeSwitcher();
      }, 10000);
      
      return { ...prev, progress: 100 };
    });

    setTimeout(() => {
      setSwitcher(prev => prev.isOpen ? { ...prev, progress: 0 } : prev);
    }, 50);

    return false;
  }, [getActiveIn, closeSwitcher, toggleCheckbox]);



  const closeBatchSwitcher = useCallback(() => {
    setBatchSwitcher(prev => ({ ...prev, isOpen: false }));
  }, []);

  const executeBatchEmptyOnly = useCallback((dayParam, catParam, listParam) => {
    const day = dayParam || batchSwitcher.day;
    const cat = catParam || batchSwitcher.cat;
    const kabList = listParam || batchSwitcher.kabupatenList;
    const key = `h${day}_${cat}`;

    setCheckboxState(prev => {
      const current = prev[key] || [];
      const toAdd = kabList.filter(k => {
        if (cat === 'angin') return true;
        return !rainCats.some(rc => rc !== cat && (prev[`h${day}_${rc}`] || []).includes(k));
      });

      return {
        ...prev,
        [key]: [...new Set([...current, ...toAdd])]
      };
    });

    closeBatchSwitcher();
  }, [batchSwitcher, setCheckboxState, closeBatchSwitcher]);

  const executeBatchMoveAll = useCallback(() => {
    const { day, cat, kabupatenList } = batchSwitcher;
    const currentKey = `h${day}_${cat}`;

    setCheckboxState(prev => {
      const newState = { ...prev };
      
      // Remove all members of kabupatenList from OTHER rain categories
      rainCats.forEach(rc => {
        if (rc === cat) return;
        const otherKey = `h${day}_${rc}`;
        if (newState[otherKey]) {
          newState[otherKey] = newState[otherKey].filter(k => !kabupatenList.includes(k));
        }
      });

      // Add all members to current category
      const current = prev[currentKey] || [];
      newState[currentKey] = [...new Set([...current, ...kabupatenList])];
      
      return newState;
    });

    closeBatchSwitcher();
  }, [batchSwitcher, setCheckboxState, closeBatchSwitcher]);

  /**
   * Toggle all kabupaten in an island group for a specific day/category.
   */
  const toggleIslandGroup = useCallback((day, cat, kabupatenList, groupName = 'Wilayah') => {
    const key = `h${day}_${cat}`;
    const currentChecked = checkboxState[key] || [];
    const allCurrentlyChecked = kabupatenList.every(k => currentChecked.includes(k));

    if (allCurrentlyChecked) {
      setCheckboxState(prev => ({
        ...prev,
        [key]: (prev[key] || []).filter(k => !kabupatenList.includes(k))
      }));
      return;
    }

    if (rainCats.includes(cat)) {
      const conflictingKabs = kabupatenList.filter(k => {
        return rainCats.some(rc => rc !== cat && (checkboxState[`h${day}_${rc}`] || []).includes(k));
      });

      if (conflictingKabs.length > 0) {
        setBatchSwitcher({
          isOpen: true,
          kabupatenList,
          groupName,
          day,
          cat,
          otherCatsCount: conflictingKabs.length
        });
        return;
      }
    }

    executeBatchEmptyOnly(day, cat, kabupatenList);
  }, [checkboxState, setCheckboxState, executeBatchEmptyOnly]);

  return {
    isDimmed,
    handleCheckboxClick,
    toggleCheckbox,
    toggleIslandGroup,
    switcher,
    executeSwitcher,
    closeSwitcher,
    batchSwitcher,
    executeBatchMoveAll,
    executeBatchEmptyOnly,
    closeBatchSwitcher
  };
}
