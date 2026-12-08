import { expect, it } from 'vitest';
import { roles, statuses, eventTypes } from '@medichain/shared';

it('exposes the queue vocabulary through the workspace package entry point', () => {
  expect(roles).toContain('QUEUE_MANAGER');
  expect(statuses).toContain('IN_CONSULTATION');
  expect(eventTypes).toContain('CORRECTION_RECORDED');
});
