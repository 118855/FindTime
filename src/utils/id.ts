/**
 * UUID generation for React Native.
 * Uses crypto.randomUUID() if available (RN 0.73+ / Hermes),
 * otherwise falls back to a simple RFC4122-compliant generator.
 */
export function generateId(): string {
  // React Native 0.73+ with Hermes supports this natively
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback: RFC4122 v4 UUID without crypto.getRandomValues
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
