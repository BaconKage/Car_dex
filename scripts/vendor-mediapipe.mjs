// Serve MediaPipe's WASM from our own origin: no third-party CDN sees who is scanning.
import { cp, mkdir } from "node:fs/promises";

const from = "node_modules/@mediapipe/tasks-vision/wasm";
const to = "public/mediapipe";
await mkdir(to, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"]) {
  await cp(`${from}/${f}`, `${to}/${f}`);
}
