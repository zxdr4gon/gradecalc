import { useState } from 'react';
import type { LetterScale } from '../domain/types';
import { numberOr } from '../domain/validation';
import { Field } from './Field';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Commits when you leave the field, so half-typed numbers are never saved. */
function Cutoff({ letter, value, onCommit }: { letter: string; value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const n = draft === null ? null : numberOr(draft, null, 150);
    if (n !== null) onCommit(n);
    setDraft(null);
  };
  return (
    <Field
      label={`${letter} starts at`} numeric max={150} suffix="%"
      value={draft ?? String(value)} onChange={setDraft} onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

export function ScaleSettings({ scale, onChange }: { scale: LetterScale; onChange: (s: LetterScale) => void }) {
  const ordered = scale.A >= scale.B && scale.B >= scale.C && scale.C >= scale.D;
  return (
    <details className="panel">
      <summary>Letter grade cutoffs</summary>
      <div className="scale">
        {LETTERS.map((l) => (
          <Cutoff key={l} letter={l} value={scale[l]} onCommit={(n) => onChange({ ...scale, [l]: n })} />
        ))}
      </div>
      {!ordered && <p className="error">Each cutoff should be no higher than the one before it.</p>}
    </details>
  );
}
