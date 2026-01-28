//vexa-electron/renderer/src/ui/panels/TreeView.tsx
import { useUiState } from "../../core/useUiState";
import { getEditorApi } from "../../core/editorApi";
import { setSelectionSource } from "../../core/coreState";
import { useEffect, useMemo, useRef, useState } from "react";

type TreeNode = {
  path: string;
  label: string;
  type?: string;
  children?: TreeNode[];
  loc?: { start?: { offset?: number }; end?: { offset?: number } };
};

const iconFor = (type?: string) => {
  switch (type) {
    case "each":
      return "🔁";
    case "if":
      return "🔀";
    case "with":
      return "📦";
    case "element":
      return "🔖";
    case "expression":
      return "🧮";
    case "text":
      return "✏️";
    default:
      return "•";
  }
};

export function TreeViewPanel(props: { active?: boolean; onActivate?: () => void }) {
  const ui = useUiState();
  const tree = ui.tree as TreeNode[] | null;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const activePath =
    ui.visualState?.inspection?.node?.path ??
    ui.visualState?.selection?.path ??
    null;
  const selRange = ui.visualState?.selection?.range;
  const api = getEditorApi();
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const isActive = (n: TreeNode) => {
    if (!selRange || n.loc?.start?.offset == null) return false;
    const start = n.loc.start.offset;
    const end = n.loc?.end?.offset ?? start;
    return !(selRange.end < start || selRange.start > end);
  };

  const toggle = (path: string) => {
    setOpen((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  // Expande automáticamente el path activo.
  useEffect(() => {
    if (!activePath) return;
    const parts = activePath.split(".");
    const ancestors: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      ancestors.push(parts.slice(0, i + 1).join("."));
    }
    setOpen((prev) => {
      const next = { ...prev };
      ancestors.forEach((p) => (next[p] = true));
      return next;
    });
  }, [activePath]);

  // Scroll suave al nodo activo.
  useEffect(() => {
    if (!activePath) return;
    const el = nodeRefs.current[activePath];
    if (el) {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activePath]);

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
        setSelectionSource("tree");
        api.revealRange(start, end);
      } else {
        console.debug("[vexa][tree] sin loc", n.path);
      }
    };

    const active = isActive(n);
    return (
      <div
        key={n.path}
        ref={(el) => {
          if (el) nodeRefs.current[n.path] = el;
        }}
        style={{ marginLeft: depth * 12, padding: "2px 0" }}
      >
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
          onMouseEnter={props.onActivate}
        >
          {iconFor(n.type)} {n.label ?? n.path}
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
    <div
      style={{
        padding: "8px",
        overflow: "auto",
        flex: 1,
        background: props.active ? "#eef2ff" : "#fff",
      }}
      onMouseEnter={props.onActivate}
    >
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Árbol</div>
      {!tree || tree.length === 0 ? (
        <div style={{ color: "#6b7280" }}>No hay nodos aún — empezá a tipear</div>
      ) : (
        tree.map((n) => renderNode(n, 0))
      )}
    </div>
  );
}
