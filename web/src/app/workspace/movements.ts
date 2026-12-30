import { tasks } from "../live/engine";

export const library = {
  ...tasks,
  rightArm: [
    "Right arm raise",
    "Face the camera. Start with arms down. Raise only your right wrist above your shoulder, then lower it.",
  ],
  leftArm: [
    "Left arm raise",
    "Face the camera. Start with arms down. Raise only your left wrist above your shoulder, then lower it.",
  ],
  posture: [
    "Standing posture",
    "Stand naturally in side view. Capture a single trunk angle once the full body is visible.",
  ],
  observe: [
    "Natural movement",
    "Describe spontaneous movement and any support used. Do not prompt the child to perform a test.",
  ],
};
export type Action = keyof typeof library;
