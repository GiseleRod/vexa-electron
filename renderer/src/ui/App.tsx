//vexa-electron/renderer/src/ui/App.tsx
import { MonacoEditor } from "./MonacoEditor";
import { DiagnosticsPanel } from "./panels/DiagnosticsPanel";
import { Inspector } from "./panels/Inspector";
import { TreeViewPanel } from "./panels/TreeView";

export function App() {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "3fr 2fr",
        height: "100vh",
        width: "100vw",
      }}
    >
      <div style={{ minWidth: 0, borderRight: "1px solid #e5e7eb" }}>
        <MonacoEditor />
      </div>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <DiagnosticsPanel />
        <Inspector />
        <TreeViewPanel />
      </div>
    </div>
  );
}
