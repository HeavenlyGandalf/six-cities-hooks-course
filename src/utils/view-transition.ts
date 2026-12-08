import {CITIES} from '../const';

export type TransitionDirection = 'forward' | 'backward';
export type OfferTransitionContext = 'main' | 'nearby' | 'favorites' | 'recent';

// Encode every segment, including separators, so distinct IDs cannot share a name.
export function transitionName(entity: string, id: string, context: string): string {
  const encode = (value: string) => Array.from(value, (character) => character.codePointAt(0)?.toString(16)).join('_');
  return `vt-${encode(entity)}-${encode(id)}-${encode(context)}`;
}

export function cityDirection(previous: string, next: string): TransitionDirection | null {
  const previousIndex = CITIES.findIndex((city) => city === previous);
  const nextIndex = CITIES.findIndex((city) => city === next);
  if (previousIndex === nextIndex) {
    return null;
  }
  return nextIndex > previousIndex ? 'forward' : 'backward';
}

// Keys retain their positions across POP, including Forward after Back.
export function createHistoryTracker(initialKey: string, initialIndex?: number) {
  let keys = [initialKey];
  let position = 0;
  let browserIndex = initialIndex;
  return (key: string, action: string, nextIndex?: number): TransitionDirection => {
    if (nextIndex !== undefined && browserIndex !== undefined) {
      const direction = nextIndex < browserIndex ? 'backward' : 'forward';
      browserIndex = nextIndex;
      return direction;
    }
    const knownPosition = keys.indexOf(key);
    if (action === 'POP' && knownPosition >= 0) {
      const direction = knownPosition < position ? 'backward' : 'forward';
      position = knownPosition;
      return direction;
    }
    // У memory history без idx неизвестная запись считается Back; browser history всегда передаёт idx.
    if (action === 'POP') {
      keys = [key, ...keys];
      position = 0;
      return 'backward';
    }
    if (action === 'REPLACE') {
      keys[position] = key;
      return 'forward';
    }
    keys = [...keys.slice(0, position + 1), key];
    position += 1;
    return 'forward';
  };
}

export const transitionClasses = {
  default: 'none',
  forward: 'slide-forward',
  backward: 'slide-backward',
};
