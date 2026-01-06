//vexa-electron/renderer/src/core/coreState.ts
// Estado mínimo compartido en el renderer (sin librerías externas).
// No interpreta el VisualState; solo lo almacena para que la UI lo lea.

import type { VisualState } from "vexa-core-host";

export interface UiState {
  uri: string;
  version: number;
  visualState: VisualState | null;
  diagnosticsCount: number;
  diagnostics: any[];
  tree: any | null;
}

type Listener = (state: UiState) => void;

let state: UiState = {
  uri: "virtual://document",
  version: 0,
  visualState: null,
  diagnosticsCount: 0,
  diagnostics: [],
  tree: null,
};

const listeners = new Set<Listener>();

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

export function getState(): UiState {
  return state;
}

export function setDocMeta(meta: { uri?: string; version?: number }) {
  state = {
    ...state,
    uri: meta.uri ?? state.uri,
    version: meta.version ?? state.version,
  };
  emit();
}

export function setVisualState(visual: VisualState | null) {
  state = { ...state, visualState: visual };
  emit();
}

export function setDiagnosticsCount(count: number) {
  state = { ...state, diagnosticsCount: count };
  emit();
}

export function setDiagnostics(diags: any[]) {
  state = { ...state, diagnostics: diags, diagnosticsCount: diags.length };
  emit();
}

export function setTree(tree: any | null) {
  state = { ...state, tree };
  emit();
}

// Útil para tests/reset en HMR.
export function resetState() {
  state = {
    uri: "virtual://document",
    version: 0,
    visualState: null,
    diagnosticsCount: 0,
    diagnostics: [],
    tree: null,
  };
  emit();
}
