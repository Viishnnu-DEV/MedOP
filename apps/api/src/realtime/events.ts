import { EventEmitter } from 'node:events';
export const changes = new EventEmitter();
export type Notice = { id: string; departmentId: string; serviceDate: string };
export function refreshCare({
  departmentId,
  serviceDate,
}: Pick<Notice, 'departmentId' | 'serviceDate'>) {
  changes.emit('care', { departmentId, serviceDate });
}
export function publish(t: Notice) {
  changes.emit('change', {
    id: t.id,
    departmentId: t.departmentId,
    serviceDate: t.serviceDate,
  });
}
