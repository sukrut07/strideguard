export const choices = {
  overlay: ["Skeleton", "Original", "Skeleton only", "Angles", "Trails"],
  panel: ["Actions", "Overview", "Joints", "Movement", "Quality", "Assistant"],
  playback: ["1", "0.25", "0.5", "1.5", "2"],
  signal: ["Left / right knee", "Angles", "Hip position", "Mean visibility"],
};

export function preference(key: keyof typeof choices) {
  const options = choices[key];
  return (
    options.find((value) => value === localStorage["sg." + key]) ?? options[0]
  );
}
