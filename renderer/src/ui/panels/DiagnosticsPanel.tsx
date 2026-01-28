//vexa-electron/renderer/src/ui/panels/DiagnosticPanels.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";
import { setSelectionSource } from "../../core/coreState";

export function DiagnosticsPanel(props: { active?: boolean; onActivate?: () => void }) {
  const ui = useUiState();
  const [manualActive, setManualActive] = useState<string | null>(null);
  const diags = ui.diagnostics;
  const cursorOffset = ui.cursorOffset;
  const selectionPath = ui.visualState?.selection?.path ?? null;
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeRange =
    ui.visualState?.selection?.range ??
    ui.visualState?.inspection?.node?.loc ??
    ui.visualState?.highlights?.hover?.range ??
    ui.visualState?.highlights?.preview?.range ??
    ui.visualState?.highlights?.secondary?.range ??
    null;
  const api = getEditorApi();

  // Si cambia la selección/rango activo, liberamos el highlight manual para que siga el cursor.
  useEffect(() => {
    setManualActive(null);
  }, [activeRange?.start, activeRange?.end, selectionPath]);

  const diagKey = (d: any) => {
    const start = d.loc?.start ?? "x";
    const end = d.loc?.end ?? "x";
    const owner = d.ownerPath ?? "";
    return `diag-${d.code}-${start}-${end}-${owner}`;
  };

  const activeDiag = useMemo(() => {
    const all = diags as any[];
    // Prioridad: cursor en rango → selección/hover → ownerPath.
    const byCursor = all.find((d) => {
      const start = d.loc?.start ?? null;
      const end = d.loc?.end ?? start;
      return (
        cursorOffset != null &&
        start != null &&
        end != null &&
        cursorOffset >= start &&
        cursorOffset <= end
      );
    });
    if (byCursor) return byCursor;

    const byRange = all.find((d) => {
      if (!activeRange?.start && !activeRange?.end) return false;
      const start = d.loc?.start ?? null;
      const end = d.loc?.end ?? start;
      if (start == null || end == null) return false;
      if (activeRange?.start == null || activeRange?.end == null) return false;
      return !(activeRange.end < start || activeRange.start > end);
    });
    if (byRange) return byRange;

    const byOwnerPath = all.find(
      (d) => selectionPath && d.ownerPath && selectionPath.startsWith(d.ownerPath)
    );
    return byOwnerPath ?? null;
  }, [diags, cursorOffset, activeRange?.start, activeRange?.end, selectionPath]);

  // Si hay un diagnóstico activo (cursor/rango), auto-scroll a ese item.
  useEffect(() => {
    if (!activeDiag) return;
    const key = diagKey(activeDiag);
    const el = itemRefs.current[key];
    if (el) {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeDiag]);

  const isActive = (loc?: { start?: number; end?: number }) => {
    if (loc?.start == null) return false;
    const end = loc.end ?? loc.start;
    // Intersección con rango activo (selection/inspection/hover).
    if (activeRange?.start != null && activeRange?.end != null) {
      if (!(activeRange.end < loc.start || activeRange.start > end)) return true;
    }
    // Cursor dentro del rango.
    if (cursorOffset != null) {
      if (cursorOffset >= loc.start && cursorOffset <= end) return true;
    }
    return false;
  };

   const grouped = useMemo(() => {
    const groups: Record<string, any[]> = { error: [], warning: [], info: [], other: [] };
    diags.forEach((d: any) => {
      if (d.severity === "error") groups.error.push(d);
      else if (d.severity === "warning") groups.warning.push(d);
      else if (d.severity === "info") groups.info.push(d);
      else groups.other.push(d);
    });
    return [
      { key: "error", label: "❌ Errores", color: "#b91c1c", list: groups.error },
      { key: "warning", label: "⚠️ Advertencias", color: "#b45309", list: groups.warning },
      { key: "info", label: "ℹ️ Info", color: "#1d4ed8", list: groups.info },
      { key: "other", label: "Otros", color: "#111827", list: groups.other },
    ].filter((g) => g.list.length > 0);
  }, [diags]);

  const formatLoc = (loc?: { start?: number; end?: number }) => {
    if (!loc?.start) return "";
    const api = getEditorApi();
    if (api?.offsetToPosition) {
      const startPos = api.offsetToPosition(loc.start);
      const endPos = api.offsetToPosition(loc.end ?? loc.start);
      return `L${startPos.line}:${startPos.column} → L${endPos.line}:${endPos.column}`;
    }
    return `@ ${loc.start}-${loc.end ?? loc.start}`;
  };

  return (
    <div
      style={{
        padding: "8px",
        borderBottom: "1px solid #e5e7eb",
        background: props.active ? "#eef2ff" : "#fff",
        maxHeight: 260,
        overflowY: "auto",
      }}
      onMouseEnter={props.onActivate}
    >
      <div style={{ fontWeight: 600, marginBottom: 6 }}>
        Diagnósticos ({ui.diagnosticsCount})
      </div>
      {diags.length === 0 && <div style={{ color: "#6b7280" }}>Todo en orden ✨</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {grouped.map((group) => (
          <div key={group.key}>
            <div style={{ fontWeight: 600, color: group.color, marginBottom: 4 }}>
              {group.label} ({group.list.length})
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {group.list.map((d: any, idx: number) => {
                const cls = group.color;
                const key = diagKey(d);
                const manuallyActive = manualActive === key;
                const pathActive =
                  !!selectionPath && !!d.ownerPath && selectionPath.startsWith(d.ownerPath);
                const active = manuallyActive || isActive(d.loc) || pathActive;
                const sevLabel =
                  typeof d.severity === "string"
                    ? d.severity.toUpperCase()
                    : String(d.severity ?? "OTHER").toUpperCase();
                return (
                  <div
                    key={key}
                    ref={(el) => {
                      itemRefs.current[key] = el;
                    }}
                    style={{
                      padding: "4px 6px",
                      border: "1px solid #e5e7eb",
                      borderRadius: 4,
                      cursor: d.loc && api ? "pointer" : "default",
                      color: cls,
                      background: active ? "#eef2ff" : "white",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                    onMouseEnter={() => setManualActive(key)}
                    onMouseLeave={() => {
                      if (manualActive === key) setManualActive(null);
                    }}
                    onClick={() => {
                      const willActivate = manualActive !== key;
                      setManualActive(willActivate ? key : null);
                      if (!d.loc || !api) return;
                      setSelectionSource("diagnostic");
                      const end = d.loc.end ?? d.loc.start;
                      api.revealRange(d.loc.start, end);
                    }}
                  >
                    <span style={{ minWidth: 18, textAlign: "center" }}>{group.label.split(" ")[0]}</span>
                    <span
                      style={{
                        padding: "2px 6px",
                        borderRadius: 999,
                        background: `${group.color}22`,
                        color: cls,
                        fontSize: 12,
                        textTransform: "uppercase",
                      }}
                    >
                      {sevLabel}
                    </span>
                    <span style={{ flex: 1 }}>{d.message}</span>
                    {d.loc && (
                      <span style={{ color: "#6b7280", marginLeft: 6, fontSize: 12 }}>
                        {formatLoc(d.loc)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
