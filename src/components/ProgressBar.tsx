export interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  /** Optional text for the left/right captions; defaults to "<value> points" / "of <max>". */
  valueText?: string;
  maxText?: string;
  /** Hide the caption row (when the caller prints its own numbers). */
  hideCaption?: boolean;
  tone?: 'forest' | 'gold';
  size?: 'md' | 'sm';
}

export default function ProgressBar({ value, max, label, valueText, maxText, hideCaption = false, tone = 'forest', size = 'md' }: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const cls = ['bk-progress', tone === 'gold' ? 'bk-progress-gold' : '', size === 'sm' ? 'bk-progress-sm' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      <div
        className="bk-progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={valueText && maxText ? `${valueText} ${maxText}` : undefined}
        aria-label={label}
      >
        <div className="bk-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      {hideCaption ? null : (
        <div className="bk-progress-label">
          <span>{valueText ?? `${value.toLocaleString('en-US')} points`}</span>
          <span>{maxText ?? `of ${max.toLocaleString('en-US')}`}</span>
        </div>
      )}
    </div>
  );
}
