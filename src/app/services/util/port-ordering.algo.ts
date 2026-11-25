import {Node} from "../../models/node.model";
import {Port} from "../../models/port.model";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {Transition} from "../../models/transition.model";
import {countAllCrossings, countCrossingsInNode} from "./port-ordering.crossings";
import {countAllSeparations} from "./port-ordering.separations";
import {Candidate, getCandidates} from "./port-ordering.candidates";
import {getComponents, getPortOppositeNodeId} from "./port-ordering.components";
import {GapsWeights, insertGaps} from "./port-ordering.gaps";
import {getPortLockedSlot, mergeWithLockedPorts, placeSide} from "./port-ordering.placement";
import {
  ALIGNMENTS_CLOCKWISE_ORDER,
  getOppositeAlignmentScore,
  isElbowSwapped,
  isHorizontalAlignment,
} from "./port-ordering.helpers";

/**
 * Creates a view of a node exposing only one component's ports and transitions, so the optimizer
 * reorders and counts within a single component, without disturbing a shared node's other sides.
 * The ports stay the same objects, so reordering them still mutates the real network. Everything
 * else (id, position, ...) is delegated to the real node.
 */
function getScopedNode(node: Node, sides: Set<PortAlignment>): Node {
  const ports = node.getPorts().filter((p) => sides.has(p.getPositionAlignment()));
  const portIds = new Set(ports.map((p) => p.getId()));
  const transitions = node
    .getTransitions()
    .filter((t) => portIds.has(t.getPortId1()) && portIds.has(t.getPortId2()));
  const view: Node = Object.create(node);
  view.getPorts = () => ports;
  view.getTransitions = () => transitions;
  view.getPort = (id: number) => ports.find((p) => p.getId() === id);
  return view;
}

/**
 * This function orders all ports in all nodes to minimize crossings. It first calls
 * getComponents, then runs optimizeComponentPorts on each component, scoped to its own ports so
 * that nodes shared between components (a junction crossed by two independent reticulars for
 * instance) have each side optimized by its owning component only.
 */
export function optimizePorts(
  nodes: Node[],
  clutterWeights?: Partial<ClutterWeights & GapsWeights>,
  options?: Partial<OptimizeComponentPortsOptions>,
): void {
  getComponents(nodes).forEach((component) => {
    const sidesByNode = new Map<Node, Set<PortAlignment>>();
    component.forEach(({node, side}) => {
      const sides = sidesByNode.get(node);
      if (sides) sides.add(side);
      else sidesByNode.set(node, new Set([side]));
    });
    optimizeComponentPorts(
      [...sidesByNode].map(([node, sides]) => getScopedNode(node, sides)),
      options ?? {},
      clutterWeights,
    );
  });
}

type OptimizeComponentPortsOptions = {
  maxRuns: number;
};
const DEFAULT_OPTIMIZE_COMPONENT_PORTS_OPTIONS: OptimizeComponentPortsOptions = {
  maxRuns: 500,
};

/**
 * Weights applied to the clutter components the optimizer minimizes. The clutter is their
 * weighted sum, so callers tune the trade-off between minimizing crossings and keeping parallel
 * bundles together. Gaps weights are 0 by default, so that no gaps are inserted.
 */
export type ClutterWeights = {
  crossingsWithin: number;
  crossingsBetween: number;
  separationsWithin: number;
  separationsBetween: number;
};
const DEFAULT_CLUTTER_WEIGHTS: ClutterWeights & GapsWeights = {
  crossingsWithin: 1,
  crossingsBetween: 1,
  separationsWithin: 0,
  separationsBetween: 0,
  straightOffsets: 0,
  leadingGaps: 0,
  middleGaps: 0,
};

/**
 * This function tries to optimize port ordering across all nodes to minimize edge crossings.
 *
 * ## Strategy: Greedy search with crossing-guided candidate generation
 *
 * The core insight is that `reorderComponentPorts` uses a trainrun ordering as a tie-breaker when
 * two ports can't be distinguished by geometry alone. By trying different trainrun orderings, we
 * can explore different port arrangements, and find one with fewer crossings.
 *
 * ## Algorithm
 *
 * 1. Start with the initial trainrun order (from node transitions)
 * 2. For each candidate (a trainrun ordering + a between-first node set):
 *    - Apply it via `reorderComponentPorts` (uses ordering as tie-breaker)
 *    - Measure the resulting clutter (weighted crossings + separations)
 *    - If it improved, generate new candidates via `getCandidates`
 * 3. Repeat until no improvement or `maxRuns` reached
 * 4. Re-apply the best candidate found
 *
 * ## Candidate generation
 *
 * Clutter (crossings and separations) is treated as one thing: a bundle of trainruns whose shared
 * order is broken across several sites along a corridor. `getCandidates` detects those bundles and
 * emits coordinated reorderings, that try to repair every broken site at once, so the search can
 * jump straight to a good order instead of needing intermediate steps the greedy search would
 * reject.
 *
 * ## Limitations
 *
 * - This is a heuristic, not guaranteed to find the global optimum
 * - Uses depth-first search (stack), so may miss better solutions on other branches
 * - Stops early if no improvement, even if unexplored candidates remain
 *
 * ## Parameters
 *
 * - `maxRuns`: Maximum iterations to prevent infinite loops
 */
