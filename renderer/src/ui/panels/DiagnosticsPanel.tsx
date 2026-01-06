//vexa-electron/renderer/src/ui/panels/DiagnosticPanels.tsx
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";

export function DiagnosticsPanel() {
  const ui = useUiState();
  const diags = ui.diagnostics;
  const selRange = ui.visualState?.selection?.range;
  const api = getEditorApi();

  const isActive = (loc?: { start?: number; end?: number }) => {
    if (loc?.start == null || selRange?.start == null || selRange?.end == null) return false;
    const end = loc.end ?? loc.start;
    return !(selRange.end < loc.start || selRange.start > end);
  };
  const isVisible = (loc?: { start?: number; end?: number }) => isActive(loc);

  return (
    <div style={{ padding: "8px", borderBottom: "1px solid #e5e7eb" }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>
        Diagnostics ({ui.diagnosticsCount})
      </div>
      {diags.length === 0 && <div style={{ color: "#6b7280" }}>No diagnostics</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {diags.map((d: any, idx: number) => {
          const cls =
            d.severity === "error"
              ? "#b91c1c"
              : d.severity === "warning"
              ? "#b45309"
              : "#1d4ed8";
          return (
            <div
              key={idx}
              style={{
                padding: "4px 6px",
                border: "1px solid #e5e7eb",
                borderRadius: 4,
                cursor: d.loc && api ? "pointer" : "default",
                color: cls,
                background: isActive(d.loc) ? "#eef2ff" : "white",
              }}
              onClick={() => {
                if (!d.loc || !api) {
                  console.debug("[vexa][diag] click sin jump", { hasLoc: !!d.loc, hasApi: !!api });
                  return;
                }
                // Evita jumps redundantes si ya está resaltado.
                if (isVisible(d.loc)) return;
                api.revealRange(d.loc.start, d.loc.end ?? d.loc.start);
              }}
            >
              <div style={{ fontWeight: 600 }}>{d.code ?? "diagnostic"}</div>
              <div style={{ color: "#111827" }}>{d.message}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
