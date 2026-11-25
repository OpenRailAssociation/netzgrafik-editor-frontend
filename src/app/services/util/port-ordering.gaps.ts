import {Node} from "../../models/node.model";
import {Port} from "../../models/port.model";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {getPortLockedSlot, LockedSlotGetter} from "./port-ordering.placement";

/**
 * Weights of the clutter related to empty slots ("gaps") between ports:
 * - straightOffsets: per slot of offset between both ends of a transition crossing the node straight
 * - leadingGaps: per empty slot before the first port of a side
 * - middleGaps: per empty slot between two ports of a side
 */
export type GapsWeights = {
  straightOffsets: number;
  leadingGaps: number;
  middleGaps: number;
};

export const STRAIGHT_LINES_WEIGHTS: GapsWeights = {
  straightOffsets: 0.1,
  leadingGaps: 0.06,
  middleGaps: 0.03,
};

// Facing sides use the same index direction, so a straight transition has the same index on both:
const FACING_SIDES: [PortAlignment, PortAlignment][] = [
  [PortAlignment.Left, PortAlignment.Right],
  [PortAlignment.Top, PortAlignment.Bottom],
];

const getSidePorts = (node: Node, side: PortAlignment): Port[] =>
  node
    .getPorts()
    .filter((p) => p.getPositionAlignment() === side)
    .sort((a, b) => a.getPositionIndex() - b.getPositionIndex());

// Returns [index in ports1, index in ports2] for each transition linking both sides.
function getStraightPairs(node: Node, ports1: Port[], ports2: Port[]): [number, number][] {
  return node.getTransitions().flatMap((t) => {
    const ids = [t.getPortId1(), t.getPortId2()];
    const i = ports1.findIndex((p) => ids.includes(p.getId()));
    const j = ports2.findIndex((p) => ids.includes(p.getId()));
    return i >= 0 && j >= 0 ? [[i, j] as [number, number]] : [];
  });
}

// Returns the longest subset of pairs increasing on both sides, i.e. pairs that can all be aligned
// without changing the order of the ports (locked slots may still prevent some alignments).
function getLongestIncreasingChain(pairs: [number, number][]): [number, number][] {
  const sorted = pairs.toSorted((a, b) => a[0] - b[0]);
  const lengths: number[] = [];
  const previous: number[] = [];
  sorted.forEach(([, j], k) => {
    lengths[k] = 1;
    previous[k] = -1;
    for (let l = 0; l < k; l++) {
      if (sorted[l][1] < j && lengths[l] + 1 > lengths[k]) {
        lengths[k] = lengths[l] + 1;
        previous[k] = l;
      }
    }
  });
  const chain: [number, number][] = [];
  for (let k = lengths.indexOf(Math.max(...lengths)); k >= 0; k = previous[k]) {
    chain.unshift(sorted[k]);
  }
  return chain;
}

/**
 * Sets the indexes of both sides slot by slot, keeping their order. Each side places its next port,
 * unless it must wait (leaving a gap): a locked port waits for its slot, an anchored port waits for
 * its partner. Returns false when a locked port can't get its slot.
 */
function placeFacingSides(
  ports1: Port[],
  ports2: Port[],
  anchors: [number, number][],
  getLockedSlot: LockedSlotGetter,
): boolean {
  const partners = new Map<Port, Port>();
  anchors.forEach(([i, j]) => {
    partners.set(ports1[i], ports2[j]);
    partners.set(ports2[j], ports1[i]);
  });
  const queues = [[...ports1], [...ports2]];
  const all = [...ports1, ...ports2];
  const maxSlot = all.length + Math.max(0, ...all.map((p) => getLockedSlot(p) ?? 0));

  for (let slot = 0; queues[0].length || queues[1].length; slot++) {
    if (slot > maxSlot) return false;
    const canTakeSlot = (p: Port) => p !== undefined && (getLockedSlot(p) ?? slot) <= slot;
    const isReady = (p: Port, other: Port) =>
      canTakeSlot(p) && (!partners.has(p) || (partners.get(p) === other && canTakeSlot(other)));
    const [front1, front2] = queues.map((queue) => queue[0]);
    const ready = [isReady(front1, front2), isReady(front2, front1)];
    for (const k of [0, 1]) {
      if (!ready[k]) continue;
      const port = queues[k].shift();
      if ((getLockedSlot(port) ?? slot) !== slot) return false;
      port.setPositionIndex(slot);
    }
  }
  return true;
}

function getSideGapsClutter(ports: Port[], {leadingGaps, middleGaps}: GapsWeights): number {
  if (!ports.length) return 0;
  const first = ports[0].getPositionIndex();
  const last = ports[ports.length - 1].getPositionIndex();
  return first * leadingGaps + (last - first + 1 - ports.length) * middleGaps;
}

function layoutFacingSides(
  node: Node,
  side1: PortAlignment,
  side2: PortAlignment,
  weights: GapsWeights,
  getLockedSlot: LockedSlotGetter,
): number {
  const ports1 = getSidePorts(node, side1);
  const ports2 = getSidePorts(node, side2);
  const pairs = getStraightPairs(node, ports1, ports2);
  const evaluate = (anchors: [number, number][]): number => {
    if (!placeFacingSides(ports1, ports2, anchors, getLockedSlot)) return Infinity;
    return (
      pairs.reduce(
        (sum, [i, j]) =>
          sum +
          Math.abs(ports1[i].getPositionIndex() - ports2[j].getPositionIndex()) *
            weights.straightOffsets,
        0,
      ) +
      getSideGapsClutter(ports1, weights) +
      getSideGapsClutter(ports2, weights)
    );
  };

  // Greedy: start by aligning as many straight transitions as possible, then drop anchors while it
  // lowers the clutter
  let anchors = getLongestIncreasingChain(pairs);
  let best = evaluate(anchors);
  for (let k = 0; k < anchors.length; k++) {
    const candidate = anchors.toSpliced(k, 1);
    const clutter = evaluate(candidate);
    if (clutter < best) {
      best = clutter;
      anchors = candidate;
      k = -1;
    }
  }
  // Without anchors, the layout always respects locked slots:
  return evaluate(best === Infinity ? [] : anchors);
}

/**
 * Inserts gaps between the ports of each pair of facing sides (keeping their order and the locked
 * slots), to align transitions crossing the node straight when it lowers the clutter. Expects
 * placed sides (see placeSide). Returns the resulting clutter.
 */
export function insertGaps(
  node: Node,
  weights: GapsWeights,
  getLockedSlot = getPortLockedSlot,
): number {
  return FACING_SIDES.reduce(
    (sum, [side1, side2]) => sum + layoutFacingSides(node, side1, side2, weights, getLockedSlot),
    0,
  );
}
