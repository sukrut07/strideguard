import { createHash } from "node:crypto";
import { cp, mkdir, writeFile } from "node:fs/promises";

const response = await fetch("https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task");
if (!response.ok) throw Error("Pose model download failed");
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash("sha256").update(bytes).digest("hex") !== "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1")
  throw Error("Pose model checksum mismatch");
await mkdir("public/vision", { recursive: true });
await cp("node_modules/@mediapipe/tasks-vision/wasm", "public/vision", { recursive: true });
await writeFile("public/vision/pose.task", bytes);
