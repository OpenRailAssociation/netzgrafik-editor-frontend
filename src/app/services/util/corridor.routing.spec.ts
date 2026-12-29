import {
  DRAW_NODE_MIN_SIZE,
  NODE_EDGE_WIDTH,
  NODE_MIN_HEIGHT,
  NODE_MIN_WIDTH,
  NODE_PIN_SPAN,
  NODE_TEXT_AREA_HEIGHT,
} from "../../view/rastering/definitions";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {Vec2D} from "../../utils/vec2D";
import {CorridorRouter, VirtualNodeLayout} from "./corridor.routing";
import {
  SimpleTrainrunSectionRouter,
  TrainrunSectionRoutingNode,
  TrainrunSectionRoutingPort,
} from "./trainrunsection.routing";

describe("virtual trainrun-section routing", () => {
  const createNode = (center: Vec2D): TrainrunSectionRoutingNode => {
    const x = center.getX() - NODE_MIN_WIDTH / 2;
    const y = center.getY() - NODE_MIN_HEIGHT / 2;
    return {
      getPositionX: () => x,
      getPositionY: () => y,
      getNodeWidth: () => NODE_MIN_WIDTH,
      getNodeHeight: () => NODE_MIN_HEIGHT,
      getNodeTextAreaHeight: () => NODE_TEXT_AREA_HEIGHT,
    };
  };
  const createPort = (alignment: PortAlignment, positionIndex = 0): TrainrunSectionRoutingPort => ({
    getPositionAlignment: () => alignment,
    getPositionIndex: () => positionIndex,
  });

  const source = createNode(new Vec2D(0, 0));
  const target = createNode(new Vec2D(320, 0));
  const sourcePort = createPort(PortAlignment.Right);
  const targetPort = createPort(PortAlignment.Left);
  const drawNode = new Vec2D(160, 80);

  it("routes free diagonal corridors from the appropriate centered node sides", () => {
    const cases = [
      {
        center: new Vec2D(400, 180),
        sourceSide: PortAlignment.Right,
        targetSide: PortAlignment.Left,
      },
      {
        center: new Vec2D(-400, 180),
        sourceSide: PortAlignment.Left,
        targetSide: PortAlignment.Right,
      },
      {
        center: new Vec2D(180, 400),
        sourceSide: PortAlignment.Bottom,
        targetSide: PortAlignment.Top,
      },
      {
        center: new Vec2D(180, -400),
        sourceSide: PortAlignment.Top,
        targetSide: PortAlignment.Bottom,
      },
    ];
    cases.forEach(({center, sourceSide, targetSide}) => {
      const end = createNode(center);
      const route = CorridorRouter.routeFreeCorridor(source, end, [], false).linkPaths[0];
      const index = (side: PortAlignment) =>
        side === PortAlignment.Top || side === PortAlignment.Bottom
          ? NODE_MIN_WIDTH / (2 * NODE_PIN_SPAN) - 0.5
          : (NODE_MIN_HEIGHT - NODE_TEXT_AREA_HEIGHT) / (2 * NODE_PIN_SPAN) - 0.5;
      const start = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
        source,
        createPort(sourceSide, index(sourceSide)),
      );
      const finish = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
        end,
        createPort(targetSide, index(targetSide)),
      );
      expect(route[0]).toEqual(start);
      expect(route[route.length - 1]).toEqual(finish);
      expect(route.length).toBeGreaterThan(2);
      if (sourceSide === PortAlignment.Left || sourceSide === PortAlignment.Right) {
        expect(route[1].getY()).toBe(start.getY());
      } else {
        expect(route[1].getX()).toBe(start.getX());
      }
    });
  });

  it("routes free corridors through multiple virtual nodes in either direction and style", () => {
    const end = createNode(new Vec2D(600, 300));
    const waypoints = [
      {position: new Vec2D(180, 0), width: 96, height: 36},
      {position: new Vec2D(400, 300), width: 128, height: 64},
    ];
    for (const orthogonal of [false, true]) {
      for (const reverse of [false, true]) {
        const nodes = reverse ? [...waypoints].reverse() : waypoints;
        const route = CorridorRouter.routeFreeCorridor(
          reverse ? end : source,
          reverse ? source : end,
          nodes,
          orthogonal,
        );
        expect(route.linkPaths.length).toBe(3);
        expect(route.transitionPaths.length).toBe(2);
        nodes.forEach((node, index) => {
          const incoming = route.linkPaths[index].at(-1);
          const outgoing = route.linkPaths[index + 1][0];
          for (const point of [incoming, outgoing]) {
            const dx = Math.abs(point.getX() - node.position.getX());
            const dy = Math.abs(point.getY() - node.position.getY());
            expect(
              (dx === node.width / 2 + NODE_EDGE_WIDTH && dy <= node.height / 2) ||
                (dy === node.height / 2 + NODE_EDGE_WIDTH && dx <= node.width / 2),
            ).toBeTrue();
          }
        });
        if (orthogonal) {
          expect(
            [route.linkPaths[0], route.linkPaths[2]].every((path) =>
              path.slice(1).every((point, index) => {
                const previous = path[index];
                return previous.getX() === point.getX() || previous.getY() === point.getY();
              }),
            ),
          ).toBeTrue();
        }
      }
    }
  });

  it("connects virtual nodes monotonically with horizontal, vertical or 45-degree segments", () => {
    const end = createNode(new Vec2D(640, 320));
    const waypoints = [
      {position: new Vec2D(180, 32), width: 96, height: 36},
      {position: new Vec2D(420, 220), width: 96, height: 36},
    ];
    for (const orthogonal of [false, true]) {
      for (const reverse of [false, true]) {
        const route = CorridorRouter.routeFreeCorridor(
          reverse ? end : source,
          reverse ? source : end,
          reverse ? [...waypoints].reverse() : waypoints,
          orthogonal,
        );
        const link = route.linkPaths[1];
        const first = link[0];
        const last = link[link.length - 1];
        link.slice(1).forEach((point, index) => {
          const previous = link[index];
          const dx = point.getX() - previous.getX();
          const dy = point.getY() - previous.getY();
          expect(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)).toBeTrue();
          expect(dx * (last.getX() - first.getX())).toBeGreaterThanOrEqual(0);
          expect(dy * (last.getY() - first.getY())).toBeGreaterThanOrEqual(0);
        });
        expect(link.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it("uses the same trainrun router to connect virtual node ports", () => {
    const virtualNode: TrainrunSectionRoutingNode = {
      ...createNode(drawNode),
      getPositionX: () => drawNode.getX() - DRAW_NODE_MIN_SIZE / 2,
      getPositionY: () => drawNode.getY() - DRAW_NODE_MIN_SIZE / 2,
      getNodeWidth: () => DRAW_NODE_MIN_SIZE,
      getNodeHeight: () => DRAW_NODE_MIN_SIZE,
      getNodeTextAreaHeight: () => 0,
    };
    const incomingPort = createPort(PortAlignment.Left);
    const outgoingPort = createPort(PortAlignment.Right);
    const path = CorridorRouter.routeThroughVirtualNodes(
      source,
      sourcePort,
      target,
      targetPort,
      [drawNode],
      false,
    );

    const sourcePosition = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      source,
      sourcePort,
    );
    const targetPosition = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      target,
      targetPort,
    );
    const incomingPosition =
      SimpleTrainrunSectionRouter.getPortPositionForTransitionAndConnectionRouting(
        virtualNode,
        incomingPort,
      );
    const outgoingPosition =
      SimpleTrainrunSectionRouter.getPortPositionForTransitionAndConnectionRouting(
        virtualNode,
        outgoingPort,
      );

    expect(path[0]).toEqual(sourcePosition);
    expect(path[path.length - 1]).toEqual(targetPosition);
    expect(path.some((point) => Vec2D.equal(point, incomingPosition))).toBe(true);
    expect(path.some((point) => Vec2D.equal(point, outgoingPosition))).toBe(true);
  });

  it("keeps a single route while exposing each side of a draw node as its own link", () => {
    const sourcePosition = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      source,
      sourcePort,
    );
    const targetPosition = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      target,
      targetPort,
    );
    const route = CorridorRouter.routeThroughVirtualNodesWithParts(
      source,
      sourcePort,
      target,
      targetPort,
      [
        {
          position: drawNode,
          width: NODE_MIN_WIDTH,
          height: NODE_MIN_HEIGHT,
          incomingAlignment: PortAlignment.Left,
          outgoingAlignment: PortAlignment.Right,
          incomingPortIndex: 0,
          outgoingPortIndex: 0,
        },
      ],
      false,
    );

    expect(route.linkPaths.length).toBe(2);
    expect(route.transitionPaths.length).toBe(1);
    expect(route.path[0]).toEqual(sourcePosition);
    expect(route.path[route.path.length - 1]).toEqual(targetPosition);
    expect(route.linkPaths[0][0]).toEqual(sourcePosition);
    expect(route.linkPaths[1][route.linkPaths[1].length - 1]).toEqual(targetPosition);
  });

  it("uses the orthogonal trainrun router around virtual node ports", () => {
    const path = CorridorRouter.routeThroughVirtualNodes(
      source,
      sourcePort,
      target,
      targetPort,
      [drawNode],
      true,
    );

    expect(
      path.slice(1).every((point, index) => {
        const previous = path[index];
        return previous.getX() === point.getX() || previous.getY() === point.getY();
      }),
    ).toBe(true);
  });

  it("routes an endpoint through the side facing its first corridor segment", () => {
    const bottomSourcePort = createPort(PortAlignment.Bottom, 1);
    const path = CorridorRouter.routeThroughVirtualNodes(
      source,
      bottomSourcePort,
      target,
      targetPort,
      [drawNode],
      false,
    );
    const expectedSourcePosition =
      SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
        source,
        bottomSourcePort,
      );

    expect(CorridorRouter.getPortAlignment(new Vec2D(100, 100), new Vec2D(100, 200))).toBe(
      PortAlignment.Bottom,
    );
    expect(path[0]).toEqual(expectedSourcePosition);
  });

  it("allocates spaced ports without a virtual node text area", () => {
    const layout = CorridorRouter.layoutVirtualNode(
      drawNode,
      [30, 10, 20].map((trainrunId) => ({
        sectionId: trainrunId,
        trainrunId,
        previousPosition: new Vec2D(0, drawNode.getY()),
        nextPosition: new Vec2D(320, drawNode.getY()),
      })),
    );

    expect(layout.width).toBe(DRAW_NODE_MIN_SIZE);
    expect(layout.height).toBe(3 * NODE_PIN_SPAN);
    expect(layout.portIndicesBySectionId.get(10)).toEqual({
      incomingAlignment: PortAlignment.Left,
      outgoingAlignment: PortAlignment.Right,
      incomingPortIndex: 0,
      outgoingPortIndex: 0,
    });
    expect(layout.portIndicesBySectionId.get(20)).toEqual({
      incomingAlignment: PortAlignment.Left,
      outgoingAlignment: PortAlignment.Right,
      incomingPortIndex: 1,
      outgoingPortIndex: 1,
    });
    expect(layout.portIndicesBySectionId.get(30)).toEqual({
      incomingAlignment: PortAlignment.Left,
      outgoingAlignment: PortAlignment.Right,
      incomingPortIndex: 2,
      outgoingPortIndex: 2,
    });
  });

  it("grows virtual-node width with top and bottom port counts", () => {
    const layout = CorridorRouter.layoutVirtualNode(
      drawNode,
      [4, 3, 2, 1].map((trainrunId) => ({
        sectionId: trainrunId,
        trainrunId,
        previousPosition: new Vec2D(drawNode.getX(), 0),
        nextPosition: new Vec2D(drawNode.getX(), 320),
      })),
    );

    expect(layout.width).toBe(4 * NODE_PIN_SPAN);
    expect(layout.height).toBe(DRAW_NODE_MIN_SIZE);
  });

  it("orders elbow ports using the normal node crossing rules", () => {
    const cases = [
      {previous: new Vec2D(0, 80), next: new Vec2D(160, 320)},
      {previous: new Vec2D(160, 0), next: new Vec2D(320, 80)},
    ];
    cases.forEach(({previous, next}) => {
      const layout = CorridorRouter.layoutVirtualNode(
        drawNode,
        [1, 2, 3].map((id) => ({
          sectionId: id,
          trainrunId: id,
          previousPosition: previous,
          nextPosition: next,
        })),
      );
      const first = layout.portIndicesBySectionId.get(1);
      const last = layout.portIndicesBySectionId.get(3);
      expect(first.incomingPortIndex - last.incomingPortIndex).toBe(
        last.outgoingPortIndex - first.outgoingPortIndex,
      );
      expect(Math.abs(first.incomingPortIndex - last.incomingPortIndex)).toBe(2);
    });
  });

  it("groups ports by neighboring side for a same-side turn", () => {
    const layout = CorridorRouter.layoutVirtualNode(
      drawNode,
      [1, 2, 3].map((id) => ({
        sectionId: id,
        trainrunId: id,
        previousPosition: new Vec2D(60, 400),
        nextPosition: new Vec2D(260, 400),
      })),
    );
    const ports = [1, 2, 3].map((id) => layout.portIndicesBySectionId.get(id));
    expect(ports.every((port) => port.incomingAlignment === PortAlignment.Bottom)).toBe(true);
    expect(ports.every((port) => port.outgoingAlignment === PortAlignment.Bottom)).toBe(true);
    expect(ports.map((port) => port.incomingPortIndex)).toEqual([0, 1, 2]);
    expect(ports.map((port) => port.outgoingPortIndex)).toEqual([5, 4, 3]);
  });

  it("preserves the sorted bundle between consecutive DrawNodes", () => {
    const firstPosition = new Vec2D(200, 200);
    const secondPosition = new Vec2D(400, 200);
    const ids = [1, 2, 3];
    const first = CorridorRouter.layoutVirtualNode(
      firstPosition,
      ids.map((id) => ({
        sectionId: id,
        trainrunId: id,
        previousPosition: new Vec2D(200, 0),
        nextPosition: secondPosition,
      })),
    );
    const firstOutgoing = new Map(
      ids.map((id) => [id, first.portIndicesBySectionId.get(id).outgoingPortIndex]),
    );
    const second = CorridorRouter.layoutVirtualNode(
      secondPosition,
      ids.map((id) => ({
        sectionId: id,
        trainrunId: id,
        previousPosition: firstPosition,
        nextPosition: new Vec2D(400, 400),
      })),
      {position: firstPosition, portIndicesBySectionId: firstOutgoing},
    );
    ids.forEach((id) => {
      expect(second.portIndicesBySectionId.get(id).incomingPortIndex).toBe(firstOutgoing.get(id));
    });
  });

  it("aligns a shared port across differently sized DrawNodes without overlapping ports", () => {
    for (const vertical of [true, false]) {
      for (const reverse of [true, false]) {
        const firstPosition = new Vec2D(0, 0);
        const secondPosition = vertical ? new Vec2D(0, 200) : new Vec2D(200, 0);
        const outside = vertical ? new Vec2D(0, -200) : new Vec2D(-200, 0);
        const firstPassage = {
          sectionId: 1,
          trainrunId: 1,
          previousPosition: reverse ? secondPosition : outside,
          nextPosition: reverse ? outside : secondPosition,
        };
        const secondPassage = {
          sectionId: 1,
          trainrunId: 1,
          previousPosition: reverse ? outside : firstPosition,
          nextPosition: reverse ? firstPosition : outside,
        };
        const first = CorridorRouter.layoutVirtualNode(firstPosition, [firstPassage]);
        const second = CorridorRouter.layoutVirtualNode(secondPosition, [secondPassage]);
        CorridorRouter.alignAdjacentVirtualNodePorts(
          first,
          second,
          [firstPassage],
          [secondPassage],
        );
        const firstPorts = first.portIndicesBySectionId.get(1);
        const secondPorts = second.portIndicesBySectionId.get(1);
        const from = reverse ? firstPorts.incomingPortIndex : firstPorts.outgoingPortIndex;
        const to = reverse ? secondPorts.outgoingPortIndex : secondPorts.incomingPortIndex;
        const firstSize = vertical ? first.width : first.height;
        const secondSize = vertical ? second.width : second.height;
        const offset = (size: number, index: number) => -size / 2 + NODE_PIN_SPAN * (index + 0.5);
        expect(offset(firstSize, from)).toBe(offset(secondSize, to));
        expect(Math.abs(secondPorts.incomingPortIndex - secondPorts.outgoingPortIndex)).toBe(1);
        expect(Math.abs(offset(secondSize, secondPorts.incomingPortIndex))).toBeLessThanOrEqual(
          (secondSize - NODE_PIN_SPAN) / 2,
        );
        expect(Math.abs(offset(secondSize, secondPorts.outgoingPortIndex))).toBeLessThanOrEqual(
          (secondSize - NODE_PIN_SPAN) / 2,
        );
      }
    }
  });

  it("aligns conflicting bundle lanes without overlapping other same-side ports", () => {
    for (const vertical of [true, false]) {
      for (const reverse of [true, false]) {
        const firstPosition = new Vec2D(0, 0);
        const secondPosition = vertical ? new Vec2D(0, 200) : new Vec2D(200, 0);
        const outside = vertical ? new Vec2D(0, -200) : new Vec2D(-200, 0);
        const firstPassages = [1, 2].map((id) => ({
          sectionId: id,
          trainrunId: id,
          previousPosition: reverse ? secondPosition : outside,
          nextPosition: reverse ? outside : secondPosition,
        }));
        const secondPassages = [1, 2].map((id) => ({
          sectionId: id,
          trainrunId: id,
          previousPosition: reverse ? outside : firstPosition,
          nextPosition: reverse ? firstPosition : outside,
        }));
        const first = CorridorRouter.layoutVirtualNode(firstPosition, firstPassages);
        const firstPort = (id: number) => {
          const port = first.portIndicesBySectionId.get(id);
          return reverse ? port.incomingPortIndex : port.outgoingPortIndex;
        };
        const second = CorridorRouter.layoutVirtualNode(secondPosition, secondPassages, {
          position: firstPosition,
          portIndicesBySectionId: new Map([1, 2].map((id) => [id, firstPort(id)])),
        });
        CorridorRouter.alignAdjacentVirtualNodePorts(first, second, firstPassages, secondPassages);
        const firstSize = vertical ? first.width : first.height;
        const secondSize = vertical ? second.width : second.height;
        const offset = (size: number, index: number) => -size / 2 + NODE_PIN_SPAN * (index + 0.5);
        for (const id of [1, 2]) {
          const port = second.portIndicesBySectionId.get(id);
          const index = reverse ? port.outgoingPortIndex : port.incomingPortIndex;
          expect(offset(secondSize, index)).toBe(offset(firstSize, firstPort(id)));
        }
        const ports = [...second.portIndicesBySectionId.values()]
          .flatMap((port) => [port.incomingPortIndex, port.outgoingPortIndex])
          .sort((a, b) => a - b);
        for (let i = 1; i < ports.length; i++) {
          expect(ports[i] - ports[i - 1]).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it("preserves fractional lane offsets through three consecutive DrawNodes", () => {
    const positions = [0, 200, 400].map((x) => new Vec2D(x, 0));
    const passages = positions.map((_, index) =>
      [1, 2].map((id) => ({
        sectionId: id,
        trainrunId: id,
        previousPosition: index === 0 ? new Vec2D(-200, 0) : positions[index - 1],
        nextPosition: index === 2 ? new Vec2D(600, 0) : positions[index + 1],
      })),
    );
    const layout = (index: number, height: number, incoming: number[], outgoing: number[]) =>
      ({
        position: positions[index],
        width: DRAW_NODE_MIN_SIZE,
        height,
        portIndicesBySectionId: new Map(
          [1, 2].map((id, i) => [
            id,
            {
              incomingAlignment: PortAlignment.Left,
              outgoingAlignment: PortAlignment.Right,
              incomingPortIndex: incoming[i],
              outgoingPortIndex: outgoing[i],
            },
          ]),
        ),
      }) satisfies VirtualNodeLayout;
    const first = layout(0, 5 * NODE_PIN_SPAN, [0, 2], [0, 2]);
    const second = layout(1, 6 * NODE_PIN_SPAN, [1, 0], [1, 0]);
    const third = layout(2, 4 * NODE_PIN_SPAN, [1, 0], [1, 0]);
    const offset = (node: VirtualNodeLayout, index: number) =>
      -node.height / 2 + NODE_PIN_SPAN * (index + 0.5);
    CorridorRouter.alignAdjacentVirtualNodePorts(first, second, passages[0], passages[1]);
    const firstConnection = [1, 2].map((id) =>
      offset(second, second.portIndicesBySectionId.get(id).incomingPortIndex),
    );
    expect(firstConnection).toEqual(
      [1, 2].map((id) => offset(first, first.portIndicesBySectionId.get(id).outgoingPortIndex)),
    );
    expect(
      [1, 2].some((id) => second.portIndicesBySectionId.get(id).incomingPortIndex % 1 !== 0),
    ).toBeTrue();
    CorridorRouter.alignAdjacentVirtualNodePorts(second, third, passages[1], passages[2]);
    expect(
      [1, 2].map((id) => offset(second, second.portIndicesBySectionId.get(id).incomingPortIndex)),
    ).toEqual(firstConnection);
    expect(
      [1, 2].map((id) => offset(third, third.portIndicesBySectionId.get(id).incomingPortIndex)),
    ).toEqual(
      [1, 2].map((id) => offset(second, second.portIndicesBySectionId.get(id).outgoingPortIndex)),
    );
  });

  it("reassigns both virtual ports when a DrawNode is moved around its neighbors", () => {
    const previousPosition = new Vec2D(0, 0);
    const nextPosition = new Vec2D(300, 0);
    const cases = [
      {position: new Vec2D(150, 200), incoming: PortAlignment.Top, outgoing: PortAlignment.Top},
      {
        position: new Vec2D(150, -200),
        incoming: PortAlignment.Bottom,
        outgoing: PortAlignment.Bottom,
      },
      {position: new Vec2D(150, 0), incoming: PortAlignment.Left, outgoing: PortAlignment.Right},
      {position: new Vec2D(-200, 0), incoming: PortAlignment.Right, outgoing: PortAlignment.Right},
    ];
    cases.forEach(({position, incoming, outgoing}) => {
      const layout = CorridorRouter.layoutVirtualNode(position, [
        {sectionId: 1, trainrunId: 1, previousPosition, nextPosition},
      ]);
      const ports = layout.portIndicesBySectionId.get(1);
      expect(ports.incomingAlignment).toBe(incoming);
      expect(ports.outgoingAlignment).toBe(outgoing);
    });
  });

  it("connects bottom virtual ports at the DrawNode boundary", () => {
    const height = 3 * NODE_PIN_SPAN;
    const route = CorridorRouter.routeThroughVirtualNodesWithParts(
      source,
      sourcePort,
      target,
      targetPort,
      [
        {
          position: drawNode,
          width: NODE_MIN_WIDTH,
          height,
          incomingAlignment: PortAlignment.Bottom,
          outgoingAlignment: PortAlignment.Right,
          incomingPortIndex: 0,
          outgoingPortIndex: 2,
        },
      ],
      false,
    );
    const incoming = route.transitionPaths[0][0];
    const incomingLinkEnd = route.linkPaths[0][route.linkPaths[0].length - 1];
    expect(incomingLinkEnd.getX()).toBe(incoming.getX());
    expect(incomingLinkEnd.getY()).toBe(incoming.getY() + NODE_EDGE_WIDTH);
    expect(incoming.getY()).toBe(drawNode.getY() + height / 2);
    const outgoing = route.transitionPaths[0][route.transitionPaths[0].length - 1];
    expect(route.linkPaths[1][0].getX()).toBe(outgoing.getX() + NODE_EDGE_WIDTH);
    expect(route.linkPaths[1][0].getY()).toBe(outgoing.getY());
  });
});

describe("alignParallelMainSegments", () => {
  const segment = (x1: number, y1: number, x2: number, y2: number): [Vec2D, Vec2D] => [
    new Vec2D(x1, y1),
    new Vec2D(x2, y2),
  ];
  const dto = (segments: [Vec2D, Vec2D][]) =>
    segments.map(([a, b]) => [a.getX(), a.getY(), b.getX(), b.getY()]);

  it("trims parallel segments to their shared interval and keeps direction", () => {
    const aligned = CorridorRouter.alignParallelMainSegments([
      segment(0, 0, 400, 0),
      segment(100, 32, 500, 32),
      segment(450, 64, 50, 64),
    ]);
    expect(dto(aligned)).toEqual([
      [100, 0, 400, 0],
      [100, 32, 400, 32],
      [400, 64, 100, 64],
    ]);
  });

  it("keeps segments that are not parallel or share too little length", () => {
    const input = [segment(0, 0, 400, 0), segment(380, 32, 800, 32), segment(0, 0, 0, 300)];
    expect(dto(CorridorRouter.alignParallelMainSegments(input))).toEqual(dto(input));
  });
});
