import {Trainrun} from "src/app/models/trainrun.model";
import {TrainrunService} from "src/app/services/data/trainrun.service";
import {TrainrunIterator} from "src/app/services/util/trainrun.iterator";
import {Node} from "src/app/models/node.model";

// A vertex indicates a "state": e.g. arriving at a node at a certain time and from a given trainrun.
export class Vertex {
  constructor(
    public nodeId: number,
    // Indicates if we depart or arrive at the node.
    public isDeparture: boolean,
    // Optional fields are undefined for "convenience" vertices.
    // Absolute time (duration from the start of the schedule) in minutes.
    public time?: number,
    // Negative trainrun ids are used for reverse directions.
    public trainrunId?: number,
    // In addition to the trainrunId, the trainrunSectionId allows us to check for connections
    // (especially useful for trains going back to a previous node).
    public trainrunSectionId?: number,
  ) {}
}

export class Edge {
  constructor(
    public v1: Vertex,
    public v2: Vertex,
    // The weight represents the cost of the edge, it is similar to a duration in minutes
    // but it may include a connection penalty cost.
    public weight: number,
  ) {}
}

// In addition to edges, return a map of trainrunSection ids to their successor
// (in the forward direction), so we can check for connections,
// and a map of section ids to all section ids they cover (for non-stop
// traversals).
export const buildEdges = (
  nodes: Node[],
  odNodes: Node[],
  trainruns: Trainrun[],
  connectionPenalty: number,
  trainrunService: TrainrunService,
  timeLimit: number,
): [Edge[], Map<number, number>, Map<number, number[]>] => {
  const sectionExpansion = new Map<number, number[]>();
  const [sectionEdges, tsSuccessor] = buildSectionEdges(
    trainruns,
    trainrunService,
    timeLimit,
    sectionExpansion,
  );
  let edges = sectionEdges;

  // Both trainrun and trainrunSection ids are encoded in JSON keys.
  const verticesDepartureByTrainrunByNode = new Map<number, Map<string, Vertex[]>>();
  const verticesArrivalByTrainrunByNode = new Map<number, Map<string, Vertex[]>>();
  edges.forEach((edge) => {
    const src = edge.v1;
    const tgt = edge.v2;
    if (src.isDeparture !== true) {
      console.log("src is not a departure: ", src);
    }
    if (tgt.isDeparture !== false) {
      console.log("tgt is not an arrival: ", tgt);
    }
    const departuresByTrainrun = verticesDepartureByTrainrunByNode.get(src.nodeId);
    const srcKey = JSON.stringify([src.trainrunId, src.trainrunSectionId]);
    if (departuresByTrainrun === undefined) {
      verticesDepartureByTrainrunByNode.set(
        src.nodeId,
        new Map<string, Vertex[]>([[srcKey, [src]]]),
      );
    } else {
      const departures = departuresByTrainrun.get(srcKey);
      if (departures === undefined) {
        departuresByTrainrun.set(srcKey, [src]);
      } else {
        departures.push(src);
      }
    }
    const arrivalsByTrainrun = verticesArrivalByTrainrunByNode.get(tgt.nodeId);
    const tgtKey = JSON.stringify([tgt.trainrunId, tgt.trainrunSectionId]);
    if (arrivalsByTrainrun === undefined) {
      verticesArrivalByTrainrunByNode.set(tgt.nodeId, new Map<string, Vertex[]>([[tgtKey, [tgt]]]));
    } else {
      const arrivals = arrivalsByTrainrun.get(tgtKey);
      if (arrivals === undefined) {
        arrivalsByTrainrun.set(tgtKey, [tgt]);
      } else {
        arrivals.push(tgt);
      }
    }
  });

  // Sorting is useful to find relevant connections later.
  verticesDepartureByTrainrunByNode.forEach((verticesDepartureByTrainrun) => {
    verticesDepartureByTrainrun.forEach((departures) => {
      departures.sort((a, b) => a.time - b.time);
    });
  });
  verticesArrivalByTrainrunByNode.forEach((verticesArrivalByTrainrun) => {
    verticesArrivalByTrainrun.forEach((arrivals) => {
      arrivals.sort((a, b) => a.time - b.time);
    });
  });

  // Note: pushing too many elements at once does not work well.
  edges = [
    ...edges,
    ...buildConvenienceEdges(
      odNodes,
      verticesDepartureByTrainrunByNode,
      verticesArrivalByTrainrunByNode,
    ),
  ];
  edges = [
    ...edges,
    ...buildConnectionEdges(
      nodes,
      verticesDepartureByTrainrunByNode,
      verticesArrivalByTrainrunByNode,
      connectionPenalty,
      tsSuccessor,
    ),
  ];

  return [edges, tsSuccessor, sectionExpansion];
};

