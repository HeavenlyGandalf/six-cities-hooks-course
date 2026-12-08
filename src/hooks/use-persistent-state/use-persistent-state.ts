import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';

export type Validate<T> = (value: unknown) => value is T;

export type PersistentState<T> = [
  value: T,
  // Новое значение: сразу в состояние и в localStorage.
  setValue: (value: T) => void,
  // Удаляет ключ из localStorage и возвращает initialValue.
  remove: () => void,
  updateValue: (transform: (current: T) => T) => Promise<T>,
];

function parseValue<T>(raw: string, fallback: T, validate: Validate<T>): T {
  try {
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

// Значение под key или fallback, если ключа нет, JSON битый, форма не та
// или хранилище недоступно (приватный режим может бросить исключение уже на чтении).
function readValue<T>(key: string, fallback: T, validate: Validate<T>, unavailable = fallback): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return fallback;
    }
    return parseValue(raw, fallback, validate);
  } catch {
    return unavailable;
  }
}

// Состояние, которое переживает перезагрузку: хранится в localStorage под key в виде JSON.
// Изменения из других вкладок приходят событием storage. При смене key читается значение
// нового ключа, значение старого с собой не переносится.
export function usePersistentState<T>(
  key: string,
  initialValue: T,
  validate: Validate<T>,
  options?: {storageEvents: 'latest' | 'event'},
): PersistentState<T> {
  // Ленивая инициализация: localStorage читается и JSON разбирается только при монтировании.
  const [state, setState] = useState(() => ({key, value: readValue(key, initialValue, validate)}));

  // initialValue и validate часто создаются заново на каждом рендере. В ref они не попадают
  // в зависимости эффекта и колбэков, поэтому подписка на storage не пересоздаётся.
  const initialValueRef = useRef(initialValue);
  const validateRef = useRef(validate);
  const currentRef = useRef({key, value: state.value});
  const dirtyRef = useRef(new Map<string, {value: T}>());
  const latestEvents = options?.storageEvents === 'latest';

  useLayoutEffect(() => {
    initialValueRef.current = initialValue;
    validateRef.current = validate;
  });

  // Сменился key: значение читается заново во время рендера, чтобы ни один кадр
  // не показал значение старого ключа под новым.
  let value = state.value;
  if (state.key !== key) {
    value = readValue(key, initialValue, validate);
    setState({key, value});
  }

  useLayoutEffect(() => {
    currentRef.current = {key, value};
  }, [key, value]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      // key === null - в другой вкладке вызвали localStorage.clear().
      if (event.storageArea !== localStorage || (event.key !== null && event.key !== key)) {
        return;
      }
      let next: T;
      if (latestEvents) {
        const dirty = dirtyRef.current.get(key);
        next = dirty ? dirty.value : readValue(key, initialValueRef.current, validateRef.current, currentRef.current.value);
      } else {
        next = event.newValue === null
          ? initialValueRef.current
          : parseValue(event.newValue, initialValueRef.current, validateRef.current);
      }
      currentRef.current = {key, value: next};
      setState({key, value: next});
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [key, latestEvents]);

  const setValue = useCallback((next: T) => {
    currentRef.current = {key, value: next};
    setState({key, value: next});
    dirtyRef.current.set(key, {value: next});
    try {
      localStorage.setItem(key, JSON.stringify(next));
      dirtyRef.current.delete(key);
    } catch {
      // Хранилище переполнено или недоступно: значение остаётся в состоянии до перезагрузки.
    }
  }, [key]);

  const remove = useCallback(() => {
    currentRef.current = {key, value: initialValueRef.current};
    setState({key, value: initialValueRef.current});
    dirtyRef.current.set(key, {value: initialValueRef.current});
    try {
      localStorage.removeItem(key);
      dirtyRef.current.delete(key);
    } catch {
      // Хранилище недоступно: удалять нечего.
    }
  }, [key]);

  const updateValue = useCallback(async (transform: (current: T) => T): Promise<T> => {
    const initial = initialValueRef.current;
    const validator = validateRef.current;
    const local = currentRef.current.key === key ? currentRef.current.value : initial;
    const operation = {started: false};
    const update = () => {
      operation.started = true;
      const fallback = currentRef.current.key === key ? currentRef.current.value : local;
      const dirty = dirtyRef.current.get(key);
      const next = transform(dirty ? dirty.value : readValue(key, initial, validator, fallback));
      // A callback retained for an old key may finish, but cannot replace the new key's UI.
      if (currentRef.current.key === key) {
        setValue(next);
      } else {
        dirtyRef.current.set(key, {value: next});
        try {
          localStorage.setItem(key, JSON.stringify(next));
          dirtyRef.current.delete(key);
        } catch {
          // The old key is unavailable; the active key remains unchanged.
        }
      }
      return next;
    };
    try {
      if (typeof navigator.locks !== 'undefined') {
        return await navigator.locks.request(`persistent-state:${key}`, update);
      }
    } catch (error) {
      if (operation.started) {
        throw error;
      }
      // Unavailable Web Locks retain single-document operation without atomicity.
    }
    return update();
  }, [key, setValue]);

  return [value, setValue, remove, updateValue];
}
