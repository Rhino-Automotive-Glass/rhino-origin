import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false while rendering on the server and during hydration, true after.
 * For portals into document.body and other browser-only values, without
 * setting state in an effect.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
