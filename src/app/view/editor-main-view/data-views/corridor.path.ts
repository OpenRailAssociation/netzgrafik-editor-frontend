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
  const radii = [0];
  lengths.forEach((length) => radii.push(radii.at(-1)! + length));
  const radiusAt = radii.map(
    (distance) => (startWidth + (endWidth - startWidth) * (distance / total)) / 2,
  );
  const cross = (first: Vec2D, second: Vec2D) =>
    first.getX() * second.getY() - first.getY() * second.getX();
  let path = "";
  const appendJoinPolygon = (polygon: Vec2D[]) => {
    const area = polygon.reduce((sum, point, index) => {
      const next = polygon[(index + 1) % polygon.length];
      return sum + point.getX() * next.getY() - next.getX() * point.getY();
    }, 0);
    const ordered = area > 0 ? [...polygon].reverse() : polygon;
    path += `${ordered.map((point, index) => `${index ? "L" : "M"}${point.getX()},${point.getY()}`).join("")}Z`;
  };
  lengths.forEach((_, index) => {
    const start = points[index];
    const end = points[index + 1];
    const direction = Vec2D.normalize(Vec2D.sub(end, start));
    const normal = Vec2D.rot90(direction);
    const startRadius = radiusAt[index];
    const endRadius = radiusAt[index + 1];
    const corners = [
      Vec2D.add(start, Vec2D.scale(normal, startRadius)),
      Vec2D.add(end, Vec2D.scale(normal, endRadius)),
      Vec2D.sub(end, Vec2D.scale(normal, endRadius)),
      Vec2D.sub(start, Vec2D.scale(normal, startRadius)),
    ];
    path += `${corners.map((point, i) => `${i === 0 ? "M" : "L"}${point.getX()},${point.getY()}`).join("")}Z`;
    if (index === lengths.length - 1) {
      return;
    }
    const nextDirection = Vec2D.normalize(Vec2D.sub(points[index + 2], end));
    const turn = cross(direction, nextDirection);
    if (Math.abs(turn) < 1e-8 || endRadius === 0) {
      return;
    }

    const side = turn > 0 ? -1 : 1;
    const firstOffset = Vec2D.add(end, Vec2D.scale(Vec2D.rot90(direction), side * endRadius));
    const secondOffset = Vec2D.add(end, Vec2D.scale(Vec2D.rot90(nextDirection), side * endRadius));
    appendJoinPolygon([end, firstOffset, secondOffset]);
  });
  return path;
}

export function createCorridorBundlePath(routes: Vec2D[][], laneWidth: number): string {
  return routes.map((route) => createCorridorBandPath(route, laneWidth, laneWidth)).join("");
}