// Given edges, return the neighbors (with weights) for each vertex, if any (outgoing adjacency list).
export const computeNeighbors = (edges: Edge[]): Map<Vertex, [Vertex, number][]> => {
  // Note: we can use vertices as keys, as long as they are unique.
  const neighbors = new Map<Vertex, [Vertex, number][]>();
  edges.forEach((edge) => {
    const v1 = edge.v1;
    const v1Neighbors = neighbors.get(v1);
    if (v1Neighbors === undefined) {
      neighbors.set(v1, [[edge.v2, edge.weight]]);
    } else {
      v1Neighbors.push([edge.v2, edge.weight]);
    }
  });
  return neighbors;
};

// Given a graph (adjacency list), return the vertices in topological order.
// Note: sorting vertices by time would be enough for our use case.
export const topoSort = (graph: Map<Vertex, [Vertex, number][]>): Vertex[] => {
  const res: Vertex[] = [];
  const visited = new Set<Vertex>();
  for (const node of graph.keys()) {
    if (!visited.has(node)) {
      depthFirstSearch(graph, node, visited, res);
    }
  }
  return res.reverse();
};

export type ODObjective = "totalCost" | "travelTime" | "transfers";
type ODPath = [totalCost: number, transfers: number, travelTime: number, sectionIds: number[]];
type PathMetrics = [totalCost: number, transfers: number, travelTime: number];

// Compare additive path metrics lexicographically, retaining the existing total-cost tie break.
const isBetterPath = (
  cost: number,
  transfers: number,
  time: number,
  previous: PathMetrics,
  objective: ODObjective,
): boolean => {
  const [oldCost, oldTransfers, oldTime] = previous;
  switch (objective) {
    case "travelTime":
      return time < oldTime || (time === oldTime && transfers < oldTransfers);
    case "transfers":
      return transfers < oldTransfers || (transfers === oldTransfers && time < oldTime);
    default:
      return cost < oldCost || (cost === oldCost && transfers < oldTransfers);
  }
};

