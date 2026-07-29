import { forwardRef } from 'react';
import { Button } from './ui/Button';
import '../styles/header.css';

interface Props {
  canExport: boolean;
  canReset: boolean;
  onExport: () => void;
  onReset: () => void;
}

export const Header = forwardRef<HTMLButtonElement, Props>(function Header(
  { canExport, canReset, onExport, onReset },
  resetRef,
) {
  return (
    <header className="header">
      <div className="header__title">
        <h1>sprite creator</h1>
        {/* Honest disclosure of the session-scoped storage model (§10). */}
        <span className="header__note dim">this tab only — [↓ png] to keep</span>
      </div>
      <div className="header__actions">
        <Button variant="primary" onClick={onExport} disabled={!canExport}>
          ↓ png
        </Button>
        <Button ref={resetRef} variant="danger" onClick={onReset} disabled={!canReset}>
          x reset
        </Button>
      </div>
    </header>
  );
});
