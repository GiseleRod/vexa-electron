//vexa-electron/renderer/src/core/getEditorApi.ts
// API mínimo del editor para navegación desde la UI (sin tocar core).
import * as monaco from "monaco-editor";

type EditorApi = {
  revealOffset(offset: number): void;
  revealRange(start: number, end: number): void;
  offsetToPosition?(offset: number): { line: number; column: number };
  focus(): void;
};

let api: EditorApi | null = null;

export function setEditorApi(next: EditorApi | null) {
  api = next;
}

export function getEditorApi(): EditorApi | null {
  return api;
}