function optimizeComponentPorts(
  nodes: Node[],
  parameters: Partial<OptimizeComponentPortsOptions> = {},
  clutterWeights: Partial<ClutterWeights & GapsWeights> = {},
): void {
  const {maxRuns} = {...DEFAULT_OPTIMIZE_COMPONENT_PORTS_OPTIONS, ...parameters};
  const {
    crossingsWithin: crossingsWithinWeight,
    crossingsBetween: crossingsBetweenWeight,
    separationsWithin: separationsWithinWeight,
    separationsBetween: separationsBetweenWeight,
    ...gapsWeights
  } = {
    ...DEFAULT_CLUTTER_WEIGHTS,
    ...clutterWeights,
  };
  const insertsGaps = Object.values(gapsWeights).some((weight) => weight > 0);

  // Preserves insertion order while removing duplicates
  const toUnique = (arr: number[]): number[] => {
    const result: number[] = [];
    const set = new Set<number>();
    arr.forEach((n) => {
      if (!set.has(n)) {
        set.add(n);
        result.push(n);
      }
    });
    return result;
  };

  // Converts trainrun ID array to score map (index = priority)
  const trainrunsToScore = (trainruns: number[]): Record<number, number> => {
    const scores: Record<number, number> = {};
    trainruns.forEach((id, index) => (scores[id] = index));
    return scores;
  };

  // Applies a candidate, and returns the clutter of the inserted gaps
  const applyCandidate = (candidate: Candidate): number => {
    reorderComponentPorts(nodes, trainrunsToScore(candidate.order), candidate.betweenFirst);
    return insertsGaps ? nodes.reduce((sum, node) => sum + insertGaps(node, gapsWeights), 0) : 0;
  };

  const initialTrainrunsOrder = toUnique(
    nodes.flatMap((node) => node.getTransitions().map((t) => t.getTrainrun().getId())),
  );

  let runs = 0;
  let bestClutter = Infinity;
  let bestCandidate: Candidate = {order: [], betweenFirst: new Set()};
  let candidates: Candidate[] = [{order: initialTrainrunsOrder, betweenFirst: new Set()}];

  while (runs++ <= maxRuns && candidates.length > 0) {
    const candidate = candidates.pop();

    const gapsClutter = applyCandidate(candidate);
    const {crossings} = countAllCrossings(nodes);
    const crossingsWithin = nodes.reduce((sum, node) => sum + countCrossingsInNode(node), 0);
    const {within: separationsWithin, between: separationsBetween} = countAllSeparations(nodes);
    const clutter =
      crossingsWithin * crossingsWithinWeight +
      (crossings - crossingsWithin) * crossingsBetweenWeight +
      separationsWithin * separationsWithinWeight +
      separationsBetween * separationsBetweenWeight +
      gapsClutter;

    if (clutter < bestClutter) {
      bestCandidate = candidate;
      bestClutter = clutter;
      candidates = candidates.concat(
        getCandidates(nodes, candidate, {
          prioritizeSeparation:
            separationsWithinWeight + separationsBetweenWeight >
            crossingsWithinWeight + crossingsBetweenWeight,
          prioritizeWithin:
            separationsWithinWeight + crossingsWithinWeight >
            separationsBetweenWeight + crossingsBetweenWeight,
        }),
      );
    }
  }

  // Re-apply best result (last iteration may have been worse)
  applyCandidate(bestCandidate);
}

