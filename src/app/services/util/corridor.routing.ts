import {
  NODE_MIN_HEIGHT,
  NODE_MIN_WIDTH,
  NODE_TEXT_AREA_HEIGHT,
} from "../../view/rastering/definitions";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {Vec2D} from "../../utils/vec2D";
import {OrthogonalTrainrunSectionRouter} from "./trainrunsection.orthogonal";
import {
  SimpleTrainrunSectionRouter,
  TrainrunSectionRoutingNode,
  TrainrunSectionRoutingPort,
} from "./trainrunsection.routing";

interface VirtualRoutingNode {
  geometry: TrainrunSectionRoutingNode;
  incomingPort: TrainrunSectionRoutingPort;
  outgoingPort: TrainrunSectionRoutingPort;
}

export class CorridorRouter {
  static routeSection(
    section: TrainrunSection,
    intermediateWaypoints: Vec2D[],
    useOrthogonal: boolean,
  ): {path: Vec2D[]; mainSegment: [Vec2D, Vec2D]} {
    const sourceNode = section.getSourceNode();
    const targetNode = section.getTargetNode();
    const path = this.routeThroughVirtualNodes(
      sourceNode,
      sourceNode.getPort(section.getSourcePortId()),
      targetNode,
      targetNode.getPort(section.getTargetPortId()),
      intermediateWaypoints,
      useOrthogonal,
    );
    return {path, mainSegment: this.getMainSegment(path)};
  }

  static routeThroughVirtualNodes(
    sourceNode: TrainrunSectionRoutingNode,
    sourcePort: TrainrunSectionRoutingPort,
    targetNode: TrainrunSectionRoutingNode,
    targetPort: TrainrunSectionRoutingPort,
    waypoints: Vec2D[],
    useOrthogonal: boolean,
  ): Vec2D[] {
    const virtualNodes = waypoints.map((position, index) => {
      const previousPosition = index === 0 ? this.getNodeCenter(sourceNode) : waypoints[index - 1];
      const nextPosition =
        index === waypoints.length - 1 ? this.getNodeCenter(targetNode) : waypoints[index + 1];
      const incomingAlignment = this.getPortAlignment(position, previousPosition);
      const outgoingAlignment = this.getPortAlignment(position, nextPosition);
      return {
        geometry: this.createVirtualNode(position),
        incomingPort: this.createVirtualPort(incomingAlignment),
        outgoingPort: this.createVirtualPort(
          outgoingAlignment,
          outgoingAlignment === incomingAlignment ? 1 : 0,
        ),
      };
    });

    const path: Vec2D[] = [];
    for (let index = 0; index <= virtualNodes.length; index++) {
      const source = index === 0 ? sourceNode : virtualNodes[index - 1].geometry;
      const target = index === virtualNodes.length ? targetNode : virtualNodes[index].geometry;
      const fromPort = index === 0 ? sourcePort : virtualNodes[index - 1].outgoingPort;
      const toPort = index === virtualNodes.length ? targetPort : virtualNodes[index].incomingPort;
      let segment = SimpleTrainrunSectionRouter.routeTrainrunSection(
        source,
        fromPort,
        target,
        toPort,
      );
      if (useOrthogonal) {
        const [firstCorner, secondCorner] = OrthogonalTrainrunSectionRouter.getCornersForRoute(
          segment,
          source,
        );
        if (!Vec2D.equal(firstCorner, secondCorner)) {
          segment = [segment[0], segment[1], firstCorner, secondCorner, segment[2], segment[3]];
        }
      }
      this.appendPath(path, segment);

      if (index < virtualNodes.length) {
        const virtualNode = virtualNodes[index];
        this.appendPath(
          path,
          SimpleTrainrunSectionRouter.routeTransition(
            virtualNode.geometry,
            virtualNode.incomingPort,
            virtualNode.outgoingPort,
          ),
        );
      }
    }

    return path;
  }

  private static createVirtualNode(position: Vec2D): TrainrunSectionRoutingNode {
    const x = position.getX() - NODE_MIN_WIDTH / 2;
    const y = position.getY() - NODE_MIN_HEIGHT / 2;
    return {
      getPositionX: () => x,
      getPositionY: () => y,
      getNodeWidth: () => NODE_MIN_WIDTH,
      getNodeHeight: () => NODE_MIN_HEIGHT,
      getNodeTextAreaHeight: () => NODE_TEXT_AREA_HEIGHT,
    };
  }

  private static createVirtualPort(
    alignment: PortAlignment,
    positionIndex = 0,
  ): TrainrunSectionRoutingPort {
    return {
      getPositionAlignment: () => alignment,
      getPositionIndex: () => positionIndex,
    };
  }

  private static getNodeCenter(node: TrainrunSectionRoutingNode): Vec2D {
    return new Vec2D(
      node.getPositionX() + node.getNodeWidth() / 2,
      node.getPositionY() + node.getNodeHeight() / 2,
    );
  }

  private static getPortAlignment(position: Vec2D, otherPosition: Vec2D): PortAlignment {
    const delta = Vec2D.sub(otherPosition, position);
    if (Math.abs(delta.getX()) >= Math.abs(delta.getY())) {
      return delta.getX() >= 0 ? PortAlignment.Right : PortAlignment.Left;
    }
    return delta.getY() >= 0 ? PortAlignment.Bottom : PortAlignment.Top;
  }

  private static appendPath(path: Vec2D[], nextPoints: Vec2D[]) {
    nextPoints.forEach((point) => {
      if (path.length === 0 || !Vec2D.equal(path[path.length - 1], point)) {
        path.push(point.copy());
      }
    });
  }

  private static getMainSegment(path: Vec2D[]): [Vec2D, Vec2D] {
    let mainSegment: [Vec2D, Vec2D] = [path[0], path[path.length - 1]];
    let longestSegment = 0;
    for (let index = 1; index < path.length; index++) {
      const length = Vec2D.norm(Vec2D.sub(path[index], path[index - 1]));
      if (length > longestSegment) {
        longestSegment = length;
        mainSegment = [path[index - 1], path[index]];
      }
    }
    return [mainSegment[0].copy(), mainSegment[1].copy()];
  }
}
