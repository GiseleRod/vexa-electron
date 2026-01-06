//vexa-electron/renderer/src/ui/panels/Inspector.tsx
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";

export function Inspector() {
  const ui = useUiState();
  const vs: any = ui.visualState;
  const inspection = vs?.inspection;
  const rp = vs?.renamePreview;
  const loc = inspection?.node?.loc ?? rp?.declaredAt?.loc ?? null;

  const goTo = () => {
    if (!loc) return;
    const api = getEditorApi();
    if (!api) return;
    api.revealRange(loc.start.offset ?? 0, loc.end.offset ?? loc.start.offset ?? 0);
  };

  return (
    <div style={{ padding: "8px", borderBottom: "1px solid #e5e7eb" }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Inspector</div>
      {!vs && <div style={{ color: "#6b7280" }}>Sin selección</div>}
      {vs && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
          <div>
            <strong>Nodo:</strong> {inspection?.node?.type ?? "?"}
          </div>
          <div>
            <strong>Scope:</strong> {inspection?.scope?.scope?.id ?? "?"}
          </div>
          {rp && (
            <div>
              <strong>Rename:</strong> {rp.symbolName} (refs {rp.references?.length ?? 0})
            </div>
          )}
          {loc && (
            <button style={{ marginTop: 6 }} onClick={goTo}>
              Ir al nodo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
