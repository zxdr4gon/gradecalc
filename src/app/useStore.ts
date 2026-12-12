import { useCallback, useEffect, useRef, useState } from 'react';
import type { GradeCalcData, GradeClass } from '../domain/types';
import { KEY, browserStore, load, save } from '../storage/persistence';
import { FutureVersion, parseData } from '../storage/schema';

export function useStore() {
  const [store] = useState(browserStore);
  const [initial] = useState(() => load(store));
  const [data, setData] = useState(initial.data);
  const [notice, setNotice] = useState(initial.notice);
  const pending = useRef<GradeCalcData | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const canSave = useRef(initial.canSave);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (!pending.current) return;
    const problem = save(store, pending.current);
    pending.current = null;
    if (problem) setNotice(problem);
  }, [store]);

  const update = useCallback((change: (d: GradeCalcData) => GradeCalcData) => {
    setData((previous) => {
      const next = change(previous);
      if (canSave.current && next !== previous) pending.current = next;
      return next;
    });
  }, []);

  // Debounced so typing is never blocked by serialization.
  useEffect(() => {
    if (!pending.current) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 200);
  }, [data, flush]);

  useEffect(() => {
    const onHide = () => flush();
    // Another tab saved: take its version so this tab doesn't overwrite it later.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return;
      try {
        const other = parseData(e.newValue).data;
        pending.current = null;
        setData((mine) => ({
          ...other,
          activeClassId: other.classes.some((c) => c.id === mine.activeClassId) ? mine.activeClassId : other.activeClassId,
        }));
      } catch (error) {
        // Other unreadable writes are ignored; newer data must not be overwritten.
        if (!(error instanceof FutureVersion)) return;
        canSave.current = false;
        pending.current = null;
        setNotice('A newer version of GradeCalc is open in another tab. Reload this page; changes made here won’t be saved.');
      }
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('storage', onStorage);
    };
  }, [flush]);

  const updateClass = useCallback(
    (id: string, change: (c: GradeClass) => GradeClass) =>
      update((d) => ({ ...d, classes: d.classes.map((c) => (c.id === id ? change(c) : c)) })),
    [update],
  );

  return { data, update, updateClass, notice, dismissNotice: () => setNotice(null), rawBackup: initial.rawBackup };
}
