import { useId } from 'react';
import '../../styles/checkbox.css';

interface Props {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function Checkbox({ label, checked, disabled = false, onChange }: Props) {
  const id = useId();
  return (
    <span className={`cbx${disabled ? ' is-disabled' : ''}`}>
      <input
        id={id}
        className="cbx__input"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label className="cbx__label" htmlFor={id}>
        <span className="cbx__box" aria-hidden="true" />
        {label}
      </label>
    </span>
  );
}
