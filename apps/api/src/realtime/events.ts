import { EventEmitter } from 'node:events';
export const changes = new EventEmitter();
export type Notice = { id: string; departmentId: string; serviceDate: string };
export function publish(t: Notice) {
  changes.emit('change', {
    id: t.id,
    departmentId: t.departmentId,
    serviceDate: t.serviceDate,
  });
}
