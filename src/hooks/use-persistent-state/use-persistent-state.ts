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

function persistValue<T>(key: string, value: T, dirty: Map<string, {value: T}>): void {
  dirty.set(key, {value});
  try {
    localStorage.setItem(key, JSON.stringify(value));
    dirty.delete(key);
  } catch {
    // При отказе хранилища значение остаётся в памяти до следующей записи.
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
  const [pendingWrites] = useState(() => new Map<string, {value: T}>());
  const latestEvents = options?.storageEvents === 'latest';

  useLayoutEffect(() => {
    initialValueRef.current = initialValue;
    validateRef.current = validate;
  });

  // Сменился key: значение читается заново во время рендера, чтобы ни один кадр
  // не показал значение старого ключа под новым.
  let value = state.value;
  if (state.key !== key) {
    const dirty = pendingWrites.get(key);
    value = dirty ? dirty.value : readValue(key, initialValue, validate);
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
        const dirty = pendingWrites.get(key);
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
  }, [key, latestEvents, pendingWrites]);

  const setValue = useCallback((next: T) => {
    currentRef.current = {key, value: next};
    setState({key, value: next});
    persistValue(key, next, pendingWrites);
  }, [key, pendingWrites]);

  const remove = useCallback(() => {
    currentRef.current = {key, value: initialValueRef.current};
    setState({key, value: initialValueRef.current});
    pendingWrites.set(key, {value: initialValueRef.current});
    try {
      localStorage.removeItem(key);
      pendingWrites.delete(key);
    } catch {
      // Хранилище недоступно: удалять нечего.
    }
  }, [key, pendingWrites]);

  const updateValue = useCallback(async (transform: (current: T) => T): Promise<T> => {
    const initial = initialValueRef.current;
    const validator = validateRef.current;
    const local = currentRef.current.key === key ? currentRef.current.value : initial;
    const operation = {started: false};
    const update = () => {
      operation.started = true;
      const fallback = currentRef.current.key === key ? currentRef.current.value : local;
      const dirty = pendingWrites.get(key);
      const next = transform(dirty ? dirty.value : readValue(key, initial, validator, fallback));
      // Отложенная запись старого ключа не меняет состояние активного.
      if (currentRef.current.key === key) {
        setValue(next);
      } else {
        persistValue(key, next, pendingWrites);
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
      // Без Web Locks запись работает в этой вкладке без блокировки других вкладок.
    }
    return update();
  }, [key, setValue, pendingWrites]);

  return [value, setValue, remove, updateValue];
}
