// Timeline units are 48 fps frames. The closing wave and the start of
// the umbrella take share a pose, so the idle tail of the wave is omitted.
export const POSES = [288, 428, 428 + 102, 428 + 188] as const;

// Start the wave as the stage enters. Different upward thresholds absorb
// small trackpad corrections, particularly while the umbrella is opening.
export function mascotStop(progress: number, previous: number) {
  if (progress >= 0.66 || (previous === 3 && progress > 0.56)) return 3;
  if (progress >= 0.18 || (previous >= 2 && progress > 0.09)) return 2;
  if (progress >= -0.055 || (previous >= 1 && progress > -0.13)) return 1;
  return 0;
}

export function nextPose(frame: number, target: number) {
  const goal = POSES[target];
  if (goal > frame) return POSES.find(p => p > frame) ?? goal;
  if (goal < frame) return [...POSES].reverse().find(p => p < frame) ?? goal;
  return goal;
}
