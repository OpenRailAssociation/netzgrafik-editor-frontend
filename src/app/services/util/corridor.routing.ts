import {
  DRAW_NODE_MIN_SIZE,
  NODE_PIN_SPAN,
  TRAINRUN_SECTION_PORT_SPAN_HORIZONTAL,
  TRAINRUN_SECTION_PORT_SPAN_VERTICAL,
} from "../../view/rastering/definitions";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {Vec2D} from "../../utils/vec2D";
import {OrthogonalTrainrunSectionRouter} from "./trainrunsection.orthogonal";
import {
  reorderNodePorts,
  type PortOrderingNeighbor,
  type PortOrderingPort,
} from "./port-ordering.algo";
import {
  SimpleTrainrunSectionRouter,
  TrainrunSectionRoutingNode,
  TrainrunSectionRoutingPort,
} from "./trainrunsection.routing";

const CORRIDOR_LABEL_MIN_SHARED_LENGTH = 96;
const CORRIDOR_LABEL_MAX_PERPENDICULAR_DISTANCE = 160;

export interface CorridorRouteParts {
  path: Vec2D[];
  linkPaths: Vec2D[][];
  transitionPaths: Vec2D[][];
}

export interface VirtualNodePassage {
  sectionId: number;
  trainrunId: number;
  previousPosition: Vec2D;
  nextPosition: Vec2D;
}

export interface VirtualNodePortIndices {
  incomingAlignment: PortAlignment;
  outgoingAlignment: PortAlignment;
  incomingPortIndex: number;
  outgoingPortIndex: number;
}

export interface VirtualNodeLayout {
  position: Vec2D;
  width: number;
  height: number;
  portIndicesBySectionId: Map<number, VirtualNodePortIndices>;
}

export interface VirtualRoutingWaypoint {
  position: Vec2D;
  width: number;
  height: number;
  incomingAlignment: PortAlignment;
  outgoingAlignment: PortAlignment;
  incomingPortIndex: number;
  outgoingPortIndex: number;
}

export interface CorridorEndpointRoutingPort {
  alignment: PortAlignment;
  positionIndex: number;
}

export interface CorridorEndpointRoutingPorts {
  source: CorridorEndpointRoutingPort;
  target: CorridorEndpointRoutingPort;
}

export class CorridorRouter {
  static routeSection(
    section: TrainrunSection,
    intermediateWaypoints: VirtualRoutingWaypoint[],
    useOrthogonal: boolean,
    endpointPorts?: CorridorEndpointRoutingPorts,
  ): CorridorRouteParts & {mainSegment: [Vec2D, Vec2D]} {
    const sourceNode = section.getSourceNode();
    const targetNode = section.getTargetNode();
    const route = this.routeThroughVirtualNodesWithParts(
      sourceNode,
      endpointPorts
        ? this.createVirtualPort(endpointPorts.source.alignment, endpointPorts.source.positionIndex)
        : sourceNode.getPort(section.getSourcePortId()),
      targetNode,
      endpointPorts
        ? this.createVirtualPort(endpointPorts.target.alignment, endpointPorts.target.positionIndex)
        : targetNode.getPort(section.getTargetPortId()),
      intermediateWaypoints,
      useOrthogonal,
    );
    return {...route, mainSegment: this.getMainSegment(route.path)};
  }

  static routeThroughVirtualNodes(
    sourceNode: TrainrunSectionRoutingNode,
    sourcePort: TrainrunSectionRoutingPort,
    targetNode: TrainrunSectionRoutingNode,
    targetPort: TrainrunSectionRoutingPort,
    waypoints: Vec2D[],
    useOrthogonal: boolean,
  ): Vec2D[] {
    return this.routeThroughVirtualNodesWithParts(
      sourceNode,
      sourcePort,
      targetNode,
      targetPort,
      this.createDefaultWaypoints(sourceNode, targetNode, waypoints),
      useOrthogonal,
    ).path;
  }

