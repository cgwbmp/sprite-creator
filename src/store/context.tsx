import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { ProjectState } from '../types';
import { initialProject } from './defaults';
import { reducer, type Action } from './reducer';

const StateContext = createContext<ProjectState | null>(null);
const DispatchContext = createContext<((a: Action) => void) | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialProject);
  const value = useMemo(() => state, [state]);
  return (
    <StateContext.Provider value={value}>
      <DispatchContext.Provider value={dispatch}>{children}</DispatchContext.Provider>
    </StateContext.Provider>
  );
}

export function useProject(): ProjectState {
  const ctx = useContext(StateContext);
  if (!ctx) throw new Error('useProject must be used inside <ProjectProvider>');
  return ctx;
}

export function useDispatch(): (a: Action) => void {
  const ctx = useContext(DispatchContext);
  if (!ctx) throw new Error('useDispatch must be used inside <ProjectProvider>');
  return ctx;
}
