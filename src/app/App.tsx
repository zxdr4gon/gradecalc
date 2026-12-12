import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Assignments } from '../components/Assignments';
import { Categories } from '../components/Categories';
import { Dialog } from '../components/Dialog';
import { CurrentGradeCard, TargetCard } from '../components/Results';
import { ScaleSettings } from '../components/ScaleSettings';
import { WhatIf } from '../components/WhatIf';
import { currentGrade, requiredScore } from '../domain/calculations';
import { blankClass, duplicateClass, newAssignment, newCategory, sampleClass } from '../domain/factory';
import { gradeText, needPercentText } from '../domain/format';
import type { GradeCalcData, GradeClass, ThemePreference } from '../domain/types';
import { UnreadableData, parseData } from '../storage/schema';
import { useStore } from './useStore';

type Modal =
  | { kind: 'delete-class'; id: string }
  | { kind: 'delete-category'; id: string; moveTo: string }
  | { kind: 'import'; incoming: GradeCalcData }
  | null;

interface Undo {
  message: string;
  restore: (d: GradeCalcData) => GradeCalcData;
}

const insertAt = <T,>(list: T[], index: number, item: T) => [...list.slice(0, index), item, ...list.slice(index)];
const classLabel = (c: GradeClass) => c.name.trim() || 'Untitled class';

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const { data, update, updateClass, notice, dismissNotice, rawBackup } = useStore();
  const [modal, setModal] = useState<Modal>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [summaryHidden, setSummaryHidden] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  const cls = data.classes.find((c) => c.id === data.activeClassId) ?? data.classes[0] ?? null;
  const current = useMemo(() => (cls ? currentGrade(cls) : null), [cls]);
  const result = useMemo(() => (cls ? requiredScore(cls) : null), [cls]);

  useEffect(() => {
    const root = document.documentElement;
    if (data.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = data.theme;
  }, [data.theme]);

  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 12000);
    return () => window.clearTimeout(t);
  }, [undo]);

  // On small screens a compact bar keeps the answer visible while editing.
  const hasClass = cls !== null;
  useEffect(() => {
    const el = summary.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setSummaryHidden(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [hasClass]);

  const addClass = (c: GradeClass) => {
    update((d) => ({ ...d, classes: [...d.classes, c], activeClassId: c.id }));
    setFocusId(null);
  };
  const newClass = () => addClass(blankClass(`Class ${data.classes.length + 1}`));
  const loadSample = () => addClass(sampleClass());
  const edit = (change: (c: GradeClass) => GradeClass) => cls && updateClass(cls.id, change);

  function deleteClass(id: string) {
    const index = data.classes.findIndex((c) => c.id === id);
    const gone = data.classes[index];
    update((d) => {
      const classes = d.classes.filter((c) => c.id !== id);
      return { ...d, classes, activeClassId: classes[Math.min(index, classes.length - 1)]?.id ?? null };
    });
    setModal(null);
    setUndo({
      message: `Deleted ${classLabel(gone)}.`,
      restore: (d) => ({ ...d, classes: insertAt(d.classes, index, gone), activeClassId: gone.id }),
    });
  }

  function removeCategory(id: string, moveTo: string | null) {
    if (!cls) return;
    const classId = cls.id;
    const index = cls.categories.findIndex((c) => c.id === id);
    const gone = cls.categories[index];
    const moved = new Set(cls.assignments.filter((a) => a.categoryId === id).map((a) => a.id));
    updateClass(classId, (c) => ({
      ...c,
      categories: c.categories.filter((x) => x.id !== id),
      assignments: c.assignments.map((a) => (moved.has(a.id) ? { ...a, categoryId: moveTo } : a)),
    }));
    setModal(null);
    setUndo({
      message: `Deleted ${gone.name.trim() || 'category'}.`,
      restore: (d) => ({
        ...d,
        classes: d.classes.map((c) =>
          c.id !== classId ? c : {
            ...c,
            categories: insertAt(c.categories, index, gone),
            assignments: c.assignments.map((a) => (moved.has(a.id) ? { ...a, categoryId: id } : a)),
          },
        ),
      }),
    });
  }

  function askDeleteCategory(id: string) {
    if (!cls) return;
    if (!cls.assignments.some((a) => a.categoryId === id)) return removeCategory(id, null);
    setModal({ kind: 'delete-category', id, moveTo: cls.categories.find((c) => c.id !== id)?.id ?? '' });
  }

  function deleteAssignment(id: string) {
    if (!cls) return;
    const classId = cls.id;
    const index = cls.assignments.findIndex((a) => a.id === id);
    const gone = cls.assignments[index];
    updateClass(classId, (c) => ({ ...c, assignments: c.assignments.filter((a) => a.id !== id) }));
    setUndo({
      message: `Deleted ${gone.name.trim() || 'assignment'}.`,
      restore: (d) => ({
        ...d,
        classes: d.classes.map((c) => {
          if (c.id !== classId) return c;
          // Its category may have been deleted since.
          const categoryId = c.categories.some((x) => x.id === gone.categoryId) ? gone.categoryId : null;
          return { ...c, assignments: insertAt(c.assignments, index, { ...gone, categoryId }) };
        }),
      }),
    });
  }

  async function chooseImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      if (file.size > 2_000_000) throw new UnreadableData('That file is too large to be a GradeCalc backup.');
      const read = parseData(await file.text());
      if (read.skipped) throw new UnreadableData('Some entries in that file are damaged, so nothing was imported.');
      if (read.data.classes.length === 0) throw new UnreadableData('That backup has no classes.');
      setModal({ kind: 'import', incoming: read.data });
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'That file couldn’t be read.');
    }
  }

  function applyImport(incoming: GradeCalcData, mode: 'add' | 'replace') {
    update((d) => {
      if (mode === 'replace') return { ...incoming, theme: d.theme };
      // Give clashing classes new ids so both copies survive.
      const taken = new Set(d.classes.map((c) => c.id));
      const added = incoming.classes.map((c) => (taken.has(c.id) ? { ...duplicateClass(c), name: c.name } : c));
      return { ...d, classes: [...d.classes, ...added], activeClassId: added[0].id };
    });
    setModal(null);
  }

  // Another tab may have removed whatever a dialog is about.
  const doomed = modal?.kind === 'delete-class' ? data.classes.find((c) => c.id === modal.id) : undefined;

  const closeMenu = () => menu.current?.removeAttribute('open');

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="32" height="32" />
          <h1>GradeCalc</h1>
        </div>
        <div className="top-actions">
          <label htmlFor="theme" className="sr-only">Theme</label>
          <select id="theme" value={data.theme} onChange={(e) => update((d) => ({ ...d, theme: e.target.value as ThemePreference }))}>
            <option value="system">Auto</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
          <details className="menu" ref={menu} onKeyDown={(e) => e.key === 'Escape' && closeMenu()}>
            <summary>Backup</summary>
            <div>
              <button type="button" disabled={data.classes.length === 0} onClick={() => { download(`gradecalc-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2)); closeMenu(); }}>
                Export backup
              </button>
              <button type="button" onClick={() => { fileInput.current?.click(); closeMenu(); }}>Import backup</button>
              <input ref={fileInput} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={chooseImport} />
            </div>
          </details>
        </div>
      </header>

      {(notice || importError) && (
        <div className="notice" role="alert">
          <p>{importError ?? notice}</p>
          {!importError && rawBackup && <button type="button" onClick={() => download('gradecalc-original-data.json', rawBackup)}>Download original data</button>}
          <button type="button" onClick={() => (importError ? setImportError(null) : dismissNotice())}>Dismiss</button>
        </div>
      )}

      {!cls || !current || !result ? (
        <main className="welcome">
          <h2>Find the score you need.</h2>
          <p>Enter your grades, add what’s coming up, pick a target. Everything stays in this browser.</p>
          <div className="welcome-actions">
            <button type="button" className="primary" onClick={loadSample}>Try a sample class</button>
            <button type="button" onClick={newClass}>Start a blank class</button>
          </div>
          <dl>
            <dt>Category weights</dt>
            <dd>For classes where tests, homework and so on each count for a set percentage.</dd>
            <dt>Total points</dt>
            <dd>For classes where your grade is all points earned over all points possible.</dd>
          </dl>
        </main>
      ) : (
        <>
          <nav className="classbar" aria-label="Classes">
            <div className="field grow">
              <label htmlFor="class-select">Class</label>
              <select id="class-select" value={cls.id} onChange={(e) => update((d) => ({ ...d, activeClassId: e.target.value }))}>
                {data.classes.map((c) => {
                  const g = currentGrade(c).percent;
                  return <option key={c.id} value={c.id}>{classLabel(c)}{g === null ? '' : ` (${gradeText(g)})`}</option>;
                })}
              </select>
            </div>
            <div className="field grow">
              <label htmlFor="class-name">Name</label>
              <input id="class-name" value={cls.name} maxLength={60} autoComplete="off" placeholder="Untitled class" onChange={(e) => edit((c) => ({ ...c, name: e.target.value }))} />
            </div>
            <div className="classbar-actions">
              <button type="button" onClick={newClass}>New class</button>
              <button type="button" onClick={() => addClass(duplicateClass(cls))}>Duplicate</button>
              {!data.classes.some((c) => c.isSample) && <button type="button" onClick={loadSample}>Add sample</button>}
              <button type="button" className="danger" onClick={() => setModal({ kind: 'delete-class', id: cls.id })}>Delete class</button>
            </div>
          </nav>
          {cls.isSample && <p className="sample-note">This is sample data. Change anything you like, or delete the class when you’re done.</p>}

          <main className="layout">
            <div className="answers" ref={summary}>
              <CurrentGradeCard cls={cls} current={current} />
              <TargetCard cls={cls} result={result} current={current.percent} onTarget={(v) => edit((c) => ({ ...c, targetPercentage: v }))} />
            </div>
            <div className="inputs">
              <Categories
                cls={cls}
                focusId={focusId}
                onMode={(gradingMode) => edit((c) => ({ ...c, gradingMode }))}
                onChange={(id, patch) => edit((c) => ({ ...c, categories: c.categories.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))}
                onAdd={() => {
                  const added = newCategory();
                  setFocusId(added.id);
                  edit((c) => ({ ...c, categories: [...c.categories, added] }));
                }}
                onDelete={askDeleteCategory}
              />
              <Assignments
                cls={cls}
                result={result}
                focusId={focusId}
                onChange={(id, patch) => edit((c) => ({ ...c, assignments: c.assignments.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))}
                onAdd={() => {
                  const added = newAssignment(`Assignment ${cls.assignments.length + 1}`, cls.categories[0]?.id ?? null);
                  setFocusId(added.id);
                  edit((c) => ({ ...c, assignments: [...c.assignments, added] }));
                }}
                onDelete={deleteAssignment}
              />
              <WhatIf key={`what-${cls.id}`} cls={cls} result={result} />
              <ScaleSettings key={`scale-${cls.id}`} scale={cls.scale} onChange={(scale) => edit((c) => ({ ...c, scale }))} />
            </div>
          </main>

          {summaryHidden && (
            <button type="button" className="peek" onClick={() => window.scrollTo({ top: 0 })}>
              <span>Now <b>{current.percent === null ? '—' : gradeText(current.percent)}</b></span>
              <span>
                Need <b>{result.status === 'secured' ? '0%' : result.requiredFraction === null ? '—' : needPercentText(result.requiredFraction)}</b>
              </span>
              <span className="sr-only">Back to results</span>
              <span aria-hidden="true">↑</span>
            </button>
          )}
        </>
      )}

      {undo && (
        <div className="toast" role="status">
          <span>{undo.message}</span>
          <button type="button" onClick={() => { update(undo.restore); setUndo(null); }}>Undo</button>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setUndo(null)}>✕</button>
        </div>
      )}

      {modal?.kind === 'delete-class' && doomed && (
        <Dialog title="Delete this class?" onClose={() => setModal(null)}>
          <p>{classLabel(doomed)} and all of its grades will be removed. Your other classes aren’t affected.</p>
          <div className="dialog-actions">
            <button type="button" onClick={() => setModal(null)}>Keep class</button>
            <button type="button" className="danger" onClick={() => deleteClass(modal.id)}>Delete class</button>
          </div>
        </Dialog>
      )}

      {modal?.kind === 'delete-category' && cls?.categories.some((c) => c.id === modal.id) && (
        <Dialog title="Delete this category?" onClose={() => setModal(null)}>
          {modal.moveTo ? (
            <div className="field">
              <label htmlFor="move-to">Move its upcoming assignments to</label>
              <select id="move-to" value={modal.moveTo} onChange={(e) => setModal({ ...modal, moveTo: e.target.value })}>
                {cls.categories.filter((c) => c.id !== modal.id).map((c) => (
                  <option key={c.id} value={c.id}>{c.name.trim() || 'Unnamed category'}</option>
                ))}
              </select>
            </div>
          ) : (
            <p>This is your only category. Its assignments will be kept, and you’ll need to choose a new category for them.</p>
          )}
          <p className="muted">The points entered in this category will be removed.</p>
          <div className="dialog-actions">
            <button type="button" onClick={() => setModal(null)}>Keep category</button>
            <button type="button" className="danger" onClick={() => removeCategory(modal.id, modal.moveTo || null)}>Delete category</button>
          </div>
        </Dialog>
      )}

      {modal?.kind === 'import' && (
        <Dialog title="Import backup" onClose={() => setModal(null)}>
          <p>
            The file has {modal.incoming.classes.length} class{modal.incoming.classes.length === 1 ? '' : 'es'}: {modal.incoming.classes.map(classLabel).join(', ')}.
          </p>
          {data.classes.length > 0 && <p className="muted">Replacing removes the {data.classes.length} you have now.</p>}
          <div className="dialog-actions">
            <button type="button" onClick={() => setModal(null)}>Cancel</button>
            {data.classes.length > 0 && <button type="button" className="danger" onClick={() => applyImport(modal.incoming, 'replace')}>Replace my classes</button>}
            <button type="button" className="primary" onClick={() => applyImport(modal.incoming, 'add')}>Add classes</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