// Reuse the same feasible graph and track actual path metrics independently of the objective.
export const computeOptimalPaths = (
  from: number,
  neighbors: Map<Vertex, [Vertex, number][]>,
  vertices: Vertex[],
  tsSuccessor: Map<number, number>,
  objective: ODObjective,
  sectionExpansion?: Map<number, number[]>,
): Map<number, ODPath> => {
  const tsPredecessor = new Map<number, number>();
  tsSuccessor.forEach((v, k) => {
    tsPredecessor.set(v, k);
  });
  // Maps each reached nodeId to its arrival "convenience" vertex.
  const destinations = new Map<number, Vertex>();
  // Maps each vertex to its best predecessor, for path reconstruction.
  const prev = new Map<Vertex, Vertex>();
  const res = new Map<number, ODPath>();
  const dist = new Map<Vertex, PathMetrics>();
  let started = false;
  vertices.forEach((vertex) => {
    // First, look for our start node.
    if (!started) {
      if (from === vertex.nodeId && vertex.isDeparture === true && vertex.time === undefined) {
        started = true;
        dist.set(vertex, [0, 0, 0]);
      } else {
        return;
      }
    }
    // We found an end node.
    if (
      vertex.isDeparture === false &&
      vertex.time === undefined &&
      dist.get(vertex) !== undefined &&
      vertex.nodeId !== from
    ) {
      destinations.set(vertex.nodeId, vertex);
    }
    const neighs = neighbors.get(vertex);
    const current = dist.get(vertex);
    if (neighs === undefined || current === undefined) {
      return;
    }
    const [cost, connections, travelTime] = current;
    const successor = vertex.trainrunId < 0 ? tsPredecessor : tsSuccessor;
    // The shortest path from the start node to this vertex is a shortest path from the start node to a neighbor
    // plus the weight of the edge connecting the neighbor to this vertex.
    neighs.forEach(([neighbor, weight]) => {
      const prevDist = dist.get(neighbor);
      const nextCost = cost + weight;
      if (objective === "totalCost" && prevDist !== undefined && nextCost > prevDist[0]) {
        return;
      }
      const connection =
        vertex.trainrunId !== undefined &&
        neighbor.trainrunId !== undefined &&
        (vertex.trainrunId !== neighbor.trainrunId ||
          (successor.get(vertex.trainrunSectionId) !== neighbor.trainrunSectionId &&
            vertex.isDeparture === false));
      const nextConnections = connections + Number(connection);
      if (objective === "transfers" && prevDist !== undefined && nextConnections > prevDist[1]) {
        return;
      }
      // Convenience edges have no scheduled time and contribute zero duration.
      const duration =
        vertex.time === undefined || neighbor.time === undefined ? 0 : neighbor.time - vertex.time;
      const nextTravelTime = travelTime + duration;
      if (
        prevDist === undefined ||
        isBetterPath(nextCost, nextConnections, nextTravelTime, prevDist, objective)
      ) {
        dist.set(neighbor, [nextCost, nextConnections, nextTravelTime]);
        prev.set(neighbor, vertex);
      }
    });
  });

  // Walk back through prev to collect the trainrun section IDs forming each
  // path. A section edge goes from a departure vertex to an arrival vertex, so
  // we record the section ID whenever we step from an arrival back to a
  // departure.
  destinations.forEach((destVertex, nodeId) => {
    const [cost, connections, travelTime] = dist.get(destVertex);
    const tsIds: number[] = [];
    let current = destVertex;
    while (prev.has(current)) {
      const predecessor = prev.get(current);
      if (
        predecessor.isDeparture &&
        !current.isDeparture &&
        current.trainrunSectionId !== undefined
      ) {
        const expanded = sectionExpansion?.get(current.trainrunSectionId);
        if (expanded) {
          tsIds.push(...expanded);
        } else {
          tsIds.push(current.trainrunSectionId);
        }
      }
      current = predecessor;
    }
    res.set(nodeId, [cost, connections, travelTime, tsIds.reverse()]);
  });
  return res;
};

// Preserve the existing callers' result contract and default optimization.
export const computeShortestPaths = (
  from: number,
  neighbors: Map<Vertex, [Vertex, number][]>,
  vertices: Vertex[],
  tsSuccessor: Map<number, number>,
  sectionExpansion?: Map<number, number[]>,
): Map<number, [number, number, number[]]> => {
  const paths = computeOptimalPaths(
    from,
    neighbors,
    vertices,
    tsSuccessor,
    "totalCost",
    sectionExpansion,
  );
  return new Map(
    Array.from(paths, ([nodeId, [cost, connections, , sections]]) => [
      nodeId,
      [cost, connections, sections],
    ]),
  );
};

const buildSectionEdges = (
  trainruns: Trainrun[],
  trainrunService: TrainrunService,
  timeLimit: number,
  sectionExpansion: Map<number, number[]>,
): [Edge[], Map<number, number>] => {
  const edges: Edge[] = [];
  const its = trainrunService.getRootIterators();
  const tsSuccessor = new Map<number, number>();
  trainruns.forEach((trainrun) => {
    const iterators = its.get(trainrun.getId());
    if (iterators === undefined) {
      console.log("Ignoring trainrun (no root found): ", trainrun.getId());
      return;
    }
    for (const tsIterator of iterators) {
      // Forward edges are calculated first, so we can use the successor map.
      const forwardEdges = buildSectionEdgesFromIterator(
        tsIterator,
        false,
        timeLimit,
        tsSuccessor,
        sectionExpansion,
      );
      // Add forward edges to round trip and one-way trainruns.
      edges.push(...forwardEdges);
      if (!trainrun.isRoundTrip()) continue;
      // Don't forget the reverse direction for round trip trainruns.
      const ts = tsIterator.last().trainrunSection;
      const nextIterator = trainrunService.getIterator(tsIterator.last().node, ts);
      edges.push(
        ...buildSectionEdgesFromIterator(
          nextIterator,
          true,
          timeLimit,
          tsSuccessor,
          sectionExpansion,
        ),
      );
    }
  });
  return [edges, tsSuccessor];
};