  static routeFreeCorridor(
    sourceNode: TrainrunSectionRoutingNode,
    targetNode: TrainrunSectionRoutingNode,
    intermediateNodes: Array<{position: Vec2D; width: number; height: number}>,
    useOrthogonal: boolean,
  ): CorridorRouteParts {
    const positions = [
      this.getNodeCenter(sourceNode),
      ...intermediateNodes.map((node) => node.position),
      this.getNodeCenter(targetNode),
    ];
    const waypoints = intermediateNodes.map((node, index): VirtualRoutingWaypoint => {
      const incomingAlignment = this.getPortAlignment(node.position, positions[index]);
      const outgoingAlignment = this.getPortAlignment(node.position, positions[index + 2]);
      const geometry = this.createVirtualNode({
        ...node,
        incomingAlignment,
        outgoingAlignment,
        incomingPortIndex: 0,
        outgoingPortIndex: 0,
      });
      return {
        ...node,
        incomingAlignment,
        outgoingAlignment,
        incomingPortIndex: this.getCenteredPortIndex(geometry, incomingAlignment),
        outgoingPortIndex: this.getCenteredPortIndex(geometry, outgoingAlignment),
      };
    });
    const sourceAlignment = this.getPortAlignment(positions[0], positions[1]);
    const targetAlignment = this.getPortAlignment(
      positions[positions.length - 1],
      positions[positions.length - 2],
    );
    return this.routeThroughVirtualNodesWithParts(
      sourceNode,
      this.createVirtualPort(
        sourceAlignment,
        this.getCenteredPortIndex(sourceNode, sourceAlignment),
      ),
      targetNode,
      this.createVirtualPort(
        targetAlignment,
        this.getCenteredPortIndex(targetNode, targetAlignment),
      ),
      waypoints,
      useOrthogonal,
    );
  }

  private static getCenteredPortIndex(
    node: TrainrunSectionRoutingNode,
    alignment: PortAlignment,
  ): number {
    return alignment === PortAlignment.Top || alignment === PortAlignment.Bottom
      ? node.getNodeWidth() / (2 * TRAINRUN_SECTION_PORT_SPAN_VERTICAL) - 0.5
      : (node.getNodeHeight() - node.getNodeTextAreaHeight()) /
          (2 * TRAINRUN_SECTION_PORT_SPAN_HORIZONTAL) -
          0.5;
  }

  static routeThroughVirtualNodesWithParts(
    sourceNode: TrainrunSectionRoutingNode,
    sourcePort: TrainrunSectionRoutingPort,
    targetNode: TrainrunSectionRoutingNode,
    targetPort: TrainrunSectionRoutingPort,
    waypoints: VirtualRoutingWaypoint[],
    useOrthogonal: boolean,
  ): CorridorRouteParts {
    const virtualNodes = waypoints.map((waypoint) => {
      return {
        geometry: this.createVirtualNode(waypoint),
        incomingPort: this.createVirtualPort(
          this.getPortAlignmentForWaypoint(waypoint, "incoming"),
          waypoint.incomingPortIndex,
        ),
        outgoingPort: this.createVirtualPort(
          this.getPortAlignmentForWaypoint(waypoint, "outgoing"),
          waypoint.outgoingPortIndex,
        ),
      };
    });

    const path: Vec2D[] = [];
    const linkPaths: Vec2D[][] = [];
    const transitionPaths: Vec2D[][] = [];
    for (let index = 0; index <= virtualNodes.length; index++) {
      const source = index === 0 ? sourceNode : virtualNodes[index - 1].geometry;
      const target = index === virtualNodes.length ? targetNode : virtualNodes[index].geometry;
      const fromPort = index === 0 ? sourcePort : virtualNodes[index - 1].outgoingPort;
      const toPort = index === virtualNodes.length ? targetPort : virtualNodes[index].incomingPort;
      let segment =
        index > 0 && index < virtualNodes.length
          ? this.routeBetweenVirtualNodes(source, fromPort, target, toPort)
          : SimpleTrainrunSectionRouter.routeTrainrunSection(source, fromPort, target, toPort);
      if (useOrthogonal && (index === 0 || index === virtualNodes.length)) {
        const [firstCorner, secondCorner] = OrthogonalTrainrunSectionRouter.getCornersForRoute(
          segment,
          source,
        );
        if (!Vec2D.equal(firstCorner, secondCorner)) {
          segment = [segment[0], segment[1], firstCorner, secondCorner, segment[2], segment[3]];
        }
      }
      linkPaths.push(segment);
      this.appendPath(path, segment);

      if (index < virtualNodes.length) {
        const virtualNode = virtualNodes[index];
        const transitionPath = SimpleTrainrunSectionRouter.routeTransition(
          virtualNode.geometry,
          virtualNode.incomingPort,
          virtualNode.outgoingPort,
        );
        transitionPaths.push(transitionPath);
        this.appendPath(path, transitionPath);
      }
    }

    return {path, linkPaths, transitionPaths};
  }

