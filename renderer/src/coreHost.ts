//vexa-electron/renderer/src/coreHost.ts
import { CoreHost } from "vexa-core-host";

let version = 1;

export const core = new CoreHost({
  publishDiagnostics: () => {},
  getTextForUri: () => null,
  log: (msg) => console.log(msg),
});

export function nextVersion() {
  version += 1;
  return version;
}

export const VIRTUAL_URI = "virtual://document";
