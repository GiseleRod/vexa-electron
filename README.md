# vexa-electron

Host Electron mínimo para VEXA. Usa el mismo core que VS Code (via `vexa-core-host`) y renderiza Monaco en el renderer con React/Vite.

## Estructura
- `main/`: proceso principal de Electron (crea `BrowserWindow`, sin lógica de VEXA).
- `renderer/`: React + Monaco; CoreHost vive aquí.
  - `core/`: store (`coreState`), hook (`useUiState`), adapter del editor (`editorApi`), coreHost wiring.
  - `ui/`: `MonacoEditor` + paneles (Tree/Inspector/Diagnostics) que leen `useUiState`.

## Scripts
```bash
npm install
npm run dev       # Vite (web) para desarrollo rápido
npm run electron  # Levanta Electron con la build de Vite
npm run build     # Build de Vite (renderer)
```

## Notas de uso
- Documento único con URI `virtual://document`.
- F2 rename usa el core (RenameResult multi-file); hover/diagnostics igual que en el LS.
- Navegación desde paneles se hace vía `editorApi` (no se llama al core desde la UI).

## Pendientes conocidos
- El prompt de rename en Electron debería reemplazarse por un input propio (no usar `window.prompt` en sandbox).
- CSP de Electron en dev muestra warning; desaparece al empaquetar con una CSP segura.
