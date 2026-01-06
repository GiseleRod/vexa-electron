//vexa-electron/renderer/src/ui/panels/TreeView.tsx
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";
import { useState } from "react";

type TreeNode = {
  path: string;
  label: string;
  children?: TreeNode[];
  loc?: { start?: { offset?: number }; end?: { offset?: number } };
};

export function TreeViewPanel() {
  const ui = useUiState();
  const tree = ui.tree as TreeNode[] | null;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const selRange = ui.visualState?.selection?.range;
  const api = getEditorApi();

  const isActive = (n: TreeNode) => {
    if (!selRange || n.loc?.start?.offset == null) return false;
    const start = n.loc.start.offset;
    const end = n.loc?.end?.offset ?? start;
    return !(selRange.end < start || selRange.start > end);
  };

  const toggle = (path: string) => {
    setOpen((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const renderNode = (n: TreeNode, depth: number) => {
    const hasChildren = n.children && n.children.length > 0;
    const expanded = !!open[n.path];
    const jump = () => {
      if (!api) {
        console.debug("[vexa][tree] jump sin api", n.path);
        return;
      }
      const start = n.loc?.start?.offset ?? null;
      const end = n.loc?.end?.offset ?? start ?? null;
      // Evita saltos redundantes si ya está seleccionado.
      if (start != null && end != null) {
        if (isActive(n)) return;
        api.revealRange(start, end);
      } else {
        console.debug("[vexa][tree] sin loc", n.path);
      }
    };

    const active = isActive(n);
    return (
      <div key={n.path} style={{ marginLeft: depth * 12, padding: "2px 0" }}>
        <span
          style={{ cursor: hasChildren ? "pointer" : "default", marginRight: 4 }}
          onClick={() => hasChildren && toggle(n.path)}
        >
          {hasChildren ? (expanded ? "▾" : "▸") : "•"}
        </span>
        <span
          style={{
            cursor: "pointer",
            background: active ? "#eef2ff" : "transparent",
            borderRadius: 4,
            padding: "2px 4px",
          }}
          onClick={jump}
        >
          {n.label ?? n.path}
        </span>
        {hasChildren && expanded && (
          <div>
            {n.children!.map((c) => renderNode(c, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ padding: "8px", overflow: "auto", flex: 1 }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Tree</div>
      {!tree || tree.length === 0 ? (
        <div style={{ color: "#6b7280" }}>Sin árbol</div>
      ) : (
        tree.map((n) => renderNode(n, 0))
      )}
    </div>
  );
}
