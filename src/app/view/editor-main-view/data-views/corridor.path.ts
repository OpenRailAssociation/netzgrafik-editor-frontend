import type {
  CorridorPathDto,
  CorridorPathPointDto,
} from "../../../data-structures/business.data.structures";
import {Vec2D} from "../../../utils/vec2D";

export function distanceToSegment(point: Vec2D, start: Vec2D, end: Vec2D): number {
  const segment = Vec2D.sub(end, start);
  const lengthSquared = segment.getX() ** 2 + segment.getY() ** 2;
  const fraction =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point.getX() - start.getX()) * segment.getX() +
              (point.getY() - start.getY()) * segment.getY()) /
              lengthSquared,
          ),
        );
  const projection = new Vec2D(
    start.getX() + fraction * segment.getX(),
    start.getY() + fraction * segment.getY(),
  );
  return Vec2D.norm(Vec2D.sub(point, projection));
}

export function createCorridorBandPath(
  route: Vec2D[],
  startWidth: number,
  endWidth: number,
): string {
  const points = route.filter(
    (point, index) => index === 0 || !Vec2D.equal(point, route[index - 1]),
  );
  if (points.length < 2) {
    return "";
  }
  const lengths = points
    .slice(1)
    .map((point, index) => Vec2D.norm(Vec2D.sub(point, points[index])));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let distance = 0;
  let path = "";
  lengths.forEach((length, index) => {
    const start = points[index];
    const end = points[index + 1];
    const normal = Vec2D.rot90(Vec2D.normalize(Vec2D.sub(end, start)));
    const startRadius = (startWidth + (endWidth - startWidth) * (distance / total)) / 2;
    distance += length;
    const endRadius = (startWidth + (endWidth - startWidth) * (distance / total)) / 2;
    const corners = [
      Vec2D.add(start, Vec2D.scale(normal, startRadius)),
      Vec2D.add(end, Vec2D.scale(normal, endRadius)),
      Vec2D.sub(end, Vec2D.scale(normal, endRadius)),
      Vec2D.sub(start, Vec2D.scale(normal, startRadius)),
    ];
    path += `${corners.map((point, i) => `${i === 0 ? "M" : "L"}${point.getX()},${point.getY()}`).join("")}Z`;
    if (index < lengths.length - 1) {
      const x = end.getX();
      const y = end.getY();
      path += `M${x + endRadius},${y}A${endRadius},${endRadius} 0 1,0 ${x - endRadius},${y}A${endRadius},${endRadius} 0 1,0 ${x + endRadius},${y}Z`;
    }
  });
  return path;
}

export function createCorridorBundlePath(routes: Vec2D[][], laneWidth: number): string {
  return routes.map((route) => createCorridorBandPath(route, laneWidth, laneWidth)).join("");
}

export function buildCorridorPaths(
  graph: Map<number, Set<number>>,
  endNodeIds: ReadonlySet<number> = new Set(),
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

export function corridorPathToSegments(corridor: CorridorPathDto): CorridorPathDto[] {
  const points: CorridorPathPointDto[] = [
    {nodeId: corridor.sourceNodeId, position: corridor.sourcePosition},
    ...(corridor.pathPoints?.length
      ? corridor.pathPoints
      : corridor.drawNodes.map(({x, y, trainrunSectionIds, shared, retainWhenEmpty}) => ({
          position: {x, y},
          ...(trainrunSectionIds === undefined ? {} : {trainrunSectionIds}),
          ...(shared === undefined ? {} : {shared}),
          ...(retainWhenEmpty === undefined ? {} : {retainWhenEmpty}),
        }))),
    {nodeId: corridor.targetNodeId, position: corridor.targetPosition},
  ];
  const segments = new Map<string, CorridorPathDto>();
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
          drawNodes: normalizedPoints.slice(1, -1).map((point) => ({
            ...point.position,
            ...(point.trainrunSectionIds === undefined
              ? {}
              : {trainrunSectionIds: [...point.trainrunSectionIds]}),
            ...(point.shared === undefined ? {} : {shared: point.shared}),
            ...(point.retainWhenEmpty === undefined
              ? {}
              : {retainWhenEmpty: point.retainWhenEmpty}),
          })),
          ...(corridor.manual === undefined ? {} : {manual: corridor.manual}),
          ...(corridor.resourceId === undefined ? {} : {resourceId: corridor.resourceId}),
          ...(corridor.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...corridor.trainrunSectionIds]}),
        });
      }
    }
    segmentStartIndex = index;
  }

  return [...segments.values()];
}
