import {Port} from "../../models/port.model";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {ALIGNMENTS_CLOCKWISE_ORDER} from "./port-ordering.helpers";

/**
 * Ordering decides in which order the ports of a side come, placement turns that order into
 * position indexes. Locked ports keep their slot, other ports ("free" ports) fill the other slots.
 */

export type LockedSlotGetter = (port: Port) => number | undefined;

// Ports can't be locked yet (#634), so no port has a fixed slot:
export const getPortLockedSlot: LockedSlotGetter = () => undefined;

/**
 * Inserts the free ports, in their order, among the locked ports sorted by slot: each free port
 * goes before the first remaining locked port it should precede. Free ports keep their order.
 */
export function mergeWithLockedPorts(
  free: Port[],
  locked: Port[],
  compare: (a: Port, b: Port) => number,
  getLockedSlot = getPortLockedSlot,
): Port[] {
  const result = locked.toSorted((a, b) => getLockedSlot(a) - getLockedSlot(b));
  let at = 0;
  free.forEach((port) => {
    while (at < result.length && compare(port, result[at]) > 0) at++;
    result.splice(at++, 0, port);
  });
  return result;
}

/**
 * Sets the indexes of a side's ports, in the given order: locked ports keep their slot, free ports
 * take the next slots. Free ports that don't fit before a locked port go right after it.
 */
export function placeSide(ordered: Port[], getLockedSlot = getPortLockedSlot): void {
  let slot = 0;
  const queue: Port[] = [];
  const flush = (count: number) =>
    queue.splice(0, count).forEach((port) => port.setPositionIndex(slot++));

  ordered.forEach((port) => {
    const lockedSlot = getLockedSlot(port);
    if (lockedSlot === undefined) {
      queue.push(port);
    } else {
      if (lockedSlot < slot) {
        throw new Error(`Port ${port.getId()} is locked on slot ${lockedSlot}, already taken`);
      }
      flush(lockedSlot - slot);
      port.setPositionIndex(lockedSlot);
      slot = lockedSlot + 1;
    }
  });
  flush(queue.length);
}

/**
 * Places all ports, side by side, following their order in the given array.
 */
export function placePorts(ports: Port[], getLockedSlot = getPortLockedSlot): void {
  const ranks = new Map(ports.map((port, i) => [port, i]));
  const isLocked = (port: Port) => getLockedSlot(port) !== undefined;
  ALIGNMENTS_CLOCKWISE_ORDER.forEach((alignment) => {
    const side = ports.filter((port) => port.getPositionAlignment() === alignment);
    placeSide(
      mergeWithLockedPorts(
        side.filter((port) => !isLocked(port)),
        side.filter(isLocked),
        (a, b) => ranks.get(a) - ranks.get(b),
        getLockedSlot,
      ),
      getLockedSlot,
    );
  });
}

/**
 * Moves a port to another side, after the last port of that side, so that it doesn't keep the
 * index of its previous side. Does nothing if the port is already on that side.
 */
export function movePortToSide(port: Port, ports: Port[], alignment: PortAlignment): void {
  if (port.getPositionAlignment() === alignment) return;
  const sideIndexes = ports
    .filter((p) => p.getPositionAlignment() === alignment)
    .map((p) => p.getPositionIndex());
  port.setPositionAlignment(alignment);
  port.setPositionIndex(Math.max(-1, ...sideIndexes) + 1);
}

/**
 * Like placePorts, but keeps the current indexes, gaps included. It only moves free ports away
 * from taken slots (two ports on one slot, or a free port on a locked slot), shifting the next ones.
 */
export function placePortsKeepingGaps(ports: Port[], getLockedSlot = getPortLockedSlot): void {
  ALIGNMENTS_CLOCKWISE_ORDER.forEach((alignment) => {
    const side = ports.filter((port) => port.getPositionAlignment() === alignment);
    const lockedSlots = new Set(side.map(getLockedSlot).filter((slot) => slot !== undefined));
    let next = 0;
    side
      .filter((port) => getLockedSlot(port) === undefined)
      .sort((a, b) => a.getPositionIndex() - b.getPositionIndex())
      .forEach((port) => {
        let slot = Math.max(port.getPositionIndex(), next);
        while (lockedSlots.has(slot)) slot++;
        port.setPositionIndex(slot);
        next = slot + 1;
      });
  });
}
