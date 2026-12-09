import {
  NODE_MIN_HEIGHT,
  NODE_MIN_WIDTH,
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
    const virtualNode = createNode(drawNode);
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
});
