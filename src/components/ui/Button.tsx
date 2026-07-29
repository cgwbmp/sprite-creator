import { forwardRef, type ButtonHTMLAttributes } from 'react';
import '../../styles/button.css';

export type ButtonVariant = 'default' | 'primary' | 'danger' | 'ghost';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  active?: boolean;
  compact?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'default', active = false, compact = false, className = '', type = 'button', ...rest },
  ref,
) {
  const classes = [
    'px-btn',
    `px-btn--${variant}`,
    active ? 'is-active' : '',
    compact ? 'px-btn--compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <button ref={ref} type={type} className={classes} {...rest} />;
});