/**
 * This function sorts all ports in a given node, in a way that minimizes crossings as much as
 * possible. The strategy is described in detail within the function itself.
 *
 * The strategy to sort the ports on each side of the node is, for a pair of ports, to find the
 * first discriminating factor in the following list, and return accordingly:
 *
 * - If both ports have a transition in the node:
 *   1. Opposite port alignment within node
 *   2. Order of port on opposite side within node, if opposite side has already been ordered
 *
 * - If opposite nodes are different:
 *   3. Opposite node, sorted by position
 *
 * - If the other node has been ordered already (i.e. if it's in orderedNodeIDs):
 *   4a. Order of port in opposite node
 *
 * - Finally, if some trainrunScores input has been given:
 *   4b. Order using the trainrunScores tie-breaker
 *
 * When `betweenFirst` is true, the between-node discriminators (3, 4a) are consulted before the
 * within-node ones (1, 2): the node follows its neighbors even if that creates a within-node
 * crossing. This lets callers trade within-node crossings for fewer between-node crossings.
 */
export function reorderNodePorts(
  node: Node,
  orderedNodeIDs = new Set<number>(),
  trainrunScores: Record<number, number> = {},
  betweenFirst = false,
) {
  const transitions = node.getTransitions();
  const ports = node.getPorts();

  // Index all port transitions:
  const portTransitions = new Map<number, Transition>();
  transitions.forEach((t) => {
    portTransitions.set(t.getPortId1(), t);
    portTransitions.set(t.getPortId2(), t);
  });

  // Start with sides facing an already-ordered neighbor, so this node follows
  // that neighbor (case 4a) instead of locking to its own opposite side
  // (case 2):
  const facesOrderedNeighbor = (alignment: PortAlignment) =>
    ports.some(
      (port) =>
        port.getPositionAlignment() === alignment &&
        orderedNodeIDs.has(port.getOppositeNode(node.getId()).getId()),
    );
  const processingOrder = [
    ...ALIGNMENTS_CLOCKWISE_ORDER.filter(facesOrderedNeighbor),
    ...ALIGNMENTS_CLOCKWISE_ORDER.filter((alignment) => !facesOrderedNeighbor(alignment)),
  ];

  // For each side, order ports by transitions groups:
  const orderedSides = new Set<PortAlignment>();
  processingOrder.forEach((alignment) => {
    // Only free ports are ordered, locked ones are merged in afterwards:
    const isLocked = (port: Port) => getPortLockedSlot(port) !== undefined;
    const allSidePorts = ports.filter((port) => port.getPositionAlignment() === alignment);
    const sidePorts = allSidePorts.filter((port) => !isLocked(port));

    // Within-node discriminators (cases 1 & 2): null when undecided.
    const withinCmp = (a: Port, b: Port): number | null => {
      const aTransition = portTransitions.get(a.getId());
      const bTransition = portTransitions.get(b.getId());
      if (!aTransition || !bTransition) return null;

      const aOppositePort = node.getPort(aTransition.getOppositePort(a.getId()));
      const bOppositePort = node.getPort(bTransition.getOppositePort(b.getId()));
      const aOppositeAlignment = aOppositePort.getPositionAlignment();
      const bOppositeAlignment = bOppositePort.getPositionAlignment();

      if (aOppositeAlignment !== bOppositeAlignment) {
        // Case 1
        return (
          getOppositeAlignmentScore(alignment, aOppositeAlignment) -
          getOppositeAlignmentScore(alignment, bOppositeAlignment)
        );
      }
      if (orderedSides.has(aOppositeAlignment)) {
        // Case 2
        const swap = isElbowSwapped(alignment, aOppositeAlignment);
        return (
          (aOppositePort.getPositionIndex() - bOppositePort.getPositionIndex()) * (swap ? -1 : 1)
        );
      }
      return null;
    };

    // Between-node discriminators (cases 3 & 4a): null when undecided.
    const betweenCmp = (a: Port, b: Port): number | null => {
      const aOppositeNode = a.getOppositeNode(node.getId());
      const bOppositeNode = b.getOppositeNode(node.getId());

      if (aOppositeNode !== bOppositeNode) {
        // Case 3
        return isHorizontalAlignment(alignment)
          ? aOppositeNode.getPositionX() - bOppositeNode.getPositionX()
          : aOppositeNode.getPositionY() - bOppositeNode.getPositionY();
      }
      if (orderedNodeIDs.has(aOppositeNode.getId())) {
        // Case 4a
        const oppositeNodePorts = aOppositeNode.getPorts();
        const aPortInOppositeNode = oppositeNodePorts.find(
          (port) => port.getTrainrunSectionId() === a.getTrainrunSectionId(),
        );
        const bPortInOppositeNode = oppositeNodePorts.find(
          (port) => port.getTrainrunSectionId() === b.getTrainrunSectionId(),
        );
        if (!aPortInOppositeNode || !bPortInOppositeNode) return 0;
        return aPortInOppositeNode.getPositionIndex() - bPortInOppositeNode.getPositionIndex();
      }
      return null;
    };

    // Case 4b: trainrunScores tie-breaker, always decisive.
    const tieBreakerCmp = (a: Port, b: Port): number => {
      const aTransition = portTransitions.get(a.getId());
      const aTrainrunId = a.getTrainrunSection().getTrainrunId();
      const bTrainrunId = b.getTrainrunSection().getTrainrunId();
      const aScore = trainrunScores[aTrainrunId] ?? aTrainrunId;
      const bScore = trainrunScores[bTrainrunId] ?? bTrainrunId;

      let swap = 1;
      if (aTransition) {
        const aOppositePort = node.getPort(aTransition.getOppositePort(a.getId()));
        if (aOppositePort.getPositionAlignment() === alignment) {
          const aOppositeNode = a.getOppositeNode(node.getId());
          const otherEnd = aOppositePort.getOppositeNode(node.getId());
          const currentPos = isHorizontalAlignment(alignment)
            ? aOppositeNode.getPositionX()
            : aOppositeNode.getPositionY();
          const otherPos = isHorizontalAlignment(alignment)
            ? otherEnd.getPositionX()
            : otherEnd.getPositionY();
          if (currentPos > otherPos) swap = -1;
        }
      }
      return (aScore - bScore) * swap;
    };

    // betweenFirst consults between-node cases before within-node ones.
    const orderedCmps = betweenFirst ? [betweenCmp, withinCmp] : [withinCmp, betweenCmp];
    const compare = (a: Port, b: Port): number => {
      for (const cmp of orderedCmps) {
        const result = cmp(a, b);
        if (result !== null) return result;
      }
      return tieBreakerCmp(a, b);
    };

    // Transitions are ordered by geometry, free ends only by a tie-break score. Mixing both scales
    // in a single sort can contradict itself and flip two transitions (which would cross inside the
    // node), so we sort each kind separately, then insert the free end into the ordered transitions.
    const hasTransition = (p: Port) => portTransitions.has(p.getId());
    const transitionPorts = sidePorts.filter(hasTransition).sort(compare);
    const freeEndPorts = sidePorts.filter((p) => !hasTransition(p)).sort(compare);

    // Insert each free end before the first transition it should precede (or last if there is none)
    freeEndPorts.forEach((freeEnd) => {
      const at = transitionPorts.findIndex((p) => compare(freeEnd, p) < 0);
      transitionPorts.splice(at === -1 ? transitionPorts.length : at, 0, freeEnd);
    });

    placeSide(mergeWithLockedPorts(transitionPorts, allSidePorts.filter(isLocked), compare));

    orderedSides.add(alignment);
  });
}

