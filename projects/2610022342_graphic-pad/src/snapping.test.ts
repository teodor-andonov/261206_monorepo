import { expect, it } from 'vitest';
import { nearestTarget } from './snapping';
it('finds nearby anchors across negative coordinates and boundaries without an all-target sort', () => {
  expect(nearestTarget([-40, 0, 20, 60], -38, 3)).toBe(-40);
  expect(nearestTarget([-40, 0, 20, 60], 35, 7)).toBeNull();
  expect(nearestTarget([], 10, 5)).toBeNull();
  expect(nearestTarget([5], 8, 3)).toBe(5);
});
