import { describe, expect, it } from 'vitest';
import { EXIT, waitForFinalPose } from './sceneExit';
import { mascotStop, nextPose, POSES } from './mascotStops';

describe('mascot scroll positions', () => {
  it('holds repeated forward gestures until the final frame and never traps reverse scroll', () => {
    expect(waitForFinalPose(.1, 1.6, false)).toBe(true);
    expect(waitForFinalPose(EXIT, 1.4, false)).toBe(true);
    expect(waitForFinalPose(EXIT, 1.4, true)).toBe(false);
    expect(waitForFinalPose(EXIT, .6, false)).toBe(false);
    expect(waitForFinalPose(1.5, 1.6, false)).toBe(false);
  });

  it('absorbs small reversals at each transition', () => {
    const stops: number[] = [];
    let stop = 0;
    for (const p of [-.3, -.05, -.08, 0, .18, .14, .5, .67, .6, 1, .54, .1, .05, -.16]) {
      stop = mascotStop(p, stop);
      stops.push(stop);
    }
    expect(stops).toEqual([0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 2, 2, 1, 0]);
  });

  it('visits every pose on fast scrolls in both directions', () => {
    for (let i = 0; i < POSES.length; i++) {
      expect(nextPose(POSES[i], 3)).toBe(POSES[Math.min(3, i + 1)]);
      expect(nextPose(POSES[i], 0)).toBe(POSES[Math.max(0, i - 1)]);
    }
  });

  it('reverses midway through the opening without skipping the closed pose', () => {
    expect(nextPose(POSES[1] + 48, 0)).toBe(POSES[1]);
    expect(nextPose(POSES[1] + 48, 3)).toBe(POSES[2]);
  });
});