export function createCorridorBundleFillPath(routes: Vec2D[][]): string {
  const prepareRoute = (route: Vec2D[]) => {
    const points = route.filter(
      (point, index) => index === 0 || !Vec2D.equal(point, route[index - 1]),
    );
    const distances = [0];
    points
      .slice(1)
      .forEach((point, index) =>
        distances.push(distances[index] + Vec2D.norm(Vec2D.sub(point, points[index]))),
      );
    const total = distances.at(-1) ?? 0;
    return {points, fractions: total ? distances.map((distance) => distance / total) : []};
  };
  const triangle = (first: Vec2D, second: Vec2D, third: Vec2D) => {
    const area =
      (second.getX() - first.getX()) * (third.getY() - first.getY()) -
      (second.getY() - first.getY()) * (third.getX() - first.getX());
    if (area === 0) return "";
    // Match the band subpaths' winding so overlapping triangles cannot cut holes in them.
    const points = area < 0 ? [first, second, third] : [first, third, second];
    return (
      points.map((point, index) => `${index ? "L" : "M"}${point.getX()},${point.getY()}`).join("") +
      "Z"
    );
  };
  return routes
    .slice(1)
    .map((route, index) => {
      const first = prepareRoute(routes[index]);
      const second = prepareRoute(route);
      if (!first.fractions.length || !second.fractions.length) return "";
      const fractions = [...new Set([...first.fractions, ...second.fractions])].sort(
        (a, b) => a - b,
      );
      const sample = (prepared: ReturnType<typeof prepareRoute>) => {
        let index = 0;
        return (fraction: number) => {
          while (
            index < prepared.fractions.length - 2 &&
            fraction > prepared.fractions[index + 1]
          ) {
            index++;
          }
          const ratio =
            (fraction - prepared.fractions[index]) /
            (prepared.fractions[index + 1] - prepared.fractions[index]);
          const start = prepared.points[index];
          const end = prepared.points[index + 1];
          return Vec2D.add(start, Vec2D.scale(Vec2D.sub(end, start), ratio));
        };
      };
      const sampleFirst = sample(first);
      const sampleSecond = sample(second);
      const firstPoints = fractions.map(sampleFirst);
      const secondPoints = fractions.map(sampleSecond);
      return fractions
        .slice(1)
        .map(
          (_, i) =>
            triangle(firstPoints[i], firstPoints[i + 1], secondPoints[i]) +
            triangle(firstPoints[i + 1], secondPoints[i + 1], secondPoints[i]),
        )
        .join("");
    })
    .join("");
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
      : corridor.drawNodes.map(
          ({x, y, id, keepWhenUnused, trainrunSectionIds, shared, retainWhenEmpty}) => ({
            position: {x, y},
            ...(id === undefined ? {} : {id}),
            ...(keepWhenUnused === undefined ? {} : {keepWhenUnused}),
            ...(trainrunSectionIds === undefined ? {} : {trainrunSectionIds}),
            ...(shared === undefined ? {} : {shared}),
            ...(retainWhenEmpty === undefined ? {} : {retainWhenEmpty}),
          }),
        )),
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

    if (fromNodeId !== undefined && fromNodeId === toNodeId) {
      throw new Error(`Corridor endpoints must differ: ${fromNodeId}`);
    }
    if (fromNodeId !== undefined) {
      const segmentPoints = points.slice(segmentStartIndex, index + 1);
      const reversed = fromNodeId > toNodeId;
      const normalizedPoints = reversed ? segmentPoints.reverse() : segmentPoints;
      const sourceNodeId = Math.min(fromNodeId, toNodeId);
      const targetNodeId = Math.max(fromNodeId, toNodeId);
      const key = `${sourceNodeId}:${targetNodeId}`;
      if (segments.has(key)) {
        throw new Error(`Duplicate corridor segment ${key}`);
      }
      segments.set(key, {
        sourceNodeId,
        targetNodeId,
        sourcePosition: {...normalizedPoints[0].position},
        targetPosition: {...normalizedPoints[normalizedPoints.length - 1].position},
        drawNodes: normalizedPoints.slice(1, -1).map((point) => ({
          ...point.position,
          ...(point.id === undefined ? {} : {id: point.id}),
          ...(point.keepWhenUnused === undefined ? {} : {keepWhenUnused: point.keepWhenUnused}),
          ...(point.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...point.trainrunSectionIds]}),
          ...(point.shared === undefined ? {} : {shared: point.shared}),
          ...(point.retainWhenEmpty === undefined ? {} : {retainWhenEmpty: point.retainWhenEmpty}),
        })),
        ...(corridor.manual === undefined ? {} : {manual: corridor.manual}),
        ...(corridor.keepWhenUnused === undefined ? {} : {keepWhenUnused: corridor.keepWhenUnused}),
        ...(corridor.visualPath === undefined
          ? {}
          : {
              visualPath:
                reversed && corridor.visualPath
                  ? {drawNodeIds: [...corridor.visualPath.drawNodeIds].reverse()}
                  : corridor.visualPath,
            }),
        ...(corridor.visualTrainrunSectionPaths === undefined
          ? {}
          : {
              visualTrainrunSectionPaths: corridor.visualTrainrunSectionPaths.map((path) =>
                reversed ? {...path, drawNodeIds: [...path.drawNodeIds].reverse()} : path,
              ),
            }),
        ...(corridor.resourceId === undefined ? {} : {resourceId: corridor.resourceId}),
        ...(corridor.trainrunSectionIds === undefined
          ? {}
          : {trainrunSectionIds: [...corridor.trainrunSectionIds]}),
      });
    }
    segmentStartIndex = index;
  }

  return [...segments.values()];
}
