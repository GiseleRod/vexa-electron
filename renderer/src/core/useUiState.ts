//vexa-electron/renderer/src/core/useUiState.ts
import { useSyncExternalStore } from "react";
import { getState, subscribe, type UiState } from "./coreState";

export function useUiState(): UiState {
  return useSyncExternalStore(subscribe, getState, getState);
}
