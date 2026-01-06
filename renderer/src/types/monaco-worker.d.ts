//vexa-electron/renderer/src/types/monaco-worker.ts
declare module "monaco-editor/esm/vs/editor/editor.worker?worker" {
  const workerFactory: new () => Worker;
  export default workerFactory;
}
