import { gradeText, numText } from '../domain/format';

interface Props {
  current: number | null;
  low: number;
  high: number;
  target: number;
}

/** A percentage line showing where you are, where you can finish, and your target. */
export function GradeRuler({ current, low, high, target }: Props) {
  const values = [low, high, target, ...(current === null ? [] : [current])];
  const min = Math.max(0, Math.floor((Math.min(...values) - 4) / 10) * 10);
  const max = Math.max(100, Math.ceil(Math.max(...values) / 10) * 10);
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  const fixed = Math.abs(high - low) < 0.005;
  const range = fixed ? gradeText(low) : `${gradeText(low)} to ${gradeText(high)}`;

  return (
    <figure className="ruler">
      <div
        className="ruler-track"
        role="img"
        aria-label={`${current === null ? '' : `Current grade ${gradeText(current)}. `}Possible final grade ${range}. Target ${numText(target)}%.`}
      >
        <span className="ruler-range" style={{ left: at(low), width: `max(4px, calc(${at(high)} - ${at(low)}))` }} />
        {current !== null && <span className="ruler-now" style={{ left: at(current) }} />}
        <span className="ruler-target" style={{ left: at(target) }} />
      </div>
      <div className="ruler-scale" aria-hidden="true">
        <span>{min}%</span>
        <span>{max}%</span>
      </div>
      <figcaption>
        {current !== null && (
          <span><i className="key key-now" />Now {gradeText(current)}</span>
        )}
        <span><i className="key key-range" />{fixed ? 'Finish' : 'You can finish'} {range}</span>
        <span><i className="key key-target" />Target {numText(target)}%</span>
      </figcaption>
    </figure>
  );
}
