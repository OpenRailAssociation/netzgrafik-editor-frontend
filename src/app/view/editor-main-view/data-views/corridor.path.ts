import type {
  CorridorDto,
  CorridorPathPointDto,
} from "../../../data-structures/business.data.structures";

export function buildCorridorPaths(
  graph: Map<number, Set<number>>,
  endNodeIds: Set<number>,
): number[][] {
  const isBoundary = (nodeId: number) => graph.get(nodeId)?.size !== 2 || endNodeIds.has(nodeId);
  const visitedEdges = new Set<string>();
  const paths: number[][] = [];
  const edgeKey = (firstNodeId: number, secondNodeId: number) =>
    [Math.min(firstNodeId, secondNodeId), Math.max(firstNodeId, secondNodeId)].join(":");

  [...graph.keys()]
    .sort((a, b) => a - b)
    .forEach((startNodeId) => {
      if (!isBoundary(startNodeId)) {
        return;
      }
      [...graph.get(startNodeId)!]
        .sort((a, b) => a - b)
        .forEach((nextNodeId) => {
          if (visitedEdges.has(edgeKey(startNodeId, nextNodeId))) {
            return;
          }
          const path = [startNodeId, nextNodeId];
          visitedEdges.add(edgeKey(startNodeId, nextNodeId));
          let previousNodeId = startNodeId;
          let currentNodeId = nextNodeId;
          while (!isBoundary(currentNodeId)) {
            const next = [...graph.get(currentNodeId)!].find((nodeId) => nodeId !== previousNodeId);
            if (next === undefined || visitedEdges.has(edgeKey(currentNodeId, next))) {
              break;
            }
            visitedEdges.add(edgeKey(currentNodeId, next));
            path.push(next);
            previousNodeId = currentNodeId;
            currentNodeId = next;
          }
          paths.push(path);
        });
    });

  graph.forEach((neighbours, nodeId) => {
    neighbours.forEach((neighbourId) => {
      const key = edgeKey(nodeId, neighbourId);
      if (!visitedEdges.has(key)) {
        visitedEdges.add(key);
        paths.push([nodeId, neighbourId]);
      }
    });
  });
  return paths;
}

export function corridorPathToSegments(corridor: CorridorDto): CorridorDto[] {
  const points: CorridorPathPointDto[] = [
    {nodeId: corridor.sourceNodeId, position: corridor.sourcePosition},
    ...(corridor.pathPoints?.length
      ? corridor.pathPoints
      : corridor.drawNodes.map((position) => ({position}))),
    {nodeId: corridor.targetNodeId, position: corridor.targetPosition},
  ];
  const segments = new Map<string, CorridorDto>();
  let segmentStartIndex = 0;

  for (let index = 1; index < points.length; index++) {
    const fromNodeId = points[segmentStartIndex].nodeId;
    const toNodeId = points[index].nodeId;
    if (toNodeId === undefined) {
      continue;
    }

    if (fromNodeId !== undefined && fromNodeId !== toNodeId) {
      const segmentPoints = points.slice(segmentStartIndex, index + 1);
      const reversed = fromNodeId > toNodeId;
      const normalizedPoints = reversed ? segmentPoints.reverse() : segmentPoints;
      const sourceNodeId = Math.min(fromNodeId, toNodeId);
      const targetNodeId = Math.max(fromNodeId, toNodeId);
      const key = `${sourceNodeId}:${targetNodeId}`;
      if (!segments.has(key)) {
        segments.set(key, {
          sourceNodeId,
          targetNodeId,
          sourcePosition: {...normalizedPoints[0].position},
          targetPosition: {...normalizedPoints[normalizedPoints.length - 1].position},
          drawNodes: normalizedPoints.slice(1, -1).map((point) => ({...point.position})),
        });
      }
    }
    segmentStartIndex = index;
  }

  return [...segments.values()];
}
