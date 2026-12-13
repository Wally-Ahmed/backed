export interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
}

export default function ProgressBar({ value, max, label }: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="bk-progress">
      <div className="bk-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-label={label}>
        <div className="bk-progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="bk-progress-label">
        <span>{value.toLocaleString()} points</span>
        <span>of {max.toLocaleString()}</span>
      </div>
    </div>
  );
}
