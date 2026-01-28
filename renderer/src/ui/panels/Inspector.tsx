//vexa-electron/renderer/src/ui/panels/Inspector.tsx
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";

export function Inspector(props: { active?: boolean; onActivate?: () => void }) {
  const ui = useUiState();
  const vs: any = ui.visualState;
  const inspection = vs?.inspection;
  const rp = vs?.renamePreview;
  const activePath: string | null = inspection?.node?.path ?? vs?.selection?.path ?? null;
  const tree: any[] | null = (ui as any).tree ?? null;

  const findLocForPath = (path: string): { start?: { offset?: number }; end?: { offset?: number } } | null => {
    if (!tree) return null;
    const stack = [...tree];
    while (stack.length) {
      const n: any = stack.pop();
      if (!n) continue;
      if (n.path === path) return n.loc ?? null;
      if (n.children) stack.push(...n.children);
    }
    return null;
  };

  // Preferimos el loc del nodo inspeccionado, luego renamePreview, y por último el loc del árbol (path) como fallback.
  const loc =
    inspection?.node?.loc ??
    rp?.declaredAt?.loc ??
    (activePath ? findLocForPath(activePath) : null) ??
    null;

  const offsetVal = (v: any): number | null => {
    if (v == null) return null;
    if (typeof v === "number") return v;
    if (typeof v.offset === "number") return v.offset;
    return null;
  };

  const goTo = () => {
    if (!loc) return;
    const api = getEditorApi();
    if (!api) return;
    const start = offsetVal(loc.start);
    const end = offsetVal(loc.end) ?? start;
    if (start == null || end == null) return;
    api.revealRange(start, end);
  };

  const renderBreadcrumbs = () => {
    if (!activePath) return null;
    const parts = activePath.split(".");
    const segments = parts.map((_, i) => parts.slice(0, i + 1).join("."));
    const api = getEditorApi();
    return (
      <div style={{ lineHeight: 1.4 }}>
        <div style={{ fontWeight: 600, color: "#374151", marginBottom: 4 }}>Breadcrumb</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {segments.map((p, idx) => {
            const nodeLoc = findLocForPath(p);
            const label = parts[idx];
            const clickable = !!(api && nodeLoc?.start?.offset != null);
            return (
              <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {idx > 0 && <span style={{ color: "#9ca3af" }}>›</span>}
                <span
                  style={{
                    padding: "2px 6px",
                    borderRadius: 999,
                    background: clickable ? "#e0f2fe" : "#e5e7eb",
                    color: "#111827",
                    cursor: clickable ? "pointer" : "default",
                  }}
                  onClick={() => {
                    if (!clickable || !api || !nodeLoc) return;
                    const start = offsetVal(nodeLoc.start);
                    const end = offsetVal(nodeLoc.end) ?? start;
                    if (start == null || end == null) return;
                    api.revealRange(start, end);
                  }}
                  title={p}
                >
                  {label}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        padding: "10px",
        borderBottom: "1px solid #e5e7eb",
        background: props.active ? "#eef2ff" : "#fff",
      }}
      onMouseEnter={props.onActivate}
    >
      <div style={{ fontWeight: 700, marginBottom: 6, fontSize: 13 }}>Inspector</div>
      {!vs && <div style={{ color: "#6b7280" }}>Mové el cursor para inspeccionar un nodo</div>}
      {vs && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12, color: "#111827" }}>
          {renderBreadcrumbs()}
          <div style={{ lineHeight: 1.4 }}>
            <div style={{ fontWeight: 600, color: "#374151" }}>Nodo</div>
            <div>Tipo: {inspection?.node?.type ?? "?"}</div>
            {inspection?.node?.kind && <div>Kind: {inspection.node.kind}</div>}
            {loc && (
              <div style={{ color: "#6b7280" }}>
                Offset: {offsetVal(loc.start) ?? "?"} → {offsetVal(loc.end) ?? "?"}
              </div>
            )}
          </div>

          <div style={{ lineHeight: 1.4 }}>
            <div style={{ fontWeight: 600, color: "#374151" }}>Scope</div>
            <div>Id: {inspection?.scope?.scope?.id ?? "?"}</div>
            {inspection?.scope?.ownerPath && <div>Owner: {inspection.scope.ownerPath}</div>}
          </div>

          <div style={{ lineHeight: 1.4 }}>
            <div style={{ fontWeight: 600, color: "#374151" }}>Rename</div>
            {rp ? (
              <div>
                <div>Símbolo: {rp.symbolName}</div>
                <div>Refs: {rp.references?.length ?? 0}</div>
              </div>
            ) : (
              <div style={{ color: "#6b7280" }}>Sin preview</div>
            )}
          </div>

          {loc && (
            <button
              style={{
                padding: "6px 8px",
                borderRadius: 4,
                border: "1px solid #d1d5db",
                background: "#f3f4f6",
                cursor: "pointer",
                width: "fit-content",
              }}
              onClick={goTo}
            >
              Ir al nodo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
