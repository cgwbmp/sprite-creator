import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { newId } from '../../store/defaults';
import '../../styles/toast.css';

const PLAIN_MS = 3000;
const ACTION_MS = 10000;
const COUNTDOWN_BLOCKS = 10;

export interface ToastAction {
  label: string;
  onAction: () => void;
}

interface ToastItem {
  id: string;
  message: string;
  action?: ToastAction;
  /** Fires when the toast goes away without the action being used. */
  onExpire?: () => void;
  ttl: number;
}

interface ToastApi {
  push: (message: string, opts?: { action?: ToastAction; onExpire?: () => void }) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const expiryHandlers = useRef(new Map<string, () => void>());

  const remove = useCallback((id: string, runExpire: boolean) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const onExpire = expiryHandlers.current.get(id);
    expiryHandlers.current.delete(id);
    if (runExpire && onExpire) onExpire();
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      push: (message, opts) => {
        const id = newId();
        const ttl = opts?.action ? ACTION_MS : PLAIN_MS;
        if (opts?.onExpire) expiryHandlers.current.set(id, opts.onExpire);
        setToasts((list) => [...list, { id, message, action: opts?.action, ttl }]);
        return id;
      },
      dismiss: (id) => remove(id, false),
      dismissAll: () =>
        setToasts((list) => {
          list.forEach((t) => expiryHandlers.current.delete(t.id));
          return [];
        }),
    }),
    [remove],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <ToastCard
            key={t.id}
            toast={t}
            onDone={() => remove(t.id, true)}
            onAction={() => {
              const action = t.action;
              remove(t.id, false);
              action?.onAction();
            }}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDone,
  onAction,
}: {
  toast: ToastItem;
  onDone: () => void;
  onAction: () => void;
}) {
  const [blocksLeft, setBlocksLeft] = useState(COUNTDOWN_BLOCKS);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const timer = window.setTimeout(() => doneRef.current(), toast.ttl);
    if (!toast.action) return () => window.clearTimeout(timer);

    // Stepped countdown: 10 discrete blocks, never a smooth bar.
    const step = toast.ttl / COUNTDOWN_BLOCKS;
    const interval = window.setInterval(
      () => setBlocksLeft((n) => Math.max(0, n - 1)),
      step,
    );
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [toast.ttl, toast.action]);

  return (
    <div className="toast">
      <div className="toast__row">
        <span className="toast__msg">{toast.message}</span>
        {toast.action ? (
          <button type="button" className="toast__action" onClick={onAction}>
            [ {toast.action.label} ]
          </button>
        ) : null}
      </div>
      {toast.action ? (
        <div className="toast__countdown" aria-hidden="true">
          {Array.from({ length: COUNTDOWN_BLOCKS }, (_, i) => (
            <span key={i} className={`toast__block${i < blocksLeft ? ' is-on' : ''}`} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
