import type { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'gold' | 'ghost';
  block?: boolean;
}

export default function Button({ variant = 'primary', block = false, className = '', type = 'button', ...rest }: ButtonProps) {
  const cls = ['bk-btn', variant === 'gold' ? 'bk-btn-gold' : '', variant === 'ghost' ? 'bk-btn-ghost' : '', block ? 'bk-btn-block' : '', className]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={cls} {...rest} />;
}
