//vexa-electron/renderer/src/ui/App.tsx
import { MonacoEditor } from "./MonacoEditor";
import { DiagnosticsPanel } from "./panels/DiagnosticsPanel";
import { Inspector } from "./panels/Inspector";
import { TreeViewPanel } from "./panels/TreeView";
import { useState, useRef, useEffect } from "react";
import { useUiState } from "../core/useUiState";

export function App() {
  const [sidebarWidth, setSidebarWidth] = useState(360);
  const isDragging = useRef(false);
  const [activePanel, setActivePanel] = useState<"diagnostics" | "inspector" | "tree" | null>(null);
  const ui = useUiState();

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      setSidebarWidth((prev) => {
        const next = window.innerWidth - e.clientX;
        return Math.min(Math.max(next, 240), 600);
      });
    };
    const onUp = () => {
      isDragging.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        width: "100vw",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <div style={{ flex: 1, minWidth: 0, borderRight: "1px solid #e5e7eb" }}>
        <MonacoEditor />
      </div>
      <div
        style={{
          width: sidebarWidth,
          minWidth: 240,
          maxWidth: 600,
          display: "flex",
          flexDirection: "column",
          background: "#f9fafb",
          borderLeft: "1px solid #e5e7eb",
        }}
      >
        <div style={{ padding: "6px 10px", borderBottom: "1px solid #e5e7eb", fontSize: 12, color: "#374151" }}>
          Selección:{" "}
          {ui.selectionSource === "editor"
            ? "Editor"
            : ui.selectionSource === "tree"
              ? "Tree"
              : ui.selectionSource === "diagnostic"
                ? "Diagnóstico"
                : ui.selectionSource === "hover"
                  ? "Hover"
                  : "Desconocida"}
        </div>
        <DiagnosticsPanel
          active={activePanel === "diagnostics"}
          onActivate={() => setActivePanel("diagnostics")}
        />
        <Inspector
          active={activePanel === "inspector"}
          onActivate={() => setActivePanel("inspector")}
        />
        <TreeViewPanel
          active={activePanel === "tree"}
          onActivate={() => setActivePanel("tree")}
        />
      </div>
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          isDragging.current = true;
        }}
        style={{
          width: 6,
          cursor: "col-resize",
          background: "transparent",
          position: "absolute",
          top: 0,
          bottom: 0,
          right: sidebarWidth,
          zIndex: 10,
        }}
      />
    </div>
  );
}
