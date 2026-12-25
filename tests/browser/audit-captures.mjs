import { mkdir, mkdtemp } from "node:fs/promises";
import path from "node:path";

// Only the selected audit mode reaches the worker. Never inherit an output path.
export async function createCaptureDirectory(root, env) {
  const mode = env.CLICKMENU_M03 === "1" ? "m03" :
    env.CLICKMENU_WORKFLOWS === "1" ? "workflows" :
    env.CLICKMENU_G1_AUDIT === "1" ? "g1" :
    env.CLICKMENU_G5 === "heading" ? "g5-heading" :
    env.CLICKMENU_G2 ? `g2-${env.CLICKMENU_G2}` :
    env.CLICKMENU_G3 ? `g3-${env.CLICKMENU_G3}` :
    `g4-${env.CLICKMENU_G4}`;
  if (!["m03", "workflows", "g1", "g2-before", "g2-after", "g2-matrix", "g3-journey", "g3-display", "g3-matrix", "g4-after", "g5-heading"].includes(mode))
    return;

  const parent = path.join(root, "audit-captures");
  await mkdir(parent, { recursive: true });
  return mkdtemp(path.join(parent, mode + "-"));
}

export function capturePath(name) {
  const directory = process.env.CLICKMENU_CAPTURE_DIR;
  if (!directory || !path.isAbsolute(directory) || !/^[a-z0-9_-]+$/i.test(name))
    throw new Error("Use the checkout runner and a simple audit image name.");
  return path.join(directory, name + ".jpg");
}
