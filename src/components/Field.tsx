import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

interface FieldBase {
  label: string;
  name: string;
  error?: string;
  hint?: string;
}

export type FieldProps =
  | (FieldBase & { as?: 'input' } & Omit<InputHTMLAttributes<HTMLInputElement>, 'name'>)
  | (FieldBase & { as: 'textarea' } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'name'>)
  | (FieldBase & { as: 'select'; options: { value: string; label: string }[] } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'name'>);

export default function Field(props: FieldProps) {
  const id = `bk-field-${props.name}`;
  const describedBy = props.error ? `${id}-error` : props.hint ? `${id}-hint` : undefined;
  let control;
  if (props.as === 'textarea') {
    const { label: _l, name, error: _e, hint: _h, as: _a, ...rest } = props;
    control = <textarea id={id} name={name} className="bk-input" rows={4} aria-describedby={describedBy} aria-invalid={!!props.error} {...rest} />;
  } else if (props.as === 'select') {
    const { label: _l, name, error: _e, hint: _h, as: _a, options, ...rest } = props;
    control = (
      <select id={id} name={name} className="bk-input" aria-describedby={describedBy} aria-invalid={!!props.error} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else {
    const { label: _l, name, error: _e, hint: _h, as: _a, ...rest } = props;
    control = <input id={id} name={name} className="bk-input" aria-describedby={describedBy} aria-invalid={!!props.error} {...rest} />;
  }
  return (
    <div className="bk-field">
      <label className="bk-field-label" htmlFor={id}>
        {props.label}
      </label>
      {control}
      {props.hint && !props.error ? (
        <span id={`${id}-hint`} className="bk-field-hint">
          {props.hint}
        </span>
      ) : null}
      {props.error ? (
        <span id={`${id}-error`} className="bk-field-error" role="alert">
          {props.error}
        </span>
      ) : null}
    </div>
  );
}
