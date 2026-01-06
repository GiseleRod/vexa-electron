//vexa-electron/renderer/src/ui/MonacoEditor.tsx
import * as monaco from "monaco-editor";
// Workers para Monaco en Vite/Electron (evita fallback en hilo principal)
// Solo necesitamos el worker genérico.
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import { useEffect, useRef } from "react";
import "monaco-editor/min/vs/editor/editor.main.css";
import { core, nextVersion, VIRTUAL_URI } from "../coreHost";
import { resolveHoverToLsp } from "vexa-ide/dist/lsp/hoverBridge.js";
import { renameResultToWorkspaceEdit } from "vexa-ide/dist/lsp/renameBridge.js";
import { analyzeDocument } from "vexa-ide/dist/analysis/analizeDocument.js";
import {
  setDiagnosticsCount,
  setDiagnostics,
  setDocMeta,
  setVisualState,
  resetState as resetUiState,
  setTree,
} from "../core/coreState";
import { setEditorApi } from "../core/editorApi";

function promptRename(defaultValue: string): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.background = "rgba(0,0,0,0.35)";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.zIndex = "9999";

    const panel = document.createElement("div");
    panel.style.background = "#0b1221";
    panel.style.color = "#e8edf7";
    panel.style.border = "1px solid #1f2a44";
    panel.style.borderRadius = "6px";
    panel.style.padding = "12px";
    panel.style.minWidth = "260px";
    panel.style.boxShadow = "0 10px 40px rgba(0,0,0,0.45)";

    const title = document.createElement("div");
    title.textContent = "Rename to:";
    title.style.marginBottom = "8px";
    title.style.fontSize = "14px";
    title.style.fontWeight = "600";

    const input = document.createElement("input");
    input.type = "text";
    input.value = defaultValue;
    input.style.width = "100%";
    input.style.padding = "6px 8px";
    input.style.background = "#0f172a";
    input.style.color = "#e8edf7";
    input.style.border = "1px solid #1f2a44";
    input.style.borderRadius = "4px";
    input.style.fontSize = "13px";

    const actions = document.createElement("div");
    actions.style.marginTop = "10px";
    actions.style.display = "flex";
    actions.style.gap = "8px";
    actions.style.justifyContent = "flex-end";

    const ok = document.createElement("button");
    ok.textContent = "OK";
    ok.style.padding = "6px 10px";
    ok.style.background = "#2563eb";
    ok.style.color = "#fff";
    ok.style.border = "none";
    ok.style.borderRadius = "4px";
    ok.style.cursor = "pointer";

    const cancel = document.createElement("button");
    cancel.textContent = "Cancelar";
    cancel.style.padding = "6px 10px";
    cancel.style.background = "#1f2937";
    cancel.style.color = "#e5e7eb";
    cancel.style.border = "1px solid #374151";
    cancel.style.borderRadius = "4px";
    cancel.style.cursor = "pointer";

    const cleanup = (result: string | null) => {
      document.body.removeChild(overlay);
      resolve(result);
    };

    ok.onclick = (ev) => {
      ev.preventDefault();
      cleanup(input.value.trim() || defaultValue || null);
    };
    cancel.onclick = (ev) => {
      ev.preventDefault();
      cleanup(null);
    };

    input.onkeydown = (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        cleanup(input.value.trim() || defaultValue || null);
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        cleanup(null);
      }
    };

    actions.appendChild(cancel);
    actions.appendChild(ok);
    panel.appendChild(title);
    panel.appendChild(input);
    panel.appendChild(actions);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    input.focus();
    input.select();
  });
}

