import type { Frame, FrameImage, ProjectState, Settings, Transform } from '../types';
import { initialProject, newFrame, newId } from './defaults';

export type Action =
  | { type: 'addFrame' }
  | { type: 'removeFrame'; id: string }
  | { type: 'duplicateFrame'; id: string }
  | { type: 'moveFrame'; from: number; to: number }
  | { type: 'setFrameEnabled'; id: string; enabled: boolean }
  | { type: 'setFrameLockAspect'; id: string; lockAspect: boolean }
  | { type: 'setFrameImage'; id: string; image: FrameImage; transform: Transform }
  | { type: 'clearFrameImage'; id: string }
  | { type: 'setTransform'; id: string; transform: Transform }
  | { type: 'setSetting'; key: keyof Settings; value: Settings[keyof Settings] }
  | { type: 'loadProject'; project: ProjectState }
  | { type: 'resetProject' };

function mapFrame(state: ProjectState, id: string, fn: (f: Frame) => Frame): ProjectState {
  let touched = false;
  const frames = state.frames.map((f) => {
    if (f.id !== id) return f;
    touched = true;
    return fn(f);
  });
  return touched ? { ...state, frames } : state;
}

export function reducer(state: ProjectState, action: Action): ProjectState {
  switch (action.type) {
    case 'addFrame':
      return { ...state, frames: [...state.frames, newFrame()] };

    case 'removeFrame':
      return { ...state, frames: state.frames.filter((f) => f.id !== action.id) };

    case 'duplicateFrame': {
      const i = state.frames.findIndex((f) => f.id === action.id);
      if (i === -1) return state;
      const src = state.frames[i];
      // The dataUrl string is shared, so the decoded image cache entry is reused.
      const copy: Frame = {
        ...src,
        id: newId(),
        image: src.image ? { ...src.image } : null,
        transform: { ...src.transform },
      };
      const frames = state.frames.slice();
      frames.splice(i + 1, 0, copy);
      return { ...state, frames };
    }

    case 'moveFrame': {
      const { from, to } = action;
      const n = state.frames.length;
      if (from === to || from < 0 || from >= n || to < 0 || to >= n) return state;
      const frames = state.frames.slice();
      const [moved] = frames.splice(from, 1);
      frames.splice(to, 0, moved);
      return { ...state, frames };
    }

    case 'setFrameEnabled':
      return mapFrame(state, action.id, (f) =>
        f.enabled === action.enabled ? f : { ...f, enabled: action.enabled },
      );

    case 'setFrameLockAspect':
      return mapFrame(state, action.id, (f) =>
        f.lockAspect === action.lockAspect ? f : { ...f, lockAspect: action.lockAspect },
      );

    case 'setFrameImage':
      return mapFrame(state, action.id, (f) => ({
        ...f,
        image: action.image,
        transform: action.transform,
      }));

    case 'clearFrameImage':
      return mapFrame(state, action.id, (f) => ({
        ...f,
        image: null,
        transform: { x: 0, y: 0, w: 0, h: 0, flipH: false, flipV: false },
      }));

    case 'setTransform':
      return mapFrame(state, action.id, (f) => ({ ...f, transform: action.transform }));

    case 'setSetting': {
      if (state.settings[action.key] === action.value) return state;
      return { ...state, settings: { ...state.settings, [action.key]: action.value } };
    }

    case 'loadProject':
      return action.project;

    case 'resetProject':
      return initialProject();

    default:
      return state;
  }
}