  private static routeBetweenVirtualNodes(
    source: TrainrunSectionRoutingNode,
    sourcePort: TrainrunSectionRoutingPort,
    target: TrainrunSectionRoutingNode,
    targetPort: TrainrunSectionRoutingPort,
  ): Vec2D[] {
    const start = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      source,
      sourcePort,
    );
    const end = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
      target,
      targetPort,
    );
    const dx = end.getX() - start.getX();
    const dy = end.getY() - start.getY();
    const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
    const straightX = (dx - Math.sign(dx) * diagonal) / 2;
    const straightY = (dy - Math.sign(dy) * diagonal) / 2;
    const points = [start];
    this.appendPath(points, [
      new Vec2D(start.getX() + straightX, start.getY() + straightY),
      new Vec2D(end.getX() - straightX, end.getY() - straightY),
      end,
    ]);
    return points;
  }

  static layoutVirtualNode(
    position: Vec2D,
    passages: VirtualNodePassage[],
    orderedNeighbor?: {position: Vec2D; portIndicesBySectionId: ReadonlyMap<number, number>},
  ): VirtualNodeLayout {
    const ports: PortOrderingPort[] = [];
    const transitions: Array<{
      getPortId1(): number;
      getPortId2(): number;
      getOppositePort(portId: number): number;
    }> = [];
    const neighbors = new Map<string, PortOrderingNeighbor>();
    const portIndicesBySectionId = new Map<number, VirtualNodePortIndices>();

    passages.forEach((passage) => {
      const incomingAlignment = this.getPortAlignment(position, passage.previousPosition);
      const outgoingAlignment = this.getPortAlignment(position, passage.nextPosition);
      const indices: VirtualNodePortIndices = {
        incomingAlignment,
        outgoingAlignment,
        incomingPortIndex: -1,
        outgoingPortIndex: -1,
      };
      portIndicesBySectionId.set(passage.sectionId, indices);
      const addPort = (
        alignment: PortAlignment,
        neighborPosition: Vec2D,
        role: "incoming" | "outgoing",
      ) => {
        const key = `${neighborPosition.getX()},${neighborPosition.getY()}`;
        let neighbor = neighbors.get(key);
        if (!neighbor) {
          const neighborId = neighbors.size + 1;
          neighbor = {
            getId: () => neighborId,
            getPositionX: () => neighborPosition.getX(),
            getPositionY: () => neighborPosition.getY(),
            getPorts: () =>
              orderedNeighbor && Vec2D.equal(neighborPosition, orderedNeighbor.position)
                ? [...orderedNeighbor.portIndicesBySectionId].map(([sectionId, index]) => ({
                    getTrainrunSectionId: () => sectionId,
                    getPositionIndex: () => index,
                  }))
                : [],
          };
          neighbors.set(key, neighbor);
        }
        const id = ports.length;
        ports.push({
          getId: () => id,
          getPositionAlignment: () => alignment,
          getPositionIndex: () =>
            role === "incoming" ? indices.incomingPortIndex : indices.outgoingPortIndex,
          setPositionIndex: (index) => {
            if (role === "incoming") {
              indices.incomingPortIndex = index;
            } else {
              indices.outgoingPortIndex = index;
            }
          },
          getTrainrunSectionId: () => passage.sectionId,
          getTrainrunSection: () => ({getTrainrunId: () => passage.trainrunId}),
          getOppositeNode: () => neighbor,
        });
        return id;
      };
      const incomingId = addPort(incomingAlignment, passage.previousPosition, "incoming");
      const outgoingId = addPort(outgoingAlignment, passage.nextPosition, "outgoing");
      transitions.push({
        getPortId1: () => incomingId,
        getPortId2: () => outgoingId,
        getOppositePort: (id) => (id === incomingId ? outgoingId : incomingId),
      });
    });

    const neighborKey = orderedNeighbor
      ? `${orderedNeighbor.position.getX()},${orderedNeighbor.position.getY()}`
      : null;
    const orderedNeighborId = neighborKey ? neighbors.get(neighborKey)?.getId() : undefined;
    reorderNodePorts(
      {
        getId: () => 0,
        getPorts: () => ports,
        getPort: (id) => {
          const port = ports[id];
          if (!port) {
            throw new Error(`Missing virtual-node port ${id}`);
          }
          return port;
        },
        getTransitions: () => transitions,
      },
      orderedNeighborId === undefined ? new Set() : new Set([orderedNeighborId]),
    );

    const portCounts = new Map<PortAlignment, number>();
    ports.forEach((port) => {
      const alignment = port.getPositionAlignment();
      portCounts.set(alignment, (portCounts.get(alignment) ?? 0) + 1);
    });

    const {width, height} = this.getVirtualNodeSize(portCounts);
    return {position: position.copy(), width, height, portIndicesBySectionId};
  }

  static alignAdjacentVirtualNodePorts(
    previous: VirtualNodeLayout,
    current: VirtualNodeLayout,
    previousPassages: VirtualNodePassage[],
    currentPassages: VirtualNodePassage[],
  ): void {
    const vertical =
      previous.position.getX() === current.position.getX() &&
      previous.position.getY() !== current.position.getY();
    const horizontal =
      previous.position.getY() === current.position.getY() &&
      previous.position.getX() !== current.position.getX();
    if (!vertical && !horizontal) return;

    const previousSide = this.getPortAlignment(previous.position, current.position);
    const currentSide = this.getPortAlignment(current.position, previous.position);
    const portAtNeighbor = (
      layout: VirtualNodeLayout,
      passage: VirtualNodePassage,
      neighbor: Vec2D,
      side: PortAlignment,
    ): number | undefined => {
      const ports = layout.portIndicesBySectionId.get(passage.sectionId);
      if (!ports) return undefined;
      if (Vec2D.equal(passage.previousPosition, neighbor) && ports.incomingAlignment === side) {
        return ports.incomingPortIndex;
      }
      if (Vec2D.equal(passage.nextPosition, neighbor) && ports.outgoingAlignment === side) {
        return ports.outgoingPortIndex;
      }
      return undefined;
    };
    const currentBySection = new Map(
      currentPassages.map((passage) => [passage.sectionId, passage]),
    );
    const shifts: number[] = [];
    const alignedPorts = new Map<string, number>();
    previousPassages.forEach((passage) => {
      const other = currentBySection.get(passage.sectionId);
      if (!other) return;
      const from = portAtNeighbor(previous, passage, current.position, previousSide);
      const to = portAtNeighbor(current, other, previous.position, currentSide);
      if (from === undefined || to === undefined) return;
      const previousSize = vertical ? previous.width : previous.height;
      const currentSize = vertical ? current.width : current.height;
      const role = Vec2D.equal(other.previousPosition, previous.position) ? "incoming" : "outgoing";
      alignedPorts.set(
        `${passage.sectionId}:${role}`,
        -previousSize / 2 + NODE_PIN_SPAN * (from + 0.5),
      );
      shifts.push(
        -previousSize / 2 +
          NODE_PIN_SPAN * (from + 0.5) -
          (-currentSize / 2 + NODE_PIN_SPAN * (to + 0.5)),
      );
    });
    if (shifts.length === 0) {
      return;
    }

    const originalSize = vertical ? current.width : current.height;
    if (shifts.some((shift) => shift !== shifts[0])) {
      const slotOrigin = alignedPorts.values().next().value;
      if (slotOrigin === undefined) return;
      const usedSlots = new Set(
        [...alignedPorts.values()].map((offset) => (offset - slotOrigin) / NODE_PIN_SPAN),
      );
      const otherPorts: Array<{key: string; index: number}> = [];
      current.portIndicesBySectionId.forEach((ports, sectionId) => {
        for (const role of ["incoming", "outgoing"] as const) {
          const alignment = role === "incoming" ? ports.incomingAlignment : ports.outgoingAlignment;
          const key = `${sectionId}:${role}`;
          if (alignment === currentSide && !alignedPorts.has(key)) {
            otherPorts.push({
              key,
              index: role === "incoming" ? ports.incomingPortIndex : ports.outgoingPortIndex,
            });
          }
        }
      });
      otherPorts.sort((a, b) => a.index - b.index);
      let lastSlot = Number.NEGATIVE_INFINITY;
      otherPorts.forEach(({key, index}) => {
        const offset = -originalSize / 2 + NODE_PIN_SPAN * (index + 0.5);
        const idealSlot = (offset - slotOrigin) / NODE_PIN_SPAN;
        let slot = Math.max(Math.round(idealSlot), lastSlot + 1);
        while (usedSlots.has(slot)) slot++;
        if (lastSlot === Number.NEGATIVE_INFINITY) {
          let lowerSlot = Math.floor(idealSlot);
          while (usedSlots.has(lowerSlot)) lowerSlot--;
          if (Math.abs(lowerSlot - idealSlot) < Math.abs(slot - idealSlot)) slot = lowerSlot;
        }
        usedSlots.add(slot);
        alignedPorts.set(key, slotOrigin + slot * NODE_PIN_SPAN);
        lastSlot = slot;
      });
      const requiredHalfSize = Math.max(
        originalSize / 2,
        ...[...alignedPorts.values()].map((offset) => Math.abs(offset) + NODE_PIN_SPAN / 2),
      );
      const size = Math.ceil((2 * requiredHalfSize) / NODE_PIN_SPAN) * NODE_PIN_SPAN;
      const expansion = (size - originalSize) / (2 * NODE_PIN_SPAN);
      current.portIndicesBySectionId.forEach((ports, sectionId) => {
        for (const role of ["incoming", "outgoing"] as const) {
          const alignment = role === "incoming" ? ports.incomingAlignment : ports.outgoingAlignment;
          const index = role === "incoming" ? ports.incomingPortIndex : ports.outgoingPortIndex;
          const offset = alignedPorts.get(`${sectionId}:${role}`);
          const onAxis = vertical
            ? alignment === PortAlignment.Top || alignment === PortAlignment.Bottom
            : alignment === PortAlignment.Left || alignment === PortAlignment.Right;
          const adjusted =
            offset !== undefined
              ? (offset + size / 2) / NODE_PIN_SPAN - 0.5
              : onAxis
                ? index + expansion
                : index;
          if (role === "incoming") ports.incomingPortIndex = adjusted;
          else ports.outgoingPortIndex = adjusted;
        }
      });
      if (vertical) current.width = size;
      else current.height = size;
      return;
    }
    if (shifts[0] === 0) return;
    let requiredHalfSize = originalSize / 2;
    current.portIndicesBySectionId.forEach((ports) => {
      const consider = (alignment: PortAlignment, index: number) => {
        if (alignment !== currentSide) return;
        const offset = -originalSize / 2 + NODE_PIN_SPAN * (index + 0.5) + shifts[0];
        requiredHalfSize = Math.max(requiredHalfSize, Math.abs(offset) + NODE_PIN_SPAN / 2);
      };
      consider(ports.incomingAlignment, ports.incomingPortIndex);
      consider(ports.outgoingAlignment, ports.outgoingPortIndex);
    });
    const size = Math.ceil((2 * requiredHalfSize) / NODE_PIN_SPAN) * NODE_PIN_SPAN;
    const expansion = (size - originalSize) / (2 * NODE_PIN_SPAN);
    const shift = shifts[0] / NODE_PIN_SPAN;
    current.portIndicesBySectionId.forEach((ports) => {
      const adjust = (alignment: PortAlignment, index: number) => {
        const onAxis = vertical
          ? alignment === PortAlignment.Top || alignment === PortAlignment.Bottom
          : alignment === PortAlignment.Left || alignment === PortAlignment.Right;
        return onAxis ? index + expansion + (alignment === currentSide ? shift : 0) : index;
      };
      ports.incomingPortIndex = adjust(ports.incomingAlignment, ports.incomingPortIndex);
      ports.outgoingPortIndex = adjust(ports.outgoingAlignment, ports.outgoingPortIndex);
    });
    if (vertical) current.width = size;
    else current.height = size;
  }

  static getVirtualNodeSize(portCounts: ReadonlyMap<PortAlignment, number>) {
    const verticalPortCount = Math.max(
      portCounts.get(PortAlignment.Top) ?? 0,
      portCounts.get(PortAlignment.Bottom) ?? 0,
    );
    const horizontalPortCount = Math.max(
      portCounts.get(PortAlignment.Left) ?? 0,
      portCounts.get(PortAlignment.Right) ?? 0,
    );
    return {
      width: Math.max(DRAW_NODE_MIN_SIZE, verticalPortCount * NODE_PIN_SPAN),
      height: Math.max(DRAW_NODE_MIN_SIZE, horizontalPortCount * NODE_PIN_SPAN),
    };
  }

  private static createDefaultWaypoints(
    sourceNode: TrainrunSectionRoutingNode,
    targetNode: TrainrunSectionRoutingNode,
    positions: Vec2D[],
  ): VirtualRoutingWaypoint[] {
    return positions.map((position, index) => {
      const previousPosition = index === 0 ? this.getNodeCenter(sourceNode) : positions[index - 1];
      const nextPosition =
        index === positions.length - 1 ? this.getNodeCenter(targetNode) : positions[index + 1];
      const incomingAlignment = this.getPortAlignment(position, previousPosition);
      const outgoingAlignment = this.getPortAlignment(position, nextPosition);
      return {
        position,
        width: DRAW_NODE_MIN_SIZE,
        height: DRAW_NODE_MIN_SIZE,
        incomingAlignment,
        outgoingAlignment,
        incomingPortIndex: 0,
        outgoingPortIndex: outgoingAlignment === incomingAlignment ? 1 : 0,
      };
    });
  }

  private static createVirtualNode(waypoint: VirtualRoutingWaypoint): TrainrunSectionRoutingNode {
    const x = waypoint.position.getX() - waypoint.width / 2;
    const y = waypoint.position.getY() - waypoint.height / 2;
    return {
      getPositionX: () => x,
      getPositionY: () => y,
      getNodeWidth: () => waypoint.width,
      getNodeHeight: () => waypoint.height,
      getNodeTextAreaHeight: () => 0,
    };
  }

  private static getPortAlignmentForWaypoint(
    waypoint: VirtualRoutingWaypoint,
    role: "incoming" | "outgoing",
  ): PortAlignment {
    return role === "incoming" ? waypoint.incomingAlignment : waypoint.outgoingAlignment;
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

  static getPortAlignment(position: Vec2D, otherPosition: Vec2D): PortAlignment {
    const delta = Vec2D.sub(otherPosition, position);
    if (Math.abs(delta.getX()) >= Math.abs(delta.getY())) {
      return delta.getX() >= 0 ? PortAlignment.Right : PortAlignment.Left;
    }
    return delta.getY() >= 0 ? PortAlignment.Bottom : PortAlignment.Top;
  }

  /**
   * Trims parallel main segments to the interval they all share, so the text placed
   * at the middle of each main segment ends up at the same position along the corridor.
   * Segments without enough shared length keep their own main segment.
   */
  static alignParallelMainSegments(
    segments: [Vec2D, Vec2D][],
    minSharedLength = CORRIDOR_LABEL_MIN_SHARED_LENGTH,
    maxPerpendicularDistance = CORRIDOR_LABEL_MAX_PERPENDICULAR_DISTANCE,
  ): [Vec2D, Vec2D][] {
    const result = segments.map(([start, end]) => [start.copy(), end.copy()] as [Vec2D, Vec2D]);
    const items = segments
      .map(([start, end], index) => {
        const horizontal = Math.abs(start.getY() - end.getY()) < 1;
        const vertical = Math.abs(start.getX() - end.getX()) < 1;
        if (horizontal === vertical) {
          return null;
        }
        const along = (point: Vec2D) => (horizontal ? point.getX() : point.getY());
        const perpendicular = (horizontal ? start.getY() : start.getX()) as number;
        return {
          index,
          horizontal,
          perpendicular,
          low: Math.min(along(start), along(end)),
          high: Math.max(along(start), along(end)),
        };
      })
      .filter((item) => item !== null)
      .sort((a, b) => b.high - b.low - (a.high - a.low));

    const assigned = new Set<number>();
    items.forEach((seed) => {
      if (assigned.has(seed.index)) {
        return;
      }
      const group = [seed];
      let low = seed.low;
      let high = seed.high;
      items.forEach((candidate) => {
        if (
          candidate === seed ||
          assigned.has(candidate.index) ||
          candidate.horizontal !== seed.horizontal ||
          Math.abs(candidate.perpendicular - seed.perpendicular) > maxPerpendicularDistance
        ) {
          return;
        }
        const nextLow = Math.max(low, candidate.low);
        const nextHigh = Math.min(high, candidate.high);
        if (nextHigh - nextLow >= minSharedLength) {
          group.push(candidate);
          low = nextLow;
          high = nextHigh;
        }
      });
      group.forEach((item) => assigned.add(item.index));
      if (group.length < 2) {
        return;
      }
      group.forEach((item) => {
        const [start, end] = result[item.index];
        const forward = item.horizontal ? start.getX() <= end.getX() : start.getY() <= end.getY();
        const set = (point: Vec2D, value: number) =>
          item.horizontal ? point.setData(value, point.getY()) : point.setData(point.getX(), value);
        set(start, forward ? low : high);
        set(end, forward ? high : low);
      });
    });
    return result;
  }

  private static appendPath(path: Vec2D[], nextPoints: Vec2D[]) {
    nextPoints.forEach((point) => {
      if (path.length === 0 || !Vec2D.equal(path[path.length - 1], point)) {
        path.push(point.copy());
      }
    });
  }

  // Collinear consecutive segments (e.g. across draw nodes) count as one straight run.
  private static getMainSegment(path: Vec2D[]): [Vec2D, Vec2D] {
    let mainSegment: [Vec2D, Vec2D] = [path[0], path[path.length - 1]];
    let longestRun = 0;
    let runStart = 0;
    for (let index = 1; index < path.length; index++) {
      const direction = Vec2D.sub(path[index], path[index - 1]);
      const length = Vec2D.norm(direction);
      const next =
        index + 1 < path.length ? Vec2D.sub(path[index + 1], path[index]) : new Vec2D(0, 0);
      const continues =
        Vec2D.norm(next) > 0 &&
        length > 0 &&
        Math.abs(direction.getX() * next.getY() - direction.getY() * next.getX()) <
          0.01 * length * Vec2D.norm(next) &&
        direction.getX() * next.getX() + direction.getY() * next.getY() > 0;
      if (length === 0 && runStart === index - 1) {
        runStart = index;
        continue;
      }
      if (!continues) {
        const runLength = Vec2D.norm(Vec2D.sub(path[index], path[runStart]));
        if (runLength > longestRun) {
          longestRun = runLength;
          mainSegment = [path[runStart], path[index]];
        }
        runStart = index;
      }
    }
    return [mainSegment[0].copy(), mainSegment[1].copy()];
  }
}