export function MonacoEditor() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!(window as any).MonacoEnvironment) {
      (window as any).MonacoEnvironment = {
        getWorker: () => new EditorWorker(),
      };
    }

    if (!containerRef.current) return;

    const model = monaco.editor.createModel("", "vexa-template");
    let lastCursorOffset: number | null = null;
    const editor = monaco.editor.create(containerRef.current, {
      model,
      automaticLayout: true,
      minimap: { enabled: false },
    });

    const updateDiagnostics = (diags: any[]) => {
      const markers = diags
        .filter((d) => d.loc?.start != null && d.loc?.end != null)
        .map((d) => {
          const start = model.getPositionAt(d.loc.start);
          const end = model.getPositionAt(d.loc.end);
          return {
            severity:
              d.severity === "error"
                ? monaco.MarkerSeverity.Error
                : d.severity === "warning"
                  ? monaco.MarkerSeverity.Warning
                  : monaco.MarkerSeverity.Info,
            message: d.message,
            startLineNumber: start.lineNumber,
            startColumn: start.column,
            endLineNumber: end.lineNumber,
            endColumn: end.column,
            source: "vexa",
            code: d.code,
          };
        });
      monaco.editor.setModelMarkers(model, "vexa", markers);
    };

    core.updateDeps({
      publishDiagnostics: (uri: string, diags: any[]) => {
        updateDiagnostics(diags);
        setDiagnostics(diags);
      },
      getTextForUri: () => model.getValue(),
      log: (msg: string) => console.log(msg),
      onVisualState: (state) => {
        setVisualState(state);
        const rp: any = state?.renamePreview;
        const scopeId = (state as any)?.inspection?.scope?.scope?.id ?? null;
        if (!state) {
          console.log("[vexa] UI visualState: null");
          return;
        }
        if (rp?.symbolName) {
          console.log(
            `[vexa] UI visualState renamePreview: ${rp.symbolName} refs=${rp.references?.length ?? 0} scope=${scopeId}`
          );
        } else {
          console.log(
            `[vexa] UI visualState: ok (sin renamePreview) scope=${scopeId ?? "none"}`
          );
        }
      },
      onTree: (tree) => setTree(tree),
    });

    const emitSnapshot = () => {
      const snapshot = analyzeDocument({
        uri: VIRTUAL_URI,
        text: model.getValue(),
        version: nextVersion(),
        languageId: "vexa-template",
      } as any);
      setDocMeta({ uri: VIRTUAL_URI, version: snapshot.document.version });
      core.onDocumentChanged(snapshot as any);
      if (lastCursorOffset != null) {
        core.onCursorMoved(lastCursorOffset);
      }
    };

    emitSnapshot();

    const contentDisposer = model.onDidChangeContent(() => {
      emitSnapshot();
    });

    const cursorDisposer = editor.onDidChangeCursorPosition(
      (e: monaco.editor.ICursorPositionChangedEvent) => {
        lastCursorOffset = model.getOffsetAt(e.position);
        core.onCursorMoved(lastCursorOffset);
      }
    );

    // Hover provider
    monaco.languages.registerHoverProvider("vexa-template", {
      provideHover: (_model, position) => {
        // no emitir cursorMoved aquí; solo leer el último estado
        const state = core.getLastVisualState();
        if (!state) return null;
        const hover = resolveHoverToLsp(state, core.getDiagnostics(), () => model.getValue());
        if (!hover) return null;
        return {
          range: hover.range && new monaco.Range(
            hover.range.start.line + 1,
            hover.range.start.character + 1,
            hover.range.end.line + 1,
            hover.range.end.character + 1
          ),
          contents: [{ value: hover.contents.value }],
        };
      },
    });


    // Rename command (F2)
    const askRename = (): Promise<string | null> => {
      return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.style.position = "fixed";
        overlay.style.inset = "0";
        overlay.style.background = "rgba(0,0,0,0.35)";
        overlay.style.display = "flex";
        overlay.style.alignItems = "center";
        overlay.style.justifyContent = "center";
        overlay.style.zIndex = "9999";

        const box = document.createElement("div");
        box.style.background = "#0b1221";
        box.style.border = "1px solid #1f2a44";
        box.style.borderRadius = "6px";
        box.style.padding = "12px";
        box.style.minWidth = "240px";
        box.style.boxShadow = "0 10px 30px rgba(0,0,0,0.4)";
        box.style.color = "#e2e8f0";
        box.style.fontFamily = "monospace";
        box.style.fontSize = "13px";

        const label = document.createElement("div");
        label.textContent = "Rename to:";
        label.style.marginBottom = "8px";

        const input = document.createElement("input");
        input.type = "text";
        input.style.width = "100%";
        input.style.padding = "6px 8px";
        input.style.background = "#111827";
        input.style.color = "#e2e8f0";
        input.style.border = "1px solid #1f2a44";
        input.style.borderRadius = "4px";
        input.autofocus = true;

        const actions = document.createElement("div");
        actions.style.marginTop = "10px";
        actions.style.display = "flex";
        actions.style.gap = "8px";
        actions.style.justifyContent = "flex-end";

        const ok = document.createElement("button");
        ok.textContent = "Aceptar";
        ok.style.padding = "6px 10px";
        ok.style.background = "#2563eb";
        ok.style.color = "white";
        ok.style.border = "none";
        ok.style.borderRadius = "4px";
        ok.style.cursor = "pointer";

        const cancel = document.createElement("button");
        cancel.textContent = "Cancelar";
        cancel.style.padding = "6px 10px";
        cancel.style.background = "#1f2937";
        cancel.style.color = "#e5e7eb";
        cancel.style.border = "1px solid #374151";
        cancel.style.borderRadius = "4px";
        cancel.style.cursor = "pointer";

        const cleanup = (value: string | null) => {
          document.body.removeChild(overlay);
          resolve(value);
        };

        ok.onclick = () => cleanup(input.value || null);
        cancel.onclick = () => cleanup(null);
        overlay.onclick = (ev) => {
          if (ev.target === overlay) cleanup(null);
        };
        input.onkeydown = (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            cleanup(input.value || null);
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            cleanup(null);
          }
        };

        actions.appendChild(cancel);
        actions.appendChild(ok);
        box.appendChild(label);
        box.appendChild(input);
        box.appendChild(actions);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        input.focus();
      });
    };

    editor.addCommand(monaco.KeyCode.F2, () => {
      const pos = editor.getPosition();
      if (!pos) return;
      const state = core.onCursorMoved(model.getOffsetAt(pos));
      if (!state) return;

      askRename().then((newName) => {
        if (!newName) return;
        const result = core.runRename(newName);
        if (!result) return;

        const workspace = renameResultToWorkspaceEdit(result, () => model.getValue());
        const edits = workspace.changes?.[VIRTUAL_URI] ?? [];

        editor.executeEdits(
          "vexa-rename",
          edits.map((e) => ({
            range: new monaco.Range(
              e.range.start.line + 1,
              e.range.start.character + 1,
              e.range.end.line + 1,
              e.range.end.character + 1
            ),
            text: e.newText,
            forceMoveMarkers: true,
          }))
        );
      });
    });

    setEditorApi({
      revealOffset: (offset: number) => {
        const pos = model.getPositionAt(offset);
        editor.revealPositionInCenter(pos);
        editor.setPosition(pos);
        editor.focus();
      },
      revealRange: (start: number, end: number) => {
        const startPos = model.getPositionAt(start);
        const endPos = model.getPositionAt(end);
        const range = new monaco.Range(
          startPos.lineNumber,
          startPos.column,
          endPos.lineNumber,
          endPos.column
        );
        editor.revealRangeInCenter(range);
        editor.setSelection(range);
        editor.focus();
      },
      focus: () => editor.focus(),
    });

    return () => {
      contentDisposer.dispose();
      cursorDisposer.dispose();
      editor.dispose();
      model.dispose();
      setEditorApi(null);
      resetUiState();
      core.reset();
    };
  }, []);

  return <div ref={containerRef} style={{ height: "100%", width: "100%" }} />;
}
