import {
  buildCorridorPaths,
  corridorPathToSegments,
  createCorridorBandPath,
  createCorridorBundleFillPath,
  createCorridorBundlePath,
} from "./corridor.path";
import {Vec2D} from "../../../utils/vec2D";

describe("createCorridorBandPath", () => {
  it("uses each endpoint's width in a single filled path", () => {
    const path = createCorridorBandPath([new Vec2D(0, 0), new Vec2D(100, 0)], 80, 40);
    expect(path).toBe("M0,40L100,20L100,-20L0,-40Z");
  });

  it("fills overlapping bends without holes, including repeated points", () => {
    const data = createCorridorBandPath(
      [new Vec2D(0, 0), new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(100, 100)],
      20,
      20,
    );
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", data);
    svg.appendChild(path);
    document.body.appendChild(svg);
    expect(path.isPointInFill(new DOMPoint(95, 5))).toBe(true);
    expect(path.isPointInFill(new DOMPoint(105, -5))).toBe(true);
    expect(path.isPointInFill(new DOMPoint(95, -5))).toBe(true);
    expect(path.isPointInFill(new DOMPoint(105, 5))).toBe(true);
    expect(path.isPointInFill(new DOMPoint(115, -15))).toBe(false);
    svg.remove();
  });

  it("fills the outside corner of a bevelled bend in either direction", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(path);
    document.body.appendChild(svg);
    const cases = [
      {
        route: [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(100, 100)],
        interior: [new DOMPoint(102, -2), new DOMPoint(105, -2), new DOMPoint(108, -2)],
        exterior: new DOMPoint(111, -2),
      },
      {
        route: [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(200, 100)],
        interior: [new DOMPoint(102, -6)],
        exterior: new DOMPoint(110, -9),
      },
      {
        route: [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(100, -100)],
        interior: [new DOMPoint(102, 2)],
        exterior: new DOMPoint(111, 2),
      },
    ];
    cases.forEach(({route, interior, exterior}) => {
      [route, [...route].reverse()].forEach((points) => {
        path.setAttribute("d", createCorridorBandPath(points, 20, 20));
        interior.forEach((point) => {
          expect(path.isPointInFill(point))
            .withContext(`Missing fill at ${point.x},${point.y}`)
            .toBeTrue();
        });
        expect(path.isPointInFill(exterior)).toBeFalse();
      });
    });
    svg.remove();
  });

  it("uses a bounded join instead of a circular halo at a wide bend", () => {
    const data = createCorridorBandPath(
      [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(100, 100)],
      200,
      200,
    );
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", data);
    svg.appendChild(path);
    document.body.appendChild(svg);

    expect(data).not.toContain("A");
    expect(path.isPointInFill(new DOMPoint(120, -20))).toBe(true);
    expect(path.isPointInFill(new DOMPoint(175, -75))).toBe(false);

    svg.remove();
  });

  it("covers every lane in either direction without including an adjacent corridor", () => {
    const data = createCorridorBundlePath(
      [
        [new Vec2D(0, 0), new Vec2D(100, 0)],
        [new Vec2D(100, 32), new Vec2D(0, 32)],
        [new Vec2D(0, 64), new Vec2D(100, 64)],
      ],
      32,
    );
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", data);
    svg.appendChild(path);
    document.body.appendChild(svg);
    [0, 15, 17, 32, 47, 49, 64].forEach((y) => {
      expect(path.isPointInFill(new DOMPoint(50, y)))
        .withContext(`y=${y}`)
        .toBe(true);
    });
    expect(path.isPointInFill(new DOMPoint(50, 81))).toBe(false);
    svg.remove();
  });

  it("fills the interior of a multi-lane right-angle bend", () => {
    const routes = [
      [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(100, 100)],
      [new Vec2D(0, 32), new Vec2D(68, 32), new Vec2D(68, 100)],
    ];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.appendChild(path);
    document.body.appendChild(svg);
    [routes, [...routes].reverse(), routes.map((route) => [...route].reverse())].forEach(
      (orientedRoutes) => {
        path.setAttribute(
          "d",
          createCorridorBundlePath(orientedRoutes, 32) +
            createCorridorBundleFillPath(orientedRoutes),
        );
        expect(path.isPointInFill(new DOMPoint(80, 20))).toBeTrue();
        expect(path.isPointInFill(new DOMPoint(100, 0))).toBeTrue();
        expect(path.isPointInFill(new DOMPoint(68, 32))).toBeTrue();
        expect(path.isPointInFill(new DOMPoint(50, 80))).toBeFalse();
      },
    );
    svg.remove();
  });

  it("does not erase existing bands when train routes cross", () => {
    const routes = [
      [new Vec2D(0, 0), new Vec2D(100, 0), new Vec2D(150, 50)],
      [new Vec2D(0, 32), new Vec2D(70, 32), new Vec2D(150, -20)],
    ];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const lanes = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const bundle = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.append(lanes, bundle);
    document.body.appendChild(svg);
    [routes, [...routes].reverse(), routes.map((route) => [...route].reverse())].forEach(
      (orientedRoutes) => {
        lanes.setAttribute("d", createCorridorBundlePath(orientedRoutes, 32));
        bundle.setAttribute(
          "d",
          createCorridorBundlePath(orientedRoutes, 32) +
            createCorridorBundleFillPath(orientedRoutes),
        );
        const holes: string[] = [];
        for (let x = 1; x < 150; x += 2) {
          for (let y = -31; y < 64; y += 2) {
            const point = new DOMPoint(x, y);
            if (lanes.isPointInFill(point) && !bundle.isPointInFill(point)) {
              holes.push(`${x},${y}`);
            }
          }
        }
        expect(holes.length)
          .withContext(`First holes: ${holes.slice(0, 5)}`)
          .toBe(0);
      },
    );
    svg.remove();
  });
});

