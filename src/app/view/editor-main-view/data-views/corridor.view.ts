import * as d3 from "d3";
import {CorridorDto, CorridorPathPointDto} from "../../../data-structures/business.data.structures";
import {Node} from "../../../models/node.model";
import {TrainrunSection} from "../../../models/trainrunsection.model";
import {Vec2D} from "../../../utils/vec2D";
import {NODE_PIN_SPAN} from "../../rastering/definitions";
import {EditorMode} from "../../editor-menu/editor-mode";
import {StaticDomTags} from "./static.dom.tags";
import {D3Utils} from "./d3.utils";
import {buildCorridorPaths, corridorPathToSegments} from "./corridor.path";
import {CorridorRouter} from "../../../services/util/corridor.routing";
import {OrthogonalTrainrunSectionRouter} from "../../../services/util/trainrunsection.orthogonal";
import type {EditorView} from "./editor.view";

interface Corridor extends CorridorDto {
  key: string;
  points: Vec2D[];
  pathNodeIds: (number | null)[];
  sections: TrainrunSection[];
}

interface DrawNode {
  key: string;
  index: number;
  position: Vec2D;
}

interface CorridorEndpoint {
  key: string;
  corridorKey: string;
  side: "source" | "target";
  nodeId: number;
  position: Vec2D;
}

interface CorridorTransitionPin {
  key: string;
  corridorKey: string;
  nodeId: number;
  pointIndex: number;
  position: Vec2D;
  angle: number;
}

interface ActiveCorridorEndpointDrag {
  endpoint: CorridorEndpoint;
  position: Vec2D;
  fixedPosition: Vec2D;
}

interface ActiveCorridorTransitionPinDrag {
  pin: CorridorTransitionPin;
  startPosition: Vec2D;
  position: Vec2D;
  fromPosition: Vec2D;
  toPosition: Vec2D;
}

interface ActiveDrawNodeCreation {
  corridorKey: string;
  hasMoved: boolean;
  position: Vec2D;
}

interface CorridorSegmentGeometry {
  fromNodeId: number;
  points: CorridorPathPointDto[];
}

const CORRIDOR_COLOR = "#d3e1ec";
const TRAINRUN_COLORS = ["#eb0000", "#ff7d00", "#008a3c", "#1473e6", "#7b3fb5", "#00a4a6"];
const CORRIDOR_LANE_SPACING = 9;
const CORRIDOR_PIN_SNAP_RADIUS = NODE_PIN_SPAN * 1.25;
const CORRIDOR_PIN_RADIUS = 5;
const CORRIDOR_PIN_HIT_RADIUS = 12;
const CORRIDOR_TRANSITION_PIN_RADIUS = 9;
const CORRIDOR_TRANSITION_PIN_HIT_RADIUS = 14;
const CORRIDOR_TRANSITION_HEXAGON_POINTS = Array.from({length: 6}, (_, index) => {
  const angle = (index * Math.PI) / 3;
  return `${Math.cos(angle) * CORRIDOR_TRANSITION_PIN_RADIUS},${Math.sin(angle) * CORRIDOR_TRANSITION_PIN_RADIUS}`;
}).join(" ");

