import type { ReactNode } from 'react';
import '../../styles/banner.css';

interface Props {
  tone: 'warn' | 'danger' | 'info';
  children: ReactNode;
}

export function Banner({ tone, children }: Props) {
  return (
    <div className={`banner banner--${tone}`} role={tone === 'info' ? 'status' : 'alert'}>
      <span className="banner__glyph" aria-hidden="true">
        ⚠
      </span>
      <span className="banner__text">{children}</span>
    </div>
  );
}