describe("buildCorridorPaths", () => {
  it("merges degree-two pass-through nodes", () => {
    const graph = new Map([
      [1, new Set([2])],
      [2, new Set([1, 3])],
      [3, new Set([2])],
    ]);

    expect(buildCorridorPaths(graph)).toEqual([[1, 2, 3]]);
  });

  it("splits degree-two paths at a train start or end", () => {
    const graph = new Map([
      [1, new Set([2])],
      [2, new Set([1, 3])],
      [3, new Set([2])],
    ]);

    expect(buildCorridorPaths(graph, new Set([2]))).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });

  it("supports networks while representing every node pair with one segment", () => {
    const graph = new Map([
      [1, new Set([2, 3, 4])],
      [2, new Set([1, 3, 4])],
      [3, new Set([1, 2])],
      [4, new Set([1, 2])],
    ]);

    const paths = buildCorridorPaths(graph);
    const segmentKeys = paths.flatMap((path) =>
      path.slice(1).map((nodeId, index) => {
        const [first, second] = [path[index], nodeId].sort((a, b) => a - b);
        return `${first}:${second}`;
      }),
    );

    expect(new Set(segmentKeys).size).toBe(segmentKeys.length);
    expect(new Set(segmentKeys)).toEqual(new Set(["1:2", "1:3", "1:4", "2:3", "2:4"]));
  });

  it("starts a separate corridor at every junction edge and continues through degree-two nodes", () => {
    const graph = new Map([
      [1, new Set([2])],
      [2, new Set([1, 3, 5])],
      [3, new Set([2, 4])],
      [4, new Set([3])],
      [5, new Set([2, 6])],
      [6, new Set([5])],
    ]);

    expect(buildCorridorPaths(graph)).toEqual([
      [1, 2],
      [2, 3, 4],
      [2, 5, 6],
    ]);
  });

  it("keeps all three segments at a three-way junction in separate corridors", () => {
    const graph = new Map([
      [1, new Set([2])],
      [2, new Set([1, 3, 4])],
      [3, new Set([2])],
      [4, new Set([2])],
    ]);

    expect(buildCorridorPaths(graph)).toEqual([
      [1, 2],
      [2, 3],
      [2, 4],
    ]);
  });
});

describe("corridorPathToSegments", () => {
  it("persists one canonical segment per edge and keeps each edge's draw nodes", () => {
    const segments = corridorPathToSegments({
      sourceNodeId: 3,
      targetNodeId: 1,
      sourcePosition: {x: 30, y: 0},
      targetPosition: {x: 10, y: 0},
      drawNodes: [],
      pathPoints: [{nodeId: 2, position: {x: 20, y: 0}}, {position: {x: 25, y: 5}}],
    });

    expect(segments).toEqual([
      {
        sourceNodeId: 2,
        targetNodeId: 3,
        sourcePosition: {x: 20, y: 0},
        targetPosition: {x: 30, y: 0},
        drawNodes: [],
      },
      {
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 10, y: 0},
        targetPosition: {x: 20, y: 0},
        drawNodes: [{x: 25, y: 5}],
      },
    ]);
  });

  it("keeps legacy geometry-only path points when expanding an old corridor", () => {
    expect(
      corridorPathToSegments({
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 20, y: 0},
        drawNodes: [{x: 10, y: 5}],
      }),
    ).toEqual([
      {
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 20, y: 0},
        drawNodes: [{x: 10, y: 5}],
      },
    ]);
  });

  it("preserves draw node attributes when splitting and reversing a path", () => {
    const segments = corridorPathToSegments({
      sourceNodeId: 3,
      targetNodeId: 1,
      sourcePosition: {x: 30, y: 0},
      targetPosition: {x: 10, y: 0},
      drawNodes: [],
      pathPoints: [
        {position: {x: 25, y: 5}, trainrunSectionIds: [8], shared: false, retainWhenEmpty: true},
        {nodeId: 2, position: {x: 20, y: 0}},
        {position: {x: 15, y: 5}, trainrunSectionIds: [], shared: true, retainWhenEmpty: false},
      ],
    });
    expect(segments.map((segment) => segment.drawNodes)).toEqual([
      [{x: 25, y: 5, trainrunSectionIds: [8], shared: false, retainWhenEmpty: true}],
      [{x: 15, y: 5, trainrunSectionIds: [], shared: true, retainWhenEmpty: false}],
    ]);
  });
});
