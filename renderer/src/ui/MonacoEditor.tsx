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
  setCursorOffset,
  setSelectionSource,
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
    // Exponer monaco para debugging en DevTools (carga de archivo manual)
    (window as any).monaco = monaco;

    if (!containerRef.current) return;

    const model = monaco.editor.createModel("", "vexa-template");
    let lastDocVersion = 0;
    (window as any).vexaModel = model;
    (window as any).vexaReady = true;
    let lastCursorOffset: number | null = null;
    const editor = monaco.editor.create(containerRef.current, {
      model,
      automaticLayout: true,
      minimap: { enabled: false },
    });

    const normalizeOffset = (pos: any): number | null => {
      if (pos == null) return null;
      if (typeof pos === "number") return pos;
      if (typeof pos === "object" && typeof pos.offset === "number") return pos.offset;
      return null;
    };

    const normalizeDiagnostics = (raw: any[]) => {
      return raw.map((d) => {
        const severity =
          typeof d.severity === "number"
            ? d.severity === 1
              ? "error"
              : d.severity === 2
                ? "warning"
                : "info"
            : (d.severity ?? "other").toString().toLowerCase();

        const start = normalizeOffset((d as any).loc?.start);
        const end = normalizeOffset((d as any).loc?.end);
        let loc: { start?: number; end?: number } | undefined;
        if (start != null && end != null) {
          loc = { start, end };
        }
        if (!loc && d.range) {
          const startPos = model.getOffsetAt(
            new monaco.Position(d.range.start.line + 1, d.range.start.character + 1)
          );
          const endPos = model.getOffsetAt(
            new monaco.Position(d.range.end.line + 1, d.range.end.character + 1)
          );
          loc = { start: startPos, end: endPos };
        }

        return {
          ...d,
          severity,
          loc,
        };
      });
    };

    const updateDiagnostics = (diags: any[]) => {
      const normalized = normalizeDiagnostics(diags);
      const adjustUndefinedSymbol = (d: any) => {
        const match =
          typeof d.message === "string"
            ? /(?:Symbol|Variable) '(.+?)' is not defined/.exec(d.message)
            : null;
        if (!match || !d.loc?.start || !d.loc?.end) return d;
        const symbol = match[1];
        const startPos = model.getPositionAt(d.loc.start);
        const preferredColumn = Math.max(0, startPos.column - 1);

        const findClosestIndex = (text: string, target: number) => {
          const indices: number[] = [];
          let idx = text.indexOf(symbol);
          while (idx >= 0) {
            indices.push(idx);
            idx = text.indexOf(symbol, idx + symbol.length);
          }
          if (!indices.length) return null;
          let best = indices[0];
          let bestDist = Math.abs(best - target);
          for (let i = 1; i < indices.length; i += 1) {
            const candidate = indices[i];
            const dist = Math.abs(candidate - target);
            if (dist < bestDist) {
              best = candidate;
              bestDist = dist;
            }
          }
          return best;
        };

        const pickFromLine = (lineNumber: number) => {
          const lineText = model.getLineContent(lineNumber);
          const idx = findClosestIndex(lineText, preferredColumn);
          if (idx == null) return null;
          const lineStartOffset = model.getOffsetAt(
            new monaco.Position(lineNumber, 1)
          );
          const newStart = lineStartOffset + idx;
          return { start: newStart, end: newStart + symbol.length };
        };

        let range = pickFromLine(startPos.lineNumber);
        if (!range && startPos.lineNumber > 1) {
          range = pickFromLine(startPos.lineNumber - 1);
        }
        if (!range && startPos.lineNumber < model.getLineCount()) {
          range = pickFromLine(startPos.lineNumber + 1);
        }

        if (!range) return d;
        return {
          ...d,
          loc: range,
        };
      };

      const adjusted = normalized.map((d) =>
        d.code === "SEM_UNDEFINED_VARIABLE" ? adjustUndefinedSymbol(d) : d
      );

      const markers = adjusted
        .filter((d) => d.loc?.start != null && d.loc?.end != null)
        .map((d) => {
          const start = model.getPositionAt(d.loc!.start!);
          const end = model.getPositionAt(d.loc!.end!);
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
      setDiagnostics(adjusted);
      setDiagnosticsCount(adjusted.length);
    };

    core.updateDeps({
      publishDiagnostics: (uri: string, diags: any[]) => {
        updateDiagnostics(diags);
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
      lastDocVersion = snapshot.document.version;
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
        setCursorOffset(lastCursorOffset);
        setSelectionSource("editor");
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
        setCursorOffset(offset);
        setSelectionSource("tree");
        core.onCursorMoved(offset);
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
        setCursorOffset(start);
        setSelectionSource("tree");
        core.onCursorMoved(start);
        editor.focus();
      },
      offsetToPosition: (offset: number) => {
        const pos = model.getPositionAt(offset);
        return { line: pos.lineNumber, column: pos.column };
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