const buildSectionEdgesFromIterator = (
  tsIterator: TrainrunIterator,
  reverseIterator: boolean,
  timeLimit: number,
  tsSuccessor: Map<number, number>,
  sectionExpansion: Map<number, number[]>,
): Edge[] => {
  const edges: Edge[] = [];
  let nonStopV1Time = -1;
  let nonStopV1Node = -1;
  let nonStopV1TsId = -1;
  let nonStopTsIds: number[] = [];
  let previousTsId = -1;
  for (const pair of tsIterator) {
    const ts = pair.trainrunSection;
    let tsId = ts.getId();
    const trainrunId = reverseIterator
      ? // Minus 1 so we don't conflate 0 with -0.
        -ts.getTrainrunId() - 1
      : ts.getTrainrunId();

    const reverseSection = pair.node.getId() !== ts.getTargetNodeId();

    const v1Time = reverseSection
      ? ts.getTargetDepartureDto().consecutiveTime
      : ts.getSourceDepartureDto().consecutiveTime;
    const v1Node = reverseSection ? ts.getTargetNodeId() : ts.getSourceNodeId();
    // If we don't stop here, we need to remember where we started.
    if (reverseSection ? ts.getSourceNode().isNonStop(ts) : ts.getTargetNode().isNonStop(ts)) {
      if (nonStopV1Time === -1) {
        nonStopV1Time = v1Time;
        nonStopV1Node = v1Node;
        nonStopV1TsId = tsId;
      }
      nonStopTsIds.push(tsId);
      continue;
    }
    let v1 = new Vertex(v1Node, true, v1Time, trainrunId, tsId);
    // If we didn't stop previously, we need to use the stored start.
    if (nonStopV1Time !== -1) {
      // Since we only store successors for the forward direction,
      // we need to keep a consistent section id in the reverse direction as well.
      if (reverseIterator) {
        tsId = nonStopV1TsId;
      }
      v1 = new Vertex(nonStopV1Node, true, nonStopV1Time, trainrunId, tsId);
      // Register all traversed sections for this representative id.
      sectionExpansion.set(tsId, [...nonStopTsIds, ts.getId()]);
      nonStopV1Time = -1;
      nonStopTsIds = [];
    }
    const v2Time = reverseSection
      ? ts.getSourceArrivalDto().consecutiveTime
      : ts.getTargetArrivalDto().consecutiveTime;
    const v2Node = reverseSection ? ts.getSourceNodeId() : ts.getTargetNodeId();
    const v2 = new Vertex(v2Node, false, v2Time, trainrunId, tsId);

    for (let i = 0; i * ts.getTrainrun().getFrequency() < timeLimit; i++) {
      const newV1 = new Vertex(
        v1.nodeId,
        v1.isDeparture,
        v1.time + i * ts.getTrainrun().getFrequency(),
        v1.trainrunId,
        tsId,
      );
      const newV2 = new Vertex(
        v2.nodeId,
        v2.isDeparture,
        v2.time + i * ts.getTrainrun().getFrequency(),
        v2.trainrunId,
        tsId,
      );
      const edge = new Edge(newV1, newV2, newV2.time - newV1.time);
      edges.push(edge);
    }
    if (previousTsId !== -1 && !reverseIterator) {
      tsSuccessor.set(previousTsId, tsId);
    }
    previousTsId = tsId;
  }
  return edges;
};

