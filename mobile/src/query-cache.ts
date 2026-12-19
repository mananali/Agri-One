const values = new Map<string, unknown>();

export function getCachedValue<T>(key: string): T | null {
  return (values.get(key) as T | undefined) ?? null;
}

export function setCachedValue<T>(key: string, value: T): void {
  values.set(key, value);
}