function getNeighborsCount(node: Node): number {
  return new Set(node.getPorts().map((p) => getPortOppositeNodeId(p, node.getId()))).size;
}

/**
 * This function orders all ports across all nodes using BFS traversal from a root node. To see
 * exactly how ports are ordered in a single node (where the logic actually is), check
 * reorderNodePorts.
 */
function reorderComponentPorts(
  nodes: Node[],
  trainrunScores: Record<number, number> = {},
  betweenFirstNodeIDs = new Set<number>(),
): void {
  const nodesWithPorts = nodes.filter((n) => n.getPorts().length > 0);
  if (nodesWithPorts.length === 0) return;

  const nodeMap = new Map(nodesWithPorts.map((n) => [n.getId(), n]));
  const visited = new Set<number>();
  const root = nodesWithPorts.reduce((best, n) => {
    const bestNeighbors = getNeighborsCount(best);
    const nNeighbors = getNeighborsCount(n);
    if (nNeighbors !== bestNeighbors) return nNeighbors > bestNeighbors ? n : best;
    return n.getPorts().length > best.getPorts().length ? n : best;
  });
  const queue: number[] = [root.getId()];

  reorderNodePorts(root, visited, trainrunScores, betweenFirstNodeIDs.has(root.getId()));
  visited.add(root.getId());

  // BFS traversal
  while (queue.length > 0) {
    const nodeId = queue.shift()!;
    const node = nodeMap.get(nodeId)!;

    for (const neighborId of new Set(
      node.getPorts().map((p) => getPortOppositeNodeId(p, nodeId)),
    )) {
      // A port can lead outside the component (e.g. a single-trainrun bridge whose far end belongs
      // to another reticular), so here we only follow neighbors that are part of this component:
      if (visited.has(neighborId) || !nodeMap.has(neighborId)) continue;

      visited.add(neighborId);
      queue.push(neighborId);
      reorderNodePorts(
        nodeMap.get(neighborId),
        visited,
        trainrunScores,
        betweenFirstNodeIDs.has(neighborId),
      );
    }
  }
}
