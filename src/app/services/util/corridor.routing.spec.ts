import {
  NODE_EDGE_WIDTH,
  NODE_MIN_HEIGHT,
  NODE_MIN_WIDTH,
  NODE_PIN_SPAN,
  NODE_TEXT_AREA_HEIGHT,
} from "../../view/rastering/definitions";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {Vec2D} from "../../utils/vec2D";
import {CorridorRouter} from "./corridor.routing";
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

  it("uses the same trainrun router to connect virtual node ports", () => {
    const virtualNode: TrainrunSectionRoutingNode = {
      ...createNode(drawNode),
      getPositionY: () => drawNode.getY() - (NODE_MIN_HEIGHT - NODE_TEXT_AREA_HEIGHT) / 2,
      getNodeHeight: () => NODE_MIN_HEIGHT - NODE_TEXT_AREA_HEIGHT,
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

    expect(layout.width).toBe(NODE_MIN_WIDTH);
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
    expect(layout.height).toBe(NODE_MIN_HEIGHT - NODE_TEXT_AREA_HEIGHT);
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
