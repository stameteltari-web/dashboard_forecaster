import { useCallback, useReducer } from 'react';

const LIMIT = 100;
const MERGE_MS = 900;

function reducer(state, action) {
  if (action.type === 'reset') return { items: [action.value], pos: 0, key: null, at: 0 };
  if (action.type === 'undo') return state.pos > 0 ? { ...state, pos: state.pos - 1, key: null } : state;
  if (action.type === 'redo') return state.pos < state.items.length - 1 ? { ...state, pos: state.pos + 1, key: null } : state;
  const current = state.items[state.pos];
  if (action.value === current) return state;
  // Perubahan beruntun yang sejenis (mengetik, menggeser dengan panah) menjadi satu langkah undo.
  const merge = action.key && action.key === state.key && action.at - state.at < MERGE_MS && state.pos > 0;
  const base = state.items.slice(0, merge ? state.pos : state.pos + 1);
  const items = [...base, action.value].slice(-LIMIT);
  return { items, pos: items.length - 1, key: action.key || null, at: action.at };
}

/** Riwayat undo/redo untuk satu teks sumber. commit(value, mergeKey?) */
export default function useSourceHistory() {
  const [state, dispatch] = useReducer(reducer, { items: [''], pos: 0, key: null, at: 0 });
  const commit = useCallback((value, key) => dispatch({ type: 'commit', value, key, at: Date.now() }), []);
  const reset = useCallback((value) => dispatch({ type: 'reset', value }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  return { value: state.items[state.pos], commit, reset, undo, redo, canUndo: state.pos > 0, canRedo: state.pos < state.items.length - 1 };
}
