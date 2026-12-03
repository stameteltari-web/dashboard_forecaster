import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * useAutoSave — Debounced auto-save hook with on/off toggle.
 * 
 * @param {Object} config
 * @param {Function} config.onSave - Async function to silently save data
 * @param {boolean} config.isDirty - Whether form has unsaved changes
 * @param {boolean} config.isLocked - Whether form is locked
 * @param {number} config.interval - Debounce interval in ms (default 30000)
 * @param {string} config.storageKey - localStorage key for toggle preference
 * 
 * @returns {{ enabled, setEnabled, status, lastSaved }}
 */
export function useAutoSave({
  onSave,
  isDirty,
  isLocked,
  interval = 30000,
  storageKey = 'autosave',
}) {
  const [enabled, setEnabledRaw] = useState(() => {
    try {
      const stored = localStorage.getItem(`${storageKey}_enabled`);
      return stored !== null ? stored === 'true' : false; // default OFF
    } catch { return false; }
  });

  // 'idle' | 'saving' | 'saved' | 'error'
  const [status, setStatus] = useState('idle');
  const [lastSaved, setLastSaved] = useState(null);
  const timerRef = useRef(null);
  const savingRef = useRef(false);
  const onSaveRef = useRef(onSave);

  // Keep onSave ref current without triggering effect
  useEffect(() => { onSaveRef.current = onSave; }, [onSave]);

  const setEnabled = useCallback((val) => {
    setEnabledRaw(val);
    try { localStorage.setItem(`${storageKey}_enabled`, String(val)); } catch (_e) { return; }
  }, [storageKey]);

  // Main auto-save effect
  useEffect(() => {
    if (!enabled || isLocked || !isDirty) {
      clearTimeout(timerRef.current);
      return;
    }

    timerRef.current = setTimeout(async () => {
      if (savingRef.current) return;
      savingRef.current = true;
      setStatus('saving');
      try {
        await onSaveRef.current();
        setLastSaved(new Date());
        setStatus('saved');
      } catch (err) {
        console.error('[AutoSave] Error:', err);
        setStatus('error');
      } finally {
        savingRef.current = false;
      }
    }, interval);

    return () => clearTimeout(timerRef.current);
  }, [enabled, isDirty, isLocked, interval]);

  // Auto-reset status after 5 seconds
  useEffect(() => {
    if (status === 'saved' || status === 'error') {
      const t = setTimeout(() => setStatus('idle'), 5000);
      return () => clearTimeout(t);
    }
  }, [status]);

  return { enabled, setEnabled, status, lastSaved };
}