const buildConvenienceEdges = (
  nodes: Node[],
  verticesDepartureByTrainrunByNode: Map<number, Map<string, Vertex[]>>,
  verticesArrivalByTrainrunByNode: Map<number, Map<string, Vertex[]>>,
): Edge[] => {
  const edges: Edge[] = [];
  nodes.forEach((node) => {
    const nodeId = node.getId();
    // We add a single start and end vertex for each node, so we can compute shortest paths more easily.
    const srcVertex = new Vertex(nodeId, true);
    const tgtVertex = new Vertex(nodeId, false);
    // Going from one node to itself is free.
    const edge = new Edge(srcVertex, tgtVertex, 0);
    edges.push(edge);
    const departuresByTrainrun = verticesDepartureByTrainrunByNode.get(nodeId);
    if (departuresByTrainrun !== undefined) {
      departuresByTrainrun.forEach((departures) => {
        departures.forEach((departure) => {
          const edge = new Edge(srcVertex, departure, 0);
          edges.push(edge);
        });
      });
    }
    const arrivalsByTrainrun = verticesArrivalByTrainrunByNode.get(nodeId);
    if (arrivalsByTrainrun !== undefined) {
      arrivalsByTrainrun.forEach((arrivals) => {
        arrivals.forEach((arrival) => {
          const edge = new Edge(arrival, tgtVertex, 0);
          edges.push(edge);
        });
      });
    }
  });
  return edges;
};

const buildConnectionEdges = (
  nodes: Node[],
  verticesDepartureByTrainrunByNode: Map<number, Map<string, Vertex[]>>,
  verticesArrivalByTrainrunByNode: Map<number, Map<string, Vertex[]>>,
  connectionPenalty: number,
  tsSuccessor: Map<number, number>,
): Edge[] => {
  const tsPredecessor = new Map<number, number>();
  tsSuccessor.forEach((v, k) => {
    tsPredecessor.set(v, k);
  });
  const edges: Edge[] = [];
  nodes.forEach((node) => {
    const departuresByTrainrun = verticesDepartureByTrainrunByNode.get(node.getId());
    const arrivalsByTrainrun = verticesArrivalByTrainrunByNode.get(node.getId());
    if (departuresByTrainrun !== undefined && arrivalsByTrainrun !== undefined) {
      arrivalsByTrainrun.forEach((arrivals, arrivalTrainrunId) => {
        const [arrivalTrId, arrivalTsId] = JSON.parse(arrivalTrainrunId);
        arrivals.forEach((arrival) => {
          departuresByTrainrun.forEach((departures, departureTrainrunId) => {
            let minDepartureTime = arrival.time;
            const [departureTrId, departureTsId] = JSON.parse(departureTrainrunId);
            let successor = tsSuccessor;
            if (arrivalTrId < 0) {
              successor = tsPredecessor;
            }
            const connection =
              arrivalTrId !== departureTrId || successor.get(arrivalTsId) !== departureTsId;
            if (connection) {
              minDepartureTime += node.getConnectionTime();
            }
            // For each arrival and for each trainrun available, we only want to consider the first departure.
            // This could be a binary search but it does not seem to be worth it.
            const departure = departures.find((departure) => {
              return departure.time >= minDepartureTime;
            });
            if (departure !== undefined) {
              let cost = departure.time - arrival.time;
              if (connection) {
                cost += connectionPenalty;
              }
              const edge = new Edge(arrival, departure, cost);
              edges.push(edge);
            }
          });
        });
      });
    }
  });
  return edges;
};

const depthFirstSearch = (
  graph: Map<Vertex, [Vertex, number][]>,
  root: Vertex,
  visited: Set<Vertex>,
  res: Vertex[],
): void => {
  const key = root;
  visited.add(key);
  const neighbors = graph.get(key);
  if (neighbors !== undefined) {
    neighbors.forEach(([neighbor, _weight]) => {
      if (!visited.has(neighbor)) {
        depthFirstSearch(graph, neighbor, visited, res);
      }
    });
  }
  // Note that the order is important for topological sorting.
  res.push(root);
};