export class CorridorView {
  private backgroundGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private interactionGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private handleGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private corridors = new Map<string, Corridor>();
  private selectedCorridorKey: string | null = null;
  private hoveredCorridorKey: string | null = null;
  private selectedDrawNodeKey: string | null = null;
  private previewStartNodeId: number | null = null;
  private previewPosition: Vec2D | null = null;
  private currentTrainrunSections: TrainrunSection[] = [];
  private activeHandleDragStartPosition: Vec2D | null = null;
  private activeEndpointDrag: ActiveCorridorEndpointDrag | null = null;
  private activeTransitionPinDrag: ActiveCorridorTransitionPinDrag | null = null;
  private activeDrawNodeCreation: ActiveDrawNodeCreation | null = null;
  private corridorDragStartPoints: Vec2D[] | null = null;
  private interactionWarning: {position: Vec2D; message: string} | null = null;
  private active = false;

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.active || this.isTextInput(event.target)) {
      return;
    }

    if (event.key === "Escape" && this.selectedDrawNodeKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.deleteSelectedDrawNode();
      return;
    }
    if (event.key === "Escape" && this.selectedCorridorKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.clearSelection();
      return;
    }

    if (event.key !== "Delete" && event.key !== "Backspace") {
      return;
    }

    if (this.selectedDrawNodeKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.deleteSelectedDrawNode();
    } else if (this.selectedCorridorKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.deleteSelectedCorridor();
    }
  };

  constructor(private readonly editorView: EditorView) {}

  setBackgroundGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.backgroundGroup = group.attr("class", "corridor-editor-background");
  }

  setInteractionGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.interactionGroup = group.attr("class", "corridor-editor-interaction");
  }

  setHandleGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.handleGroup = group.attr("class", "corridor-editor-handles");
  }

  clearSelection() {
    if (!this.selectedCorridorKey && !this.selectedDrawNodeKey) {
      return;
    }
    this.selectedCorridorKey = null;
    this.selectedDrawNodeKey = null;
    this.interactionWarning = null;
    this.renderCorridors();
  }

  setActive(active: boolean) {
    if (this.active === active) {
      return;
    }
    this.active = active;
    if (active) {
      window.addEventListener("keydown", this.onKeyDown, true);
    } else {
      window.removeEventListener("keydown", this.onKeyDown, true);
      this.selectedDrawNodeKey = null;
      this.activeDrawNodeCreation = null;
      this.renderDrawNodePreview();
      this.interactionWarning = null;
      this.cancelPreviewLine();
    }
  }

  display(trainrunSections: TrainrunSection[]) {
    this.currentTrainrunSections = trainrunSections;
    this.updateCorridors(trainrunSections);
    if (this.editorView.editorMode !== EditorMode.CorridorEditing) {
      this.backgroundGroup.attr("display", "none");
      this.interactionGroup.attr("display", "none");
      this.handleGroup.attr("display", "none");
      return;
    }

    this.backgroundGroup.attr("display", null);
    this.interactionGroup.attr("display", null);
    this.handleGroup.attr("display", null);
    this.renderCorridors();
  }

  prepareRouting(trainrunSections: TrainrunSection[]) {
    this.currentTrainrunSections = trainrunSections;
    this.updateCorridors(trainrunSections);
    this.applyCorridorRoutes();
  }

  enablePointerEvents() {
    this.interactionGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.handleGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
  }

  startPreviewLine(event: MouseEvent, startNode: Node) {
    if (!this.active || !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
    this.interactionWarning = null;
    this.previewStartNodeId = startNode.getId();
    this.previewPosition = this.nodeCenter(startNode);
    this.renderPreviewLine();
    event.stopPropagation();
  }

  updatePreviewLine(event: MouseEvent): boolean {
    if (this.previewStartNodeId === null || !this.interactionGroup?.node()) {
      return false;
    }
    const pointer = d3.pointer(event, this.interactionGroup.node());
    this.previewPosition = new Vec2D(pointer[0], pointer[1]);
    this.renderPreviewLine();
    return true;
  }

  finishPreviewLine(endNode: Node): boolean {
    if (this.previewStartNodeId === null) {
      return false;
    }

    const startNodeId = this.previewStartNodeId;
    this.cancelPreviewLine();
    if (startNodeId === endNode.getId()) {
      return true;
    }

    const existingCorridor = this.findCorridorForEdge(startNodeId, endNode.getId());
    if (existingCorridor) {
      this.selectCorridor(existingCorridor);
      return true;
    }

    const corridor = this.createCorridor(startNodeId, endNode.getId());
    this.corridors.set(corridor.key, corridor);
    this.persistTopology();
    this.updateCorridors(this.currentTrainrunSections);
    this.persistTopology();
    this.selectedCorridorKey =
      this.findCorridorForEdge(startNodeId, endNode.getId())?.key ?? corridor.key;
    this.selectedDrawNodeKey = null;
    this.renderCorridors();
    this.editorView.refreshTrainrunSections();
    return true;
  }

  cancelPreviewLine() {
    this.previewStartNodeId = null;
    this.previewPosition = null;
    this.interactionGroup?.selectAll("path.corridor-preview").remove();
  }

  private findCorridorForEdge(firstNodeId: number, secondNodeId: number): Corridor | null {
    const edgeKey = this.corridorKey(firstNodeId, secondNodeId);
    return (
      [...this.corridors.values()].find((corridor) => {
        const nodeIds = this.getCorridorNodeIds(corridor);
        return nodeIds
          .slice(1)
          .some((nodeId, index) => this.corridorKey(nodeIds[index], nodeId) === edgeKey);
      }) ?? null
    );
  }

  private showInteractionWarning(position: Vec2D, message: string) {
    this.interactionWarning = {position: position.copy(), message};
    this.renderInteractionWarning();
  }

  private renderInteractionWarning() {
    if (!this.interactionGroup) {
      return;
    }
    const warning = this.interactionWarning ? [this.interactionWarning] : [];
    const join = this.interactionGroup
      .selectAll<SVGGElement, (typeof warning)[number]>("g.corridor-interaction-warning")
      .data(warning);
    join.exit().remove();
    const enter = join
      .enter()
      .append("g")
      .attr("class", "corridor-interaction-warning")
      .attr("pointer-events", "none");
    enter.append("rect").attr("rx", 4);
    enter.append("text");
    const merged = enter.merge(join);
    merged.attr(
      "transform",
      ({position}) => `translate(${position.getX()},${position.getY() - 24})`,
    );
    merged
      .select<SVGRectElement>("rect")
      .attr("x", ({message}) => -Math.max(180, message.length * 7 + 20) / 2)
      .attr("y", -14)
      .attr("width", ({message}) => Math.max(180, message.length * 7 + 20))
      .attr("height", 28)
      .attr("fill", "#fff4e5")
      .attr("stroke", "#b54708");
    merged
      .select<SVGTextElement>("text")
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "central")
      .attr("font-size", 12)
      .attr("font-weight", 600)
      .attr("fill", "#7a2e0e")
      .text(({message}) => message);
  }

  insertNodeOnCorridor(node: Node) {
    this.updateCorridors(this.currentTrainrunSections);
    const position = this.nodeCenter(node);
    let nearest: {corridor: Corridor; segmentIndex: number; distance: number} | null = null;
    this.corridors.forEach((corridor) => {
      for (let index = 0; index < corridor.points.length - 1; index++) {
        const distance = this.distanceToSegment(
          position,
          corridor.points[index],
          corridor.points[index + 1],
        );
        if (!nearest || distance < nearest.distance) {
          nearest = {corridor, segmentIndex: index, distance};
        }
      }
    });

    if (!nearest || nearest.distance > NODE_PIN_SPAN * 1.25) {
      return;
    }

    const {corridor, segmentIndex} = nearest;
    const sourcePathIndex = this.findPreviousNodePointIndex(corridor, segmentIndex);
    const targetPathIndex = this.findNextNodePointIndex(corridor, segmentIndex + 1);
    const sourceNodeId = this.getNodeIdAtPathIndex(corridor, sourcePathIndex);
    const targetNodeId = this.getNodeIdAtPathIndex(corridor, targetPathIndex);
    if (sourceNodeId === null || targetNodeId === null) {
      return;
    }
    const edgeKey = this.corridorKey(sourceNodeId, targetNodeId);
    const oldSections = corridor.sections.filter(
      (section) =>
        this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === edgeKey,
    );
    corridor.points.splice(segmentIndex + 1, 0, position);
    corridor.pathNodeIds.splice(segmentIndex, 0, node.getId());
    this.persistTopology();

    oldSections.forEach((section) => {
      if (!this.editorView.replaceIntermediateStopWithNode) {
        throw new Error("Trainrun stop replacement callback is not bound");
      }
      this.editorView.replaceIntermediateStopWithNode(section.getId(), 0, node.getId());
    });
    this.editorView.refreshTrainrunSections();
  }

  private updateCorridors(trainrunSections: TrainrunSection[]) {
    const sectionGroups = d3.group(trainrunSections, (section) =>
      this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()),
    );
    const storedCorridors = this.editorView
      .getTopologyData()
      .corridors.map((corridor) => this.normalizeCorridor(corridor));
    const graph = new Map<number, Set<number>>();
    const addEdge = (firstNodeId: number, secondNodeId: number) => {
      if (firstNodeId === secondNodeId) {
        return;
      }
      if (!graph.has(firstNodeId)) {
        graph.set(firstNodeId, new Set());
      }
      if (!graph.has(secondNodeId)) {
        graph.set(secondNodeId, new Set());
      }
      graph.get(firstNodeId).add(secondNodeId);
      graph.get(secondNodeId).add(firstNodeId);
    };
    trainrunSections.forEach((section) =>
      addEdge(section.getSourceNodeId(), section.getTargetNodeId()),
    );
    storedCorridors.forEach((corridor) => {
      const nodeIds = this.getCorridorNodeIds(corridor);
      nodeIds.slice(1).forEach((nodeId, index) => addEdge(nodeIds[index], nodeId));
    });

    const segmentGeometry = this.getStoredSegmentGeometry(storedCorridors);
    const endNodeIds = new Set<number>();
    trainrunSections.forEach((section) => {
      [section.getSourceNodeId(), section.getTargetNodeId()].forEach((nodeId) => {
        const node = this.editorView.getNodeFromId(nodeId);
        if (node.isEndNode(section)) {
          endNodeIds.add(nodeId);
        }
      });
    });
    const nextCorridors = new Map<string, Corridor>();
    buildCorridorPaths(graph, endNodeIds).forEach((nodeIds) => {
      const pathPoints: CorridorPathPointDto[] = [];
      let sourcePosition: {x: number; y: number} | null = null;
      let targetPosition: {x: number; y: number} | null = null;
      for (let index = 0; index < nodeIds.length - 1; index++) {
        const fromNodeId = nodeIds[index];
        const toNodeId = nodeIds[index + 1];
        const edgeKey = this.corridorKey(fromNodeId, toNodeId);
        const stored = segmentGeometry.get(edgeKey);
        const segment =
          stored && stored.fromNodeId === fromNodeId
            ? stored.points
            : stored
              ? [...stored.points].reverse()
              : this.createDefaultSegment(fromNodeId, toNodeId);
        if (index === 0) {
          sourcePosition = {...segment[0].position};
        }
        pathPoints.push(...segment.slice(1, -1));
        if (index < nodeIds.length - 2) {
          pathPoints.push({...segment[segment.length - 1], nodeId: toNodeId});
        } else {
          targetPosition = {...segment[segment.length - 1].position};
        }
      }
      if (!sourcePosition || !targetPosition) {
        return;
      }
      const dto = this.normalizeCorridor({
        sourceNodeId: nodeIds[0],
        targetNodeId: nodeIds[nodeIds.length - 1],
        sourcePosition,
        targetPosition,
        drawNodes: pathPoints
          .filter((point) => point.nodeId === undefined)
          .map((point) => ({...point.position})),
        pathPoints,
      });
      const key = this.corridorPathKey(this.getCorridorNodeIds(dto));
      const sectionKeys = new Set(
        nodeIds.slice(1).map((nodeId, index) => this.corridorKey(nodeIds[index], nodeId)),
      );
      const sections = [...sectionKeys].flatMap(
        (sectionKey) => sectionGroups.get(sectionKey) ?? [],
      );
      const corridor: Corridor = {
        ...dto,
        key,
        points: [
          new Vec2D(dto.sourcePosition.x, dto.sourcePosition.y),
          ...(dto.pathPoints ?? []).map((point) => new Vec2D(point.position.x, point.position.y)),
          new Vec2D(dto.targetPosition.x, dto.targetPosition.y),
        ],
        pathNodeIds: (dto.pathPoints ?? []).map((point) => point.nodeId ?? null),
        sections,
      };
      this.updateCorridorEndpoints(corridor);
      nextCorridors.set(key, corridor);
    });

    this.corridors = nextCorridors;
    this.persistTopology();
    if (!this.selectedCorridorKey || !this.corridors.has(this.selectedCorridorKey)) {
      this.selectedCorridorKey = null;
    }
    if (!this.hoveredCorridorKey || !this.corridors.has(this.hoveredCorridorKey)) {
      this.hoveredCorridorKey = null;
    }
  }

  private createCorridor(
    firstNodeId: number,
    secondNodeId: number,
    firstPosition = this.nodeCenter(this.editorView.getNodeFromId(firstNodeId)),
    secondPosition = this.nodeCenter(this.editorView.getNodeFromId(secondNodeId)),
    pathPoints: CorridorPathPointDto[] = [],
  ): Corridor {
    const dto = this.normalizeCorridor({
      sourceNodeId: firstNodeId,
      targetNodeId: secondNodeId,
      sourcePosition: firstPosition.toPointDto(),
      targetPosition: secondPosition.toPointDto(),
      drawNodes: pathPoints
        .filter((point) => point.nodeId === undefined)
        .map((point) => ({...point.position})),
      pathPoints,
    });
    const key = this.corridorPathKey(this.getCorridorNodeIds(dto));
    return {
      ...dto,
      key,
      points: [
        new Vec2D(dto.sourcePosition.x, dto.sourcePosition.y),
        ...(dto.pathPoints ?? []).map((point) => new Vec2D(point.position.x, point.position.y)),
        new Vec2D(dto.targetPosition.x, dto.targetPosition.y),
      ],
      pathNodeIds: (dto.pathPoints ?? []).map((point) => point.nodeId ?? null),
      sections: [],
    };
  }

  private normalizeCorridor(corridor: CorridorDto): CorridorDto {
    const pathPoints: CorridorPathPointDto[] = corridor.pathPoints?.length
      ? corridor.pathPoints.map((point) => ({
          ...point,
          position: {...point.position},
        }))
      : corridor.drawNodes.map((position) => ({
          position: {...position},
        }));
    const dto: CorridorDto = {
      ...corridor,
      sourcePosition: corridor.sourcePosition ?? this.getNodePosition(corridor.sourceNodeId),
      targetPosition: corridor.targetPosition ?? this.getNodePosition(corridor.targetNodeId),
      drawNodes: pathPoints
        .filter((point) => point.nodeId === undefined)
        .map((point) => ({...point.position})),
      pathPoints,
    };
    const nodeIds = this.getCorridorNodeIds(dto);
    if (this.compareNodePaths(nodeIds, [...nodeIds].reverse()) <= 0) {
      return dto;
    }
    return {
      sourceNodeId: dto.targetNodeId,
      targetNodeId: dto.sourceNodeId,
      sourcePosition: dto.targetPosition,
      targetPosition: dto.sourcePosition,
      drawNodes: [...dto.drawNodes].reverse(),
      pathPoints: [...(dto.pathPoints ?? [])].reverse(),
    };
  }

  private updateCorridorEndpoints(corridor: Corridor) {
    if (this.hasNode(corridor.sourceNodeId)) {
      corridor.points[0] = this.nodeCenter(this.editorView.getNodeFromId(corridor.sourceNodeId));
      corridor.sourcePosition = corridor.points[0].toPointDto();
    }
    if (this.hasNode(corridor.targetNodeId)) {
      corridor.points[corridor.points.length - 1] = this.nodeCenter(
        this.editorView.getNodeFromId(corridor.targetNodeId),
      );
      corridor.targetPosition = corridor.points[corridor.points.length - 1].toPointDto();
    }
    corridor.pathNodeIds.forEach((nodeId, index) => {
      if (nodeId !== null && this.hasNode(nodeId)) {
        corridor.points[index + 1] = this.nodeCenter(this.editorView.getNodeFromId(nodeId));
      }
    });
  }

  private persistTopology() {
    const segments = new Map<string, CorridorDto>();
    this.corridors.forEach((corridor) => {
      corridorPathToSegments(this.toDto(corridor)).forEach((segment) => {
        const key = this.corridorKey(segment.sourceNodeId, segment.targetNodeId);
        if (!segments.has(key)) {
          segments.set(key, segment);
        }
      });
    });
    const corridors = [...segments.values()].sort(
      (first, second) =>
        first.sourceNodeId - second.sourceNodeId || first.targetNodeId - second.targetNodeId,
    );
    this.editorView.setTopologyData({corridors});
  }

  private toDto(corridor: Corridor): CorridorDto {
    return {
      sourceNodeId: corridor.sourceNodeId,
      targetNodeId: corridor.targetNodeId,
      sourcePosition: corridor.points[0].toPointDto(),
      targetPosition: corridor.points[corridor.points.length - 1].toPointDto(),
      drawNodes: corridor.points
        .slice(1, -1)
        .flatMap((point, index) =>
          corridor.pathNodeIds[index] === null ? [point.toPointDto()] : [],
        ),
      pathPoints: corridor.points.slice(1, -1).map((point, index) => ({
        position: point.toPointDto(),
        ...(corridor.pathNodeIds[index] === null ? {} : {nodeId: corridor.pathNodeIds[index]}),
      })),
    };
  }

  private corridorKey(sourceNodeId: number, targetNodeId: number): string {
    return [Math.min(sourceNodeId, targetNodeId), Math.max(sourceNodeId, targetNodeId)].join(":");
  }

  private corridorPathKey(nodeIds: number[]): string {
    const reversedNodeIds = [...nodeIds].reverse();
    const canonicalNodeIds =
      this.compareNodePaths(nodeIds, reversedNodeIds) <= 0 ? nodeIds : reversedNodeIds;
    return canonicalNodeIds.length === 2
      ? this.corridorKey(canonicalNodeIds[0], canonicalNodeIds[1])
      : canonicalNodeIds.join(":");
  }

  private getCorridorNodeIds(corridor: CorridorDto): number[] {
    return [
      corridor.sourceNodeId,
      ...(corridor.pathPoints ?? [])
        .map((point) => point.nodeId)
        .filter((nodeId): nodeId is number => nodeId !== undefined),
      corridor.targetNodeId,
    ];
  }

  private compareNodePaths(first: number[], second: number[]): number {
    for (let index = 0; index < Math.min(first.length, second.length); index++) {
      if (first[index] !== second[index]) {
        return first[index] - second[index];
      }
    }
    return first.length - second.length;
  }

  private getStoredSegmentGeometry(corridors: CorridorDto[]): Map<string, CorridorSegmentGeometry> {
    const segments = new Map<string, CorridorSegmentGeometry>();
    corridors.forEach((corridor) => {
      const points: CorridorPathPointDto[] = [
        {nodeId: corridor.sourceNodeId, position: corridor.sourcePosition},
        ...(corridor.pathPoints ?? []),
        {nodeId: corridor.targetNodeId, position: corridor.targetPosition},
      ];
      let segmentStartIndex = 0;
      for (let index = 1; index < points.length; index++) {
        const fromNodeId = points[segmentStartIndex].nodeId;
        const toNodeId = points[index].nodeId;
        if (toNodeId === undefined) {
          continue;
        }
        if (fromNodeId !== undefined && fromNodeId !== toNodeId) {
          const key = this.corridorKey(fromNodeId, toNodeId);
          if (!segments.has(key)) {
            segments.set(key, {
              fromNodeId,
              points: points.slice(segmentStartIndex, index + 1),
            });
          }
        }
        segmentStartIndex = index;
      }
    });
    return segments;
  }

  private createDefaultSegment(fromNodeId: number, toNodeId: number): CorridorPathPointDto[] {
    return [
      {nodeId: fromNodeId, position: this.getNodePosition(fromNodeId)},
      {nodeId: toNodeId, position: this.getNodePosition(toNodeId)},
    ];
  }

  private findPreviousNodePointIndex(corridor: Corridor, fromIndex: number): number {
    for (let index = fromIndex; index >= 0; index--) {
      if (this.getNodeIdAtPathIndex(corridor, index) !== null) {
        return index;
      }
    }
    return 0;
  }

  private findNextNodePointIndex(corridor: Corridor, fromIndex: number): number {
    for (let index = fromIndex; index < corridor.points.length; index++) {
      if (this.getNodeIdAtPathIndex(corridor, index) !== null) {
        return index;
      }
    }
    return corridor.points.length - 1;
  }

  private getNodeIdAtPathIndex(corridor: Corridor, pointIndex: number): number | null {
    if (pointIndex === 0) {
      return corridor.sourceNodeId;
    }
    if (pointIndex === corridor.points.length - 1) {
      return corridor.targetNodeId;
    }
    return corridor.pathNodeIds[pointIndex - 1] ?? null;
  }

  private renderCorridors() {
    const corridors = [...this.corridors.values()];
    this.applyCorridorRoutes();

    const backgroundJoin = this.backgroundGroup
      .selectAll<SVGGElement, Corridor>("g.corridor-band-group")
      .data(corridors, (corridor) => corridor.key);
    backgroundJoin.exit().remove();
    const backgroundEnter = backgroundJoin.enter().append("g").attr("class", "corridor-band-group");
    backgroundEnter.append("path").attr("class", "corridor-band");
    const backgroundMerged = backgroundEnter.merge(backgroundJoin);
    backgroundMerged.each((corridor, index, groups) => {
      const selected = corridor.key === this.selectedCorridorKey;
      d3.select(groups[index])
        .select<SVGPathElement>("path.corridor-band")
        .attr("d", this.getCorridorPath(corridor))
        .attr("fill", "none")
        .attr("stroke", CORRIDOR_COLOR)
        .attr("stroke-width", this.getCorridorBandWidth(corridor))
        .attr("stroke-linecap", "round")
        .attr("stroke-linejoin", "round")
        .attr("opacity", 0.65)
        .classed("selected", selected)
        .classed("hover", corridor.key === this.hoveredCorridorKey);
    });

    this.renderTrainruns(corridors);
    this.renderInteractionPaths(corridors);
    this.renderDrawNodes();
    this.renderEndpoints(corridors);
    this.renderTransitionPins(corridors);
    this.renderPreviewLine();
    this.renderInteractionWarning();
    this.enablePointerEvents();
  }

  private renderTrainruns(corridors: Corridor[]) {
    const visibleSections = corridors.flatMap((corridor) =>
      corridor.sections.filter((section) =>
        this.editorView.trainrunSectionsView.filterTrainrunSectionToDisplay(section),
      ),
    );
    const join = this.backgroundGroup
      .selectAll<SVGGElement, TrainrunSection>("g.corridor-trainrun")
      .data(visibleSections, (section) => String(section.getId()));
    join.exit().remove();
    const enter = join.enter().append("g").attr("class", "corridor-trainrun");
    enter.append("path").attr("fill", "none").attr("stroke-width", 2);
    enter
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "central")
      .attr("font-size", 9)
      .attr("font-weight", 600)
      .attr("paint-order", "stroke")
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 2)
      .attr("stroke-linejoin", "round")
      .attr("pointer-events", "none");
    const merged = enter.merge(join);
    merged
      .select<SVGPathElement>("path")
      .attr("d", (section) => this.linePath(this.getTrainrunRoutePath(section)))
      .attr("stroke", (section) => this.getTrainrunColor(section))
      .attr("opacity", 0.25);
    merged
      .select<SVGTextElement>("text")
      .attr("x", (section) => this.getTrainrunLabelPosition(section).getX())
      .attr("y", (section) => this.getTrainrunLabelPosition(section).getY())
      .attr("fill", (section) => this.getTrainrunColor(section))
      .attr("opacity", 0.25)
      .text((section) => section.getTrainrun().getTitle());
  }

  private renderInteractionPaths(corridors: Corridor[]) {
    const pathJoin = this.interactionGroup
      .selectAll<SVGPathElement, Corridor>("path.corridor-hit-area")
      .data(corridors, (corridor) => corridor.key);
    pathJoin.exit().remove();
    pathJoin
      .enter()
      .append("path")
      .attr("class", "corridor-hit-area")
      .attr("fill", "none")
      .attr("stroke", "transparent")
      .attr("stroke-width", 22)
      .attr("pointer-events", "stroke")
      .style("cursor", "grab")
      .on("mouseover", (_, corridor) => {
        this.hoveredCorridorKey = corridor.key;
        this.backgroundGroup
          .selectAll<SVGPathElement, Corridor>("path.corridor-band")
          .classed("hover", (item) => item.key === corridor.key);
      })
      .on("mouseout", (_, corridor) => {
        if (this.hoveredCorridorKey === corridor.key) {
          this.hoveredCorridorKey = null;
          this.backgroundGroup
            .selectAll<SVGPathElement, Corridor>("path.corridor-band")
            .classed("hover", false);
        }
      })
      .on("click", (event: MouseEvent, corridor) => {
        event.stopPropagation();
        this.toggleCorridorSelection(corridor);
      })
      .on("dblclick", (event: MouseEvent, corridor) => {
        event.stopPropagation();
        const pointer = d3.pointer(event, this.interactionGroup.node());
        this.insertDrawNode(corridor, new Vec2D(pointer[0], pointer[1]));
      })
      .merge(pathJoin)
      .attr("d", (corridor) => this.getCorridorPath(corridor))
      .call(
        d3
          .drag<SVGPathElement, Corridor>()
          .container(() => this.interactionGroup.node())
          .clickDistance(3)
          .on("start", (event, corridor) => {
            event.sourceEvent.stopPropagation();
            this.corridorDragStartPoints =
              event.sourceEvent instanceof MouseEvent && event.sourceEvent.shiftKey
                ? corridor.points.map((point) => point.copy())
                : null;
            if (this.corridorDragStartPoints) {
              this.selectedCorridorKey = corridor.key;
              this.selectedDrawNodeKey = null;
              this.renderDrawNodes();
            }
            this.activeDrawNodeCreation = this.corridorDragStartPoints
              ? null
              : {corridorKey: corridor.key, hasMoved: false, position: new Vec2D(event.x, event.y)};
            this.renderDrawNodePreview();
          })
          .on("drag", (event, corridor) => {
            if (this.activeDrawNodeCreation?.corridorKey === corridor.key) {
              if (!this.activeDrawNodeCreation.hasMoved) {
                this.activeDrawNodeCreation.hasMoved = true;
                this.selectedCorridorKey = corridor.key;
                this.selectedDrawNodeKey = null;
                this.renderDrawNodes();
              }
              this.activeDrawNodeCreation.position.setData(event.x, event.y);
              this.renderDrawNodePreview();
            } else if (this.corridorDragStartPoints) {
              corridor.points.slice(1, -1).forEach((point, index) => {
                if (corridor.pathNodeIds[index] === null) {
                  point.setData(point.getX() + event.dx, point.getY() + event.dy);
                }
              });
              this.renderCorridors();
            }
          })
          .on("end", (event, corridor) => {
            const drawNodeCreation = this.activeDrawNodeCreation;
            this.activeDrawNodeCreation = null;
            this.renderDrawNodePreview();
            const startPoints = this.corridorDragStartPoints;
            this.corridorDragStartPoints = null;
            if (drawNodeCreation?.corridorKey === corridor.key) {
              if (!drawNodeCreation.hasMoved) {
                return;
              }
              const position = new Vec2D(event.x, event.y);
              if (!this.findNodeContainingPosition(position)) {
                this.insertDrawNode(corridor, position);
              }
              return;
            }
            if (this.wasDroppedOnCanvas(event.sourceEvent)) {
              if (!this.deleteCorridor(corridor) && startPoints) {
                corridor.points.forEach((point, index) => {
                  point.setData(startPoints[index].getX(), startPoints[index].getY());
                });
                this.renderCorridors();
              }
            } else {
              this.persistTopology();
              this.editorView.refreshTrainrunSections();
            }
          }),
      );
  }

  private renderDrawNodes() {
    const corridor = this.selectedCorridorKey
      ? this.corridors.get(this.selectedCorridorKey)
      : undefined;
    const drawNodes: DrawNode[] =
      corridor?.points.slice(1, -1).flatMap((position, index) =>
        corridor.pathNodeIds[index] === null
          ? [
              {
                key: `${corridor.key}:${index + 1}`,
                index: index + 1,
                position,
              },
            ]
          : [],
      ) ?? [];

    const join = this.interactionGroup
      .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .data(drawNodes, (drawNode) => drawNode.key);
    join.exit().remove();
    const enter = join.enter().append("g").attr("class", "corridor-drawnode");
    enter.append("circle").attr("r", 8).attr("fill", "#ffffff").attr("stroke", "#00a4a6");
    const merged = enter.merge(join);
    merged.attr(
      "transform",
      (drawNode) => `translate(${drawNode.position.getX()},${drawNode.position.getY()})`,
    );
    merged
      .select<SVGCircleElement>("circle")
      .attr("fill", (drawNode) =>
        drawNode.key === this.selectedDrawNodeKey ? "#00a4a6" : "#ffffff",
      )
      .attr("r", (drawNode) => (drawNode.key === this.selectedDrawNodeKey ? 10 : 8))
      .style("cursor", "move")
      .on("click", (event: MouseEvent, drawNode) => {
        event.stopPropagation();
        this.selectedDrawNodeKey = drawNode.key;
        this.renderDrawNodes();
      })
      .call(
        d3
          .drag<SVGCircleElement, DrawNode>()
          .container(() => this.interactionGroup.node())
          .on("start", (event) => event.sourceEvent.stopPropagation())
          .on("drag", (event, drawNode) => {
            const selectedCorridor = this.corridors.get(this.selectedCorridorKey);
            const point = selectedCorridor?.points[drawNode.index];
            if (point) {
              point.setData(event.x, event.y);
              this.renderCorridors();
            }
          })
          .on("end", (event, drawNode) => {
            const corridor = this.corridors.get(this.selectedCorridorKey);
            if (corridor && this.findNodeContainingPosition(new Vec2D(event.x, event.y))) {
              this.removeDrawNode(corridor, drawNode.index);
              return;
            }
            this.persistTopology();
            this.editorView.refreshTrainrunSections();
          }),
      );
    this.enablePointerEvents();
  }

  private renderDrawNodePreview() {
    const preview = this.activeDrawNodeCreation?.hasMoved ? [this.activeDrawNodeCreation] : [];
    this.interactionGroup
      .selectAll<SVGCircleElement, ActiveDrawNodeCreation>("circle.corridor-drawnode-preview")
      .data(preview)
      .join("circle")
      .attr("class", "corridor-drawnode-preview")
      .attr("cx", ({position}) => position.getX())
      .attr("cy", ({position}) => position.getY())
      .attr("r", 6)
      .attr("fill", "#00a4a6")
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none");
  }

  private renderEndpoints(corridors: Corridor[]) {
    const endpoints = corridors.flatMap((corridor) => {
      if (corridor.sourceNodeId === corridor.targetNodeId) {
        return [];
      }
      return (["source", "target"] as const).map((side) => {
        const key = `${corridor.key}:${side}`;
        const nodeId = side === "source" ? corridor.sourceNodeId : corridor.targetNodeId;
        const activeDrag = this.activeEndpointDrag;
        return {
          key,
          corridorKey: corridor.key,
          side,
          nodeId,
          position:
            activeDrag?.endpoint.key === key
              ? activeDrag.position
              : this.getEndpointPosition(corridor, side),
        };
      });
    });
    this.handleGroup
      .selectAll<SVGCircleElement, CorridorEndpoint>("circle.corridor-endpoint-hit-area")
      .data(endpoints, (endpoint) => endpoint.key)
      .join("circle")
      .attr("class", "corridor-endpoint-hit-area")
      .attr("cx", (endpoint) => endpoint.position.getX())
      .attr("cy", (endpoint) => endpoint.position.getY())
      .attr("r", CORRIDOR_PIN_HIT_RADIUS)
      .attr("fill", "transparent")
      .attr("pointer-events", "all")
      .style("cursor", "grab")
      .on("click", (event: MouseEvent, endpoint) => {
        event.stopPropagation();
        const corridor = this.corridors.get(endpoint.corridorKey);
        if (corridor) {
          this.toggleCorridorSelection(corridor);
        }
      })
      .call(
        d3
          .drag<SVGCircleElement, CorridorEndpoint>()
          .container(() => this.handleGroup.node())
          .on("start", (event, endpoint) => {
            event.sourceEvent.stopPropagation();
            const corridor = this.corridors.get(endpoint.corridorKey);
            if (!corridor) {
              return;
            }
            const pointIndex = endpoint.side === "source" ? 0 : (corridor?.points.length ?? 1) - 1;
            this.activeHandleDragStartPosition = corridor.points[pointIndex].copy();
            const fixedPosition = this.getEndpointDragAnchorPosition(corridor, endpoint.side);
            this.activeEndpointDrag = {
              endpoint,
              position: endpoint.position.copy(),
              fixedPosition,
            };
            this.startPinPreviewLine();
            if (event.sourceEvent instanceof MouseEvent) {
              D3Utils.updateTrainrunSectionPreviewLine(event.sourceEvent, fixedPosition);
            }
          })
          .on("drag", (event, endpoint) => {
            const activeDrag = this.activeEndpointDrag;
            if (activeDrag?.endpoint.key === endpoint.key) {
              activeDrag.position.setData(event.x, event.y);
              if (event.sourceEvent instanceof MouseEvent) {
                D3Utils.updateTrainrunSectionPreviewLine(
                  event.sourceEvent,
                  activeDrag.fixedPosition,
                );
              }
              this.renderCorridors();
            }
          })
          .on("end", (event, endpoint) => {
            this.stopPinPreviewLine();
            this.activeEndpointDrag = null;
            this.finishEndpointDrag(event, endpoint);
          }),
      );

    this.handleGroup
      .selectAll<SVGCircleElement, CorridorEndpoint>("circle.corridor-endpoint")
      .data(endpoints, (endpoint) => endpoint.key)
      .join("circle")
      .attr(
        "class",
        (endpoint) => `corridor-endpoint${this.hasNode(endpoint.nodeId) ? "" : " orphan"}`,
      )
      .attr("cx", (endpoint) => endpoint.position.getX())
      .attr("cy", (endpoint) => endpoint.position.getY())
      .attr("r", CORRIDOR_PIN_RADIUS)
      .attr("fill", "#ffffff")
      .attr("stroke", "#008a70")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none");
  }

  private getEndpointPosition(corridor: Corridor, side: "source" | "target"): Vec2D {
    const pointIndex = side === "source" ? 0 : corridor.points.length - 1;
    const nodeId = side === "source" ? corridor.sourceNodeId : corridor.targetNodeId;
    if (!this.hasNode(nodeId)) {
      return corridor.points[pointIndex];
    }

    const adjacentPointIndex = side === "source" ? 1 : pointIndex - 1;
    const direction = Vec2D.sub(corridor.points[adjacentPointIndex], corridor.points[pointIndex]);
    return this.getNodeAxisSideCenter(this.editorView.getNodeFromId(nodeId), direction);
  }

  private getNodeAxisSideCenter(node: Node, direction: Vec2D): Vec2D {
    const center = this.nodeCenter(node);
    if (Vec2D.norm(direction) === 0) {
      return center;
    }

    if (Math.abs(direction.getX()) >= Math.abs(direction.getY())) {
      return new Vec2D(
        center.getX() + (Math.sign(direction.getX()) * node.getNodeWidth()) / 2,
        center.getY(),
      );
    }
    return new Vec2D(
      center.getX(),
      center.getY() + (Math.sign(direction.getY()) * node.getNodeHeight()) / 2,
    );
  }

  private getEndpointDragAnchorPosition(corridor: Corridor, side: "source" | "target"): Vec2D {
    const lastIndex = corridor.points.length - 1;
    const endpointIndex = side === "source" ? 0 : lastIndex;
    const adjacentIndex =
      side === "source"
        ? this.findNextNodePointIndex(corridor, endpointIndex + 1)
        : this.findPreviousNodePointIndex(corridor, endpointIndex - 1);
    const fixedNodeId = this.getNodeIdAtPathIndex(corridor, adjacentIndex);
    if (fixedNodeId === null) {
      return corridor.points[adjacentIndex];
    }

    return side === "source"
      ? this.getCorridorSegmentAnchorPosition(corridor, endpointIndex, adjacentIndex, fixedNodeId)
      : this.getCorridorSegmentAnchorPosition(corridor, adjacentIndex, endpointIndex, fixedNodeId);
  }

  private getCorridorSegmentAnchorPosition(
    corridor: Corridor,
    sourcePointIndex: number,
    targetPointIndex: number,
    fixedNodeId: number,
  ): Vec2D {
    const sourceNodeId = this.getNodeIdAtPathIndex(corridor, sourcePointIndex);
    const targetNodeId = this.getNodeIdAtPathIndex(corridor, targetPointIndex);
    if (sourceNodeId === null || targetNodeId === null) {
      return corridor.points[fixedNodeId === sourceNodeId ? sourcePointIndex : targetPointIndex];
    }

    const section = corridor.sections
      .filter(
        (candidate) =>
          this.corridorKey(candidate.getSourceNodeId(), candidate.getTargetNodeId()) ===
          this.corridorKey(sourceNodeId, targetNodeId),
      )
      .sort((first, second) => first.getTrainrunId() - second.getTrainrunId())[0];
    if (section) {
      const path = this.getTrainrunRoutePath(section);
      return section.getSourceNodeId() === fixedNodeId ? path[0] : path[path.length - 1];
    }

    const fixedPointIndex = fixedNodeId === sourceNodeId ? sourcePointIndex : targetPointIndex;
    const movingPointIndex =
      fixedPointIndex === sourcePointIndex ? targetPointIndex : sourcePointIndex;
    if (!this.hasNode(fixedNodeId)) {
      return corridor.points[fixedPointIndex];
    }
    return this.getNodeAxisSideCenter(
      this.editorView.getNodeFromId(fixedNodeId),
      Vec2D.sub(corridor.points[movingPointIndex], corridor.points[fixedPointIndex]),
    );
  }

  private startPinPreviewLine() {
    this.stopPinPreviewLine();
    d3.selectAll(StaticDomTags.PREVIEW_LINE_ROOT_DOM_REF)
      .append(StaticDomTags.PREVIEW_LINE_SVG)
      .attr("class", StaticDomTags.PREVIEW_LINE_CLASS);
  }

  private stopPinPreviewLine() {
    d3.selectAll(StaticDomTags.PREVIEW_LINE_DOM_REF).remove();
  }

  private renderTransitionPins(corridors: Corridor[]) {
    const pins = corridors.flatMap((corridor) =>
      corridor.pathNodeIds.flatMap((nodeId, index) => {
        if (nodeId === null || !this.hasNode(nodeId)) {
          return [];
        }
        const node = this.editorView.getNodeFromId(nodeId);
        if (!node.isNonStopNode()) {
          return [];
        }
        const from = corridor.points[index];
        const to = corridor.points[index + 2];
        return [
          {
            key: `${corridor.key}:${nodeId}`,
            corridorKey: corridor.key,
            nodeId,
            pointIndex: index + 1,
            position: corridor.points[index + 1],
            angle:
              Math.atan2(to.getY() - from.getY(), to.getX() - from.getX()) * (180 / Math.PI) + 90,
          },
        ];
      }),
    );
    this.handleGroup
      .selectAll<SVGCircleElement, CorridorTransitionPin>("circle.corridor-transition-pin-hit-area")
      .data(pins, (pin) => pin.key)
      .join("circle")
      .attr("class", "corridor-transition-pin-hit-area")
      .attr("cx", (pin) => pin.position.getX())
      .attr("cy", (pin) => pin.position.getY())
      .attr("r", CORRIDOR_TRANSITION_PIN_HIT_RADIUS)
      .attr("fill", "transparent")
      .attr("pointer-events", "all")
      .style("cursor", "grab")
      .on("mouseover", (_, pin) => {
        this.handleGroup
          .selectAll<SVGPolygonElement, CorridorTransitionPin>("polygon.corridor-transition-pin")
          .classed("hover", (item) => item.key === pin.key);
      })
      .on("mouseout", () => {
        this.handleGroup
          .selectAll<SVGPolygonElement, CorridorTransitionPin>("polygon.corridor-transition-pin")
          .classed("hover", false);
      })
      .on("click", (event: MouseEvent, pin) => {
        event.stopPropagation();
        const corridor = this.corridors.get(pin.corridorKey);
        if (corridor) {
          this.toggleCorridorSelection(corridor);
        }
      })
      .call(
        d3
          .drag<SVGCircleElement, CorridorTransitionPin>()
          .container(() => this.handleGroup.node())
          .on("start", (event, pin) => {
            event.sourceEvent.stopPropagation();
            const corridor = this.corridors.get(pin.corridorKey);
            if (!corridor) {
              return;
            }
            this.activeHandleDragStartPosition = corridor.points[pin.pointIndex].copy();
            const previousIndex = this.findPreviousNodePointIndex(corridor, pin.pointIndex - 1);
            const nextIndex = this.findNextNodePointIndex(corridor, pin.pointIndex + 1);
            const previousNodeId = this.getNodeIdAtPathIndex(corridor, previousIndex);
            const nextNodeId = this.getNodeIdAtPathIndex(corridor, nextIndex);
            if (previousNodeId === null || nextNodeId === null) {
              return;
            }
            this.activeTransitionPinDrag = {
              pin,
              startPosition: corridor.points[pin.pointIndex].copy(),
              position: corridor.points[pin.pointIndex].copy(),
              fromPosition: this.getCorridorSegmentAnchorPosition(
                corridor,
                previousIndex,
                pin.pointIndex,
                previousNodeId,
              ),
              toPosition: this.getCorridorSegmentAnchorPosition(
                corridor,
                pin.pointIndex,
                nextIndex,
                nextNodeId,
              ),
            };
            this.startPinPreviewLine();
            if (event.sourceEvent instanceof MouseEvent) {
              D3Utils.updateIntermediateStopOrTransitionPreviewLine(
                event.sourceEvent,
                this.activeTransitionPinDrag.fromPosition,
                this.activeTransitionPinDrag.toPosition,
              );
            }
          })
          .on("drag", (event, pin) => {
            const corridor = this.corridors.get(pin.corridorKey);
            const activeDrag = this.activeTransitionPinDrag;
            if (corridor && activeDrag?.pin.key === pin.key) {
              activeDrag.position.setData(event.x, event.y);
              corridor.points[pin.pointIndex].setData(event.x, event.y);
              if (event.sourceEvent instanceof MouseEvent) {
                D3Utils.updateIntermediateStopOrTransitionPreviewLine(
                  event.sourceEvent,
                  activeDrag.fromPosition,
                  activeDrag.toPosition,
                );
              }
              this.renderCorridors();
            }
          })
          .on("end", (event, pin) => {
            this.stopPinPreviewLine();
            this.activeTransitionPinDrag = null;
            this.finishTransitionPinDrag(event, pin);
          }),
      );

    this.handleGroup
      .selectAll<SVGPolygonElement, CorridorTransitionPin>("polygon.corridor-transition-pin")
      .data(pins, (pin) => pin.key)
      .join("polygon")
      .attr("class", "corridor-transition-pin")
      .attr("points", CORRIDOR_TRANSITION_HEXAGON_POINTS)
      .attr(
        "transform",
        (pin) => `translate(${pin.position.getX()},${pin.position.getY()}) rotate(${pin.angle})`,
      )
      .attr("fill", "#ffffff")
      .attr("stroke", "#008a70")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none");
  }

  private finishEndpointDrag(
    event: d3.D3DragEvent<SVGCircleElement, CorridorEndpoint, unknown>,
    endpoint: CorridorEndpoint,
  ) {
    const corridor = this.corridors.get(endpoint.corridorKey);
    const startPosition = this.activeHandleDragStartPosition;
    this.activeHandleDragStartPosition = null;
    if (!corridor) {
      return;
    }
    const pointer = new Vec2D(event.x, event.y);
    const target = this.findNearestNode(pointer, CORRIDOR_PIN_SNAP_RADIUS);
    const pointIndex = endpoint.side === "source" ? 0 : corridor.points.length - 1;
    if (target) {
      if (!this.reattachPathNode(corridor, pointIndex, target) && startPosition) {
        this.setEndpoint(corridor, endpoint.side, startPosition);
        this.renderCorridors();
      }
    } else if (!this.hasNode(endpoint.nodeId)) {
      this.setEndpoint(corridor, endpoint.side, pointer);
      this.persistTopology();
      this.editorView.refreshTrainrunSections();
    } else {
      if (!this.deleteCorridor(corridor) && startPosition) {
        this.setEndpoint(corridor, endpoint.side, startPosition);
        this.renderCorridors();
      }
    }
  }

  private finishTransitionPinDrag(
    event: d3.D3DragEvent<SVGCircleElement, CorridorTransitionPin, unknown>,
    pin: CorridorTransitionPin,
  ) {
    const corridor = this.corridors.get(pin.corridorKey);
    const startPosition = this.activeHandleDragStartPosition;
    this.activeHandleDragStartPosition = null;
    if (!corridor) {
      return;
    }

    const pointer = new Vec2D(event.x, event.y);
    const target = this.findNearestNode(pointer, CORRIDOR_PIN_SNAP_RADIUS);
    if (target) {
      if (!this.reattachPathNode(corridor, pin.pointIndex, target) && startPosition) {
        corridor.points[pin.pointIndex].setData(startPosition.getX(), startPosition.getY());
        this.renderCorridors();
      }
    } else if (!this.deleteCorridor(corridor) && startPosition) {
      corridor.points[pin.pointIndex].setData(startPosition.getX(), startPosition.getY());
      this.renderCorridors();
    }
  }

  private reattachPathNode(corridor: Corridor, pointIndex: number, node: Node): boolean {
    const oldNodeId = this.getNodeIdAtPathIndex(corridor, pointIndex);
    if (oldNodeId === null) {
      return false;
    }
    if (oldNodeId === node.getId()) {
      corridor.points[pointIndex] = this.nodeCenter(node);
      this.interactionWarning = null;
      this.renderCorridors();
      return true;
    }

    const pathNodeIds = this.getCorridorNodeIds(corridor);
    if (pathNodeIds.some((nodeId, index) => index !== pointIndex && nodeId === node.getId())) {
      return false;
    }

    corridor.sections
      .filter(
        (section) =>
          section.getSourceNodeId() === oldNodeId || section.getTargetNodeId() === oldNodeId,
      )
      .forEach((section) => {
        const sourceNode =
          section.getSourceNodeId() === oldNodeId
            ? node
            : this.editorView.getNodeFromId(section.getSourceNodeId());
        const targetNode =
          section.getTargetNodeId() === oldNodeId
            ? node
            : this.editorView.getNodeFromId(section.getTargetNodeId());
        if (!this.editorView.reconnectTrainrunSection) {
          throw new Error("Trainrun reconnection callback is not bound");
        }
        this.editorView.reconnectTrainrunSection(sourceNode, targetNode, section, false);
      });

    if (pointIndex === 0) {
      corridor.sourceNodeId = node.getId();
    } else if (pointIndex === corridor.points.length - 1) {
      corridor.targetNodeId = node.getId();
    } else {
      corridor.pathNodeIds[pointIndex - 1] = node.getId();
    }
    corridor.points[pointIndex] = this.nodeCenter(node);
    const previousKey = corridor.key;
    this.normalizeCorridorInPlace(corridor);

    const duplicate = this.corridors.get(corridor.key);
    if (duplicate && duplicate !== corridor) {
      this.corridors.delete(previousKey);
      duplicate.sections = [...duplicate.sections, ...corridor.sections];
      this.selectedCorridorKey = duplicate.key;
    } else {
      this.corridors.delete(previousKey);
      this.corridors.set(corridor.key, corridor);
      this.selectedCorridorKey = corridor.key;
    }
    this.interactionWarning = null;
    this.persistTopology();
    this.editorView.refreshTrainrunSections();
    return true;
  }

  private normalizeCorridorInPlace(corridor: Corridor) {
    const nodeIds = [
      corridor.sourceNodeId,
      ...corridor.pathNodeIds.filter((nodeId): nodeId is number => nodeId !== null),
      corridor.targetNodeId,
    ];
    if (this.compareNodePaths(nodeIds, [...nodeIds].reverse()) > 0) {
      [corridor.sourceNodeId, corridor.targetNodeId] = [
        corridor.targetNodeId,
        corridor.sourceNodeId,
      ];
      corridor.points.reverse();
      corridor.pathNodeIds.reverse();
    }
    corridor.sourcePosition = corridor.points[0].toPointDto();
    corridor.targetPosition = corridor.points[corridor.points.length - 1].toPointDto();
    corridor.key = this.corridorPathKey([
      corridor.sourceNodeId,
      ...corridor.pathNodeIds.filter((nodeId): nodeId is number => nodeId !== null),
      corridor.targetNodeId,
    ]);
  }

  private setEndpoint(corridor: Corridor, side: "source" | "target", point: Vec2D) {
    const pointIndex = side === "source" ? 0 : corridor.points.length - 1;
    corridor.points[pointIndex] = point;
    if (side === "source") {
      corridor.sourcePosition = point.toPointDto();
    } else {
      corridor.targetPosition = point.toPointDto();
    }
  }

  private selectCorridor(corridor: Corridor) {
    this.selectedCorridorKey = corridor.key;
    this.selectedDrawNodeKey = null;
    this.interactionWarning = null;
    this.renderCorridors();
  }

  private toggleCorridorSelection(corridor: Corridor) {
    this.selectedCorridorKey = this.selectedCorridorKey === corridor.key ? null : corridor.key;
    this.selectedDrawNodeKey = null;
    this.interactionWarning = null;
    this.renderCorridors();
  }

  private insertDrawNode(corridor: Corridor, point: Vec2D) {
    let nearestSegmentIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < corridor.points.length - 1; index++) {
      const distance = this.distanceToSegment(
        point,
        corridor.points[index],
        corridor.points[index + 1],
      );
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestSegmentIndex = index;
      }
    }
    corridor.points.splice(nearestSegmentIndex + 1, 0, point);
    corridor.pathNodeIds.splice(nearestSegmentIndex, 0, null);
    this.selectedCorridorKey = corridor.key;
    this.selectedDrawNodeKey = `${corridor.key}:${nearestSegmentIndex + 1}`;
    this.persistTopology();
    this.renderCorridors();
    this.editorView.refreshTrainrunSections();
  }

  private deleteSelectedDrawNode() {
    if (!this.selectedDrawNodeKey || !this.selectedCorridorKey) {
      return;
    }
    const corridor = this.corridors.get(this.selectedCorridorKey);
    const pointIndex = Number(this.selectedDrawNodeKey.split(":").pop());
    if (!corridor) {
      return;
    }
    this.removeDrawNode(corridor, pointIndex);
  }

  private removeDrawNode(corridor: Corridor, pointIndex: number) {
    if (
      !Number.isInteger(pointIndex) ||
      pointIndex <= 0 ||
      pointIndex >= corridor.points.length - 1 ||
      corridor.pathNodeIds[pointIndex - 1] !== null
    ) {
      return;
    }

    corridor.points.splice(pointIndex, 1);
    corridor.pathNodeIds.splice(pointIndex - 1, 1);
    this.selectedDrawNodeKey = null;
    this.persistTopology();
    this.renderCorridors();
    this.editorView.refreshTrainrunSections();
  }

  private deleteSelectedCorridor() {
    if (!this.selectedCorridorKey) {
      return;
    }
    const corridor = this.corridors.get(this.selectedCorridorKey);
    if (corridor) {
      this.deleteCorridor(corridor);
    }
  }

  private deleteCorridor(corridor: Corridor) {
    if (corridor.sections.length > 0) {
      const position = corridor.points[Math.floor(corridor.points.length / 2)];
      this.showInteractionWarning(
        position,
        $localize`:@@app.view.editor-main-view.corridor.delete.blocked:Cannot delete this corridor while trainruns are attached.`,
      );
      return false;
    }

    this.interactionWarning = null;
    this.corridors.delete(corridor.key);
    this.selectedCorridorKey = null;
    this.selectedDrawNodeKey = null;
    this.persistTopology();
    this.editorView.refreshTrainrunSections();
    this.renderCorridors();
    return true;
  }

  private renderPreviewLine() {
    if (this.previewStartNodeId === null || !this.previewPosition) {
      return;
    }
    const startNode = this.editorView.getNodeFromId(this.previewStartNodeId);
    const start = this.nodeCenter(startNode);
    this.interactionGroup
      .selectAll<SVGPathElement, undefined>("path.corridor-preview")
      .data([undefined])
      .join("path")
      .attr("class", "corridor-preview")
      .attr("d", this.linePath([start, this.previewPosition]))
      .attr("fill", "none")
      .attr("stroke", "#008a70")
      .attr("stroke-width", 4)
      .attr("stroke-dasharray", "7 5")
      .attr("pointer-events", "none");
  }

  private applyCorridorRoutes() {
    this.corridors.forEach((corridor) => {
      corridor.sections.forEach((section) => section.routeEdgeAndPlaceText());
      if (!corridor.pathNodeIds.includes(null)) {
        return;
      }

      const useOrthogonal = this.editorView.getActiveSectionRenderingStyle() === "orthogonal";
      const trainrunIds = [
        ...new Set(corridor.sections.map((section) => section.getTrainrunId())),
      ].sort((a, b) => a - b);
      const nodePointIndices = new Map<number, number>([
        [corridor.sourceNodeId, 0],
        [corridor.targetNodeId, corridor.points.length - 1],
      ]);
      corridor.pathNodeIds.forEach((nodeId, index) => {
        if (nodeId !== null) {
          nodePointIndices.set(nodeId, index + 1);
        }
      });

      corridor.sections.forEach((section) => {
        const sourceIndex = nodePointIndices.get(section.getSourceNodeId());
        const targetIndex = nodePointIndices.get(section.getTargetNodeId());
        if (sourceIndex === undefined || targetIndex === undefined || sourceIndex === targetIndex) {
          return;
        }
        const laneIndex = trainrunIds.indexOf(section.getTrainrunId());
        const offset = (laneIndex - (trainrunIds.length - 1) / 2) * CORRIDOR_LANE_SPACING;
        const offsetPoints = this.offsetPolyline(corridor.points, offset);
        const startIndex = Math.min(sourceIndex, targetIndex);
        const endIndex = Math.max(sourceIndex, targetIndex);
        if (!corridor.pathNodeIds.slice(startIndex, endIndex - 1).includes(null)) {
          return;
        }
        const points = offsetPoints.slice(startIndex, endIndex + 1);
        const sectionPath = section.getPath();
        if (sourceIndex > targetIndex) {
          points.reverse();
        }
        const routed = CorridorRouter.routeSection(section, points.slice(1, -1), useOrthogonal);
        section.setRoutedPath(routed.path, routed.mainSegment);
      });
    });
  }

  private getTrainrunColor(section: TrainrunSection): string {
    return TRAINRUN_COLORS[section.getTrainrunId() % TRAINRUN_COLORS.length];
  }

  private getTrainrunLabelPosition(section: TrainrunSection): Vec2D {
    const mainSegment =
      section.getRoutedMainSegment() ??
      (this.editorView.getActiveSectionRenderingStyle() === "orthogonal"
        ? OrthogonalTrainrunSectionRouter.getMainSegment(section)
        : [section.getPath()[1], section.getPath()[2]]);
    return Vec2D.scale(Vec2D.add(mainSegment[0], mainSegment[1]), 0.5);
  }

  private getTrainrunRoutePath(section: TrainrunSection): Vec2D[] {
    const route = section.getPath();
    if (
      section.getRoutedMainSegment() ||
      this.editorView.getActiveSectionRenderingStyle() !== "orthogonal"
    ) {
      return route;
    }

    return [
      ...route.slice(0, 2),
      ...OrthogonalTrainrunSectionRouter.getCorners(section),
      ...route.slice(2),
    ];
  }

  private getCorridorPath(corridor: Corridor): string {
    const nodeIds = [
      corridor.sourceNodeId,
      ...corridor.pathNodeIds.filter((nodeId): nodeId is number => nodeId !== null),
      corridor.targetNodeId,
    ];
    const nodePointIndices = new Map<number, number>([
      [corridor.sourceNodeId, 0],
      [corridor.targetNodeId, corridor.points.length - 1],
    ]);
    corridor.pathNodeIds.forEach((nodeId, index) => {
      if (nodeId !== null) {
        nodePointIndices.set(nodeId, index + 1);
      }
    });

    return nodeIds
      .slice(1)
      .map((nodeId, index) => {
        const fromNodeId = nodeIds[index];
        const sections = this.getCorridorSectionsForEdge(corridor, fromNodeId, nodeId);
        const section = this.getCenterlineSection(corridor, sections);
        if (section) {
          const route = this.getTrainrunRoutePath(section);
          return this.linePath(
            section.getSourceNodeId() === fromNodeId ? route : [...route].reverse(),
          );
        }

        const fromIndex = nodePointIndices.get(fromNodeId);
        const toIndex = nodePointIndices.get(nodeId);
        if (fromIndex === undefined || toIndex === undefined) {
          return "";
        }
        const startIndex = Math.min(fromIndex, toIndex);
        const endIndex = Math.max(fromIndex, toIndex);
        const points = corridor.points.slice(startIndex, endIndex + 1);
        return this.linePath(fromIndex <= toIndex ? points : points.reverse());
      })
      .join("");
  }

  private getCorridorBandWidth(corridor: Corridor): number {
    let maximumLaneDistance = 0;
    const nodeIds = this.getCorridorNodeIds(corridor);
    for (let index = 1; index < nodeIds.length; index++) {
      const sections = this.getCorridorSectionsForEdge(
        corridor,
        nodeIds[index - 1],
        nodeIds[index],
      );
      const centerlineSection = this.getCenterlineSection(corridor, sections);
      if (!centerlineSection) {
        continue;
      }
      const centerlineLane = this.getCorridorTrainrunIds(corridor).indexOf(
        centerlineSection.getTrainrunId(),
      );
      sections.forEach((section) => {
        const lane = this.getCorridorTrainrunIds(corridor).indexOf(section.getTrainrunId());
        maximumLaneDistance = Math.max(maximumLaneDistance, Math.abs(lane - centerlineLane));
      });
    }

    const laneBundleWidth = maximumLaneDistance * 2 * CORRIDOR_LANE_SPACING + 2;
    return Math.max(NODE_PIN_SPAN * 0.9, laneBundleWidth);
  }

  private getCorridorTrainrunIds(corridor: Corridor): number[] {
    return [...new Set(corridor.sections.map((section) => section.getTrainrunId()))].sort(
      (first, second) => first - second,
    );
  }

  private getCorridorSectionsForEdge(
    corridor: Corridor,
    fromNodeId: number,
    toNodeId: number,
  ): TrainrunSection[] {
    const edgeKey = this.corridorKey(fromNodeId, toNodeId);
    return corridor.sections.filter(
      (section) =>
        this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === edgeKey,
    );
  }

  private getCenterlineSection(
    corridor: Corridor,
    sections: TrainrunSection[],
  ): TrainrunSection | undefined {
    const trainrunIds = this.getCorridorTrainrunIds(corridor);
    const centerLane = (trainrunIds.length - 1) / 2;
    return [...sections].sort((first, second) => {
      const firstDistance = Math.abs(trainrunIds.indexOf(first.getTrainrunId()) - centerLane);
      const secondDistance = Math.abs(trainrunIds.indexOf(second.getTrainrunId()) - centerLane);
      return firstDistance - secondDistance || first.getTrainrunId() - second.getTrainrunId();
    })[0];
  }

  private nodeCenter(node: Node): Vec2D {
    return new Vec2D(
      node.getPositionX() + node.getNodeWidth() / 2,
      node.getPositionY() + node.getNodeHeight() / 2,
    );
  }

  private getNodePosition(nodeId: number): {x: number; y: number} {
    if (!this.hasNode(nodeId)) {
      return {x: 0, y: 0};
    }
    return this.nodeCenter(this.editorView.getNodeFromId(nodeId)).toPointDto();
  }

  private hasNode(nodeId: number): boolean {
    return this.editorView.getNodes().some((node) => node.getId() === nodeId);
  }

  private findNearestNode(position: Vec2D, maxDistance: number): Node | null {
    let nearest: Node | null = null;
    let nearestDistance = maxDistance;
    this.editorView.getNodes().forEach((node) => {
      const distance = Vec2D.norm(Vec2D.sub(this.nodeCenter(node), position));
      if (distance <= nearestDistance) {
        nearest = node;
        nearestDistance = distance;
      }
    });
    return nearest;
  }

  private findNodeContainingPosition(position: Vec2D): Node | null {
    return (
      this.editorView
        .getNodes()
        .find(
          (node) =>
            position.getX() >= node.getPositionX() &&
            position.getX() <= node.getPositionX() + node.getNodeWidth() &&
            position.getY() >= node.getPositionY() &&
            position.getY() <= node.getPositionY() + node.getNodeHeight(),
        ) ?? null
    );
  }

  private wasDroppedOnCanvas(event: Event): boolean {
    if (!(event instanceof MouseEvent)) {
      return false;
    }
    const target = document.elementFromPoint(event.clientX, event.clientY);
    return (
      target?.id === "graphContainer" || target?.classList.contains("corridor-editor-background")
    );
  }

  private isTextInput(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    );
  }

  private distanceToSegment(point: Vec2D, start: Vec2D, end: Vec2D): number {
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

  private offsetPolyline(points: Vec2D[], offset: number): Vec2D[] {
    return points.map((point, index) => {
      const previous = points[Math.max(0, index - 1)];
      const next = points[Math.min(points.length - 1, index + 1)];
      const tangent = Vec2D.normalize(Vec2D.sub(next, previous));
      const normal = new Vec2D(-tangent.getY(), tangent.getX());
      return Vec2D.add(point, Vec2D.scale(normal, offset));
    });
  }

  private linePath(points: Vec2D[]): string {
    return points
      .map((point, index) => `${index === 0 ? "M" : "L"}${point.getX()},${point.getY()}`)
      .join("");
  }
}
