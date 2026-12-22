import * as d3 from "d3";
import {
  CorridorPathDto,
  CorridorPathPointDto,
  CorridorSegmentTopologyDto,
  CorridorVisualPathDto,
  CorridorVisualTrainrunSectionPathDto,
  TrackCount,
} from "../../../data-structures/business.data.structures";
import {Node} from "../../../models/node.model";
import {TrainrunSection} from "../../../models/trainrunsection.model";
import {Port} from "../../../models/port.model";
import {Vec2D} from "../../../utils/vec2D";
import {PortAlignment} from "../../../data-structures/technical.data.structures";
import {
  DEFAULT_PIN_RADIUS,
  DRAW_NODE_MIN_SIZE,
  NODE_MIN_HEIGHT,
  NODE_MIN_WIDTH,
  NODE_PIN_SPAN,
  NODE_ROUND_EDGE_SIZE,
  PIN_RADIUS_HOVER,
  RASTERING_BASIC_GRID_SIZE,
} from "../../rastering/definitions";
import {EditorMode} from "../../editor-menu/editor-mode";
import {StaticDomTags} from "./static.dom.tags";
import {D3Utils} from "./d3.utils";
import {
  buildCorridorPaths,
  corridorPathToSegments,
  createCorridorBandPath,
  createCorridorBundleFillPath,
  createCorridorBundlePath,
  distanceToSegment,
} from "./corridor.path";
import {
  CorridorRouter,
  type CorridorEndpointRoutingPort,
  type CorridorEndpointRoutingPorts,
  type VirtualNodeLayout,
  type VirtualNodePassage,
  type VirtualRoutingWaypoint,
} from "../../../services/util/corridor.routing";
import {OrthogonalTrainrunSectionRouter} from "../../../services/util/trainrunsection.orthogonal";
import {
  SimpleTrainrunSectionRouter,
  type TrainrunSectionRoutingNode,
  type TrainrunSectionRoutingPort,
} from "../../../services/util/trainrunsection.routing";
import {
  mergeVisualSegments,
  migrateLegacyVisualSegment,
  toRuntimeVisualSegment,
  validateVisualSegment,
} from "../../../data-structures/corridor-visual-path";
import type {EditorView} from "./editor.view";
import {UiInteractionService} from "../../../services/ui/ui.interaction.service";
import {ConfirmationDialogParameter} from "../../dialogs/confirmation-dialog/confirmation-dialog.component";
import {take} from "rxjs/operators";
import {UndoService} from "../../../services/data/undo.service";
import {NodeService} from "../../../services/data/node.service";
import {TrainrunSectionService} from "../../../services/data/trainrunsection.service";
import {TrainrunSectionViewObject} from "./trainrunSectionViewObject";

export class CorridorNodeInsertionError extends Error {}

interface Corridor extends CorridorPathDto {
  key: string;
  points: Vec2D[];
  pathNodeIds: (number | null)[];
  sections: TrainrunSection[];
  visualPaths?: Map<
    string,
    {
      visualPath: CorridorVisualPathDto | null;
      visualTrainrunSectionPaths: CorridorVisualTrainrunSectionPathDto[];
    }
  >;
}

interface DrawNode {
  key: string;
  corridorKey: string;
  index: number;
  position: Vec2D;
  width: number;
  height: number;
}

interface DrawNodePin {
  section: TrainrunSection;
  position: Vec2D;
}

interface CorridorSectionRouteContext {
  section: TrainrunSection;
  waypoints: Array<{pointIndex: number; waypoint: VirtualRoutingWaypoint}>;
  useOrthogonal: boolean;
  corridorKey?: string;
}

interface DrawNodeMembership {
  id?: string;
  keepWhenUnused?: boolean;
  trainrunSectionIds?: number[];
  shared?: boolean;
  retainWhenEmpty?: boolean;
}

interface DrawNodeTrainCounts {
  move: {total: number; hidden: number};
  remove: {total: number; hidden: number};
}

interface SectionDrawNodeDrag {
  section: TrainrunSection;
  corridor: Corridor;
  start: Vec2D;
  screenStart: Vec2D;
  origin: Vec2D | null;
  originMembership: DrawNodeMembership | null;
  preview: Vec2D | null;
  previewIndex: number | null;
  target: Vec2D | null;
  targetMembership: DrawNodeMembership | null;
  linePreview: boolean;
  originalLinePath: Vec2D[] | null;
  gridVisible: boolean;
}

interface DrawNodeSnapGuide {
  axis: "x" | "y";
  delta: number;
}

interface DrawNodeMergePreview {
  corridor: Corridor;
  source: Vec2D;
  target: Vec2D;
}

interface CorridorEndpointPortRequest {
  route: CorridorSectionRouteContext;
  endpoint: "source" | "target";
}

interface CorridorEndpoint {
  key: string;
  corridorKey: string;
  side: "source" | "target";
  nodeId: number;
  sourcePointIndex: number;
  targetPointIndex: number;
  position: Vec2D;
  width: number;
  height: number;
}

interface CorridorEndpointGeometry {
  alignment: PortAlignment;
  position: Vec2D;
  width: number;
  height: number;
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
  fixedPosition: Vec2D;
  undocked: boolean;
  moved: boolean;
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
  start: Vec2D;
  screenStart: Vec2D;
  position: Vec2D;
  pointIndex: number | null;
  gridVisible: boolean;
}

interface CorridorSegmentGeometry {
  fromNodeId: number;
  points: CorridorPathPointDto[];
}

export interface CorridorNodeInsertion {
  node: Node;
  sourceNodeId: number;
  targetNodeId: number;
  sectionIds?: number[];
  splitAtMiddle?: boolean;
}

interface CorridorTrainrunPath {
  key: string;
  kind: "link" | "transition";
  points: Vec2D[];
}

interface CorridorBandSegment {
  key: string;
  corridorKey: string;
  points: Vec2D[];
  routes: Vec2D[][];
  sharedRoutes?: Vec2D[][][];
}

interface CorridorNodeBand {
  key: string;
  corridorKey: string;
  path: string;
  route: Vec2D[];
  width: number;
}

interface CorridorTrackControl {
  key: string;
  corridorKey: string;
  sourceNodeId: number;
  targetNodeId: number;
  position: Vec2D;
  vertical: boolean;
  angle: number;
  direction: Vec2D;
  alignWithLine: boolean;
  halfWidth: number;
  halfHeight: number;
  trackCount: TrackCount;
}

interface DrawNodeNudge {
  key: "left" | "up" | "down" | "right";
  symbol: string;
  offset: Vec2D;
}

const DRAW_NODE_NUDGES: DrawNodeNudge[] = [
  {key: "left", symbol: "←", offset: new Vec2D(-RASTERING_BASIC_GRID_SIZE, 0)},
  {key: "up", symbol: "↑", offset: new Vec2D(0, -RASTERING_BASIC_GRID_SIZE)},
  {key: "down", symbol: "↓", offset: new Vec2D(0, RASTERING_BASIC_GRID_SIZE)},
  {key: "right", symbol: "→", offset: new Vec2D(RASTERING_BASIC_GRID_SIZE, 0)},
];

const CORRIDOR_BAND_FILL_OPACITY = 0.58;
const CORRIDOR_TRACK_COLORS: Record<TrackCount, string> = {
  1: "var(--COLOR_CORRIDOR_1, #f4d7d7)",
  2: "var(--COLOR_CORRIDOR_2, #e5e7e9)",
  4: "var(--COLOR_CORRIDOR_4, #f7efc9)",
};
const CORRIDOR_PIN_SNAP_RADIUS = NODE_PIN_SPAN * 1.25;
const DRAW_NODE_CREATION_THRESHOLD = 32;
const SECTION_DRAG_PREVIEW_THRESHOLD = 3;
const DRAW_NODE_ALIGNMENT_SNAP_DISTANCE = 8;
const CORRIDOR_PIN_RADIUS = 5;
const CORRIDOR_PIN_HIT_RADIUS = 12;
const CORRIDOR_PIN_HIT_PADDING = CORRIDOR_PIN_HIT_RADIUS - CORRIDOR_PIN_RADIUS;
const CORRIDOR_TRANSITION_PIN_RADIUS = 9;
const CORRIDOR_TRANSITION_PIN_HIT_RADIUS = 14;
const CORRIDOR_TRANSITION_HEXAGON_POINTS = Array.from({length: 6}, (_, index) => {
  const angle = (index * Math.PI) / 3;
  return `${Math.cos(angle) * CORRIDOR_TRANSITION_PIN_RADIUS},${Math.sin(angle) * CORRIDOR_TRANSITION_PIN_RADIUS}`;
}).join(" ");

export class CorridorView {
  private backgroundGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private interactionGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private drawNodeGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private drawNodePinGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private handleGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private trackControlGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private corridors = new Map<string, Corridor>();
  private manualCorridorEdges = new Set<string>();
  private pendingSegmentResources = new Map<string, number>();
  private trainrunDisplayPaths = new Map<number, CorridorTrainrunPath[]>();
  private endpointRoutingPorts = new Map<string, TrainrunSectionRoutingPort>();
  private drawNodeLayouts = new Map<string, VirtualNodeLayout>();
  private readonly drawNodeMembership = new WeakMap<Vec2D, DrawNodeMembership>();
  private sectionDrawNodeDrag: SectionDrawNodeDrag | null = null;
  private drawNodeMergePreview: DrawNodeMergePreview | null = null;
  private drawNodeMergeAnchor: {corridor: Corridor; target: Vec2D; position: Vec2D} | null = null;
  private selectedCorridorKey: string | null = null;
  private hoveredCorridorKey: string | null = null;
  private hoveredTrackSegmentKey: string | null = null;
  private trackControlHideTimer: number | null = null;
  private selectedDrawNodeKey: string | null = null;
  private selectedDrawNodeKeys = new Set<string>();
  private selectedDrawNodeStartPositions = new Map<string, Vec2D>();
  private selectedDrawNodeDragOffset = new Vec2D();
  private multiDrawNodeDragPosition: Vec2D | null = null;
  private hoveredDrawNodeKey: string | null = null;
  private activeDrawNodeDragKey: string | null = null;
  private previewStartNodeId: number | null = null;
  private previewPosition: Vec2D | null = null;
  private currentTrainrunSections: TrainrunSection[] = [];
  private activeHandleDragStartPosition: Vec2D | null = null;
  private activeEndpointDrag: ActiveCorridorEndpointDrag | null = null;
  private activeTransitionPinDrag: ActiveCorridorTransitionPinDrag | null = null;
  private activeDrawNodeCreation: ActiveDrawNodeCreation | null = null;
  private draggedDrawNodeSegment: {corridorKey: string; key: string; nodeIds: number[]} | null =
    null;
  private drawNodeDragStartPosition: Vec2D | null = null;
  private drawNodeDragSnapped = false;
  private drawNodeDragStartPoints: Vec2D[] | null = null;
  private drawNodeDragStartManualEdges: Set<string> | null = null;
  private nodeDragTopology: CorridorSegmentTopologyDto | null = null;
  private corridorDragStartPoints: Vec2D[] | null = null;
  private active = false;

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (this.isTextInput(event.target)) {
      return;
    }

    if (
      event.key.toLowerCase() === "s" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      this.hoveredDrawNodeKey &&
      !this.sectionDrawNodeDrag &&
      !this.drawNodeDragStartPosition &&
      !this.editorView.trainrunSectionPreviewLineView.isDragging()
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
        this.convertDrawNodeToNode(this.hoveredDrawNodeKey);
      }
      return;
    }

    if (!this.active) {
      if (
        this.editorView.editorMode === EditorMode.NetzgrafikEditing &&
        (event.key === "Delete" || event.key === "Backspace") &&
        this.hoveredDrawNodeKey &&
        !this.editorView.getSelectedTrainrun?.() &&
        !this.trainrunSectionService.getSelectedTrainrunSection() &&
        this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.deleteDrawNode(this.hoveredDrawNodeKey);
      }
      return;
    }

    if (
      event.target === document.body &&
      this.editorView.editorKeyEvents.handleCorridorCopyShortcut(event)
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    const undoTarget =
      event.target === document.body ||
      (event.target instanceof Element &&
        !!event.target.closest("sbb-editor-menu, #graphContainer"));
    if (event.key.toLowerCase() === "z" && event.ctrlKey && undoTarget) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
        this.undoService.recordCurrentVersion();
        this.undoService.undo();
      }
      return;
    }

    if (event.key === "Escape" && this.selectedDrawNodeKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.selectedDrawNodeKey = null;
      this.renderCorridors();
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

    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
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
    } else if (this.hoveredDrawNodeKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.deleteDrawNode(this.hoveredDrawNodeKey);
    } else if (this.hoveredCorridorKey) {
      const corridor = this.corridors.get(this.hoveredCorridorKey);
      if (corridor) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.deleteCorridor(corridor);
      }
    }
  };

  constructor(
    private readonly editorView: EditorView,
    private readonly uiInteractionService: UiInteractionService,
    private readonly undoService: UndoService,
    private readonly trainrunSectionService: TrainrunSectionService,
  ) {}

  setBackgroundGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.backgroundGroup = group
      .attr("class", "corridor-editor-background")
      .attr("pointer-events", "none");
  }

  setInteractionGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.interactionGroup = group.attr("class", "corridor-editor-interaction");
  }

  setDrawNodeGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.drawNodeGroup = group.attr("class", "corridor-editor-drawnodes");
  }

  setDrawNodePinGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.drawNodePinGroup = group.attr("class", "corridor-editor-drawnode-pins");
    const svg = group.node().ownerSVGElement;
    d3.select(svg).on("mousemove.corridor-drawnodes", (event: MouseEvent) => {
      const [x, y] = d3.pointer(event, this.interactionGroup.node());
      const drawNodes = this.drawNodePinGroup
        .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode-pins")
        .data();
      const pinGroup =
        event.target instanceof Element
          ? event.target.closest<SVGGElement>("g.corridor-drawnode-pins")
          : null;
      const hovered = pinGroup
        ? d3.select<SVGGElement, DrawNode>(pinGroup).datum()
        : drawNodes.find(
            (node) =>
              Math.abs(x - node.position.getX()) <= node.width / 2 &&
              Math.abs(y - node.position.getY()) <= node.height / 2,
          );
      this.setDrawNodeHover(hovered ?? null);
    });
    d3.select(svg).on("mouseleave.corridor-drawnodes", () => this.setDrawNodeHover(null));
  }

  private setDrawNodeHover(drawNode: DrawNode | null) {
    const previousKey = this.hoveredDrawNodeKey;
    this.hoveredDrawNodeKey = drawNode?.key ?? null;
    this.editorView.trainrunSectionsView.trainrunSectionGroup?.classed(
      "corridor-drawnode-hover",
      !!drawNode,
    );
    this.interactionGroup?.classed("corridor-drawnode-hover", !!drawNode);
    this.interactionGroup
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .classed("hover", (item) => item.key === this.hoveredDrawNodeKey);
    this.drawNodeGroup
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .classed("hover", (item) => item.key === this.hoveredDrawNodeKey);
    this.drawNodePinGroup
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode-pins")
      .classed("hover", (item) => item.key === this.hoveredDrawNodeKey);
    if (previousKey !== this.hoveredDrawNodeKey) {
      this.updateDrawNodeControlLabels();
    }
  }

  setHandleGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.handleGroup = group.attr("class", "corridor-editor-handles");
  }

  setTrackControlGroup(group: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.trackControlGroup = group.attr("class", "corridor-editor-track-controls");
  }

  refreshLocalizedLabels() {
    this.updateTrackControlLabels();
    this.updateDrawNodeControlLabels();
  }

  private updateTrackControlLabels() {
    this.trackControlGroup
      ?.selectAll<SVGGElement, CorridorTrackControl>("g.corridor-track-control")
      .each((_, index, groups) => {
        const group = d3.select(groups[index]);
        group
          .select("title")
          .text(
            $localize`:@@app.view.editor-main-view.corridor.track-count-title:Max tracks on the segment`,
          );
        group
          .select("text.corridor-track-scope-label")
          .text(
            $localize`:@@app.view.editor-main-view.corridor.track-scope-segment:Tracks: this segment`,
          );
        group
          .selectAll<SVGTextElement, TrackCount>("text.corridor-track-button")
          .attr(
            "aria-label",
            (count) =>
              $localize`:@@app.view.editor-main-view.corridor.track-count-segment:Set the track count of this segment to ${count}:count:`,
          );
      });
  }

  private updateDrawNodeControlLabels() {
    const group = this.drawNodePinGroup ?? this.drawNodeGroup ?? this.interactionGroup;
    (this.drawNodeGroup ?? this.interactionGroup)
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .attr("aria-label", (drawNode) => {
        const base = $localize`:@@app.view.editor-main-view.corridor.drawnode-accessible:Form point. Select with Enter; move with arrow keys. This changes the drawing, not the train route.`;
        if (
          drawNode.key !== this.hoveredDrawNodeKey &&
          drawNode.key !== this.selectedDrawNodeKey &&
          !this.selectedDrawNodeKeys.has(drawNode.key) &&
          drawNode.key !== this.activeDrawNodeDragKey
        ) {
          return base;
        }
        const {move} = this.drawNodeTrainCounts(drawNode);
        return $localize`:@@app.view.editor-main-view.corridor.drawnode-accessible-impact:${base}:base: Trains affected: ${move.total}:total:, filtered: ${move.hidden}:hidden:.`;
      });
    group
      ?.selectAll<SVGCircleElement, DrawNodePin>("circle.corridor-drawnode-section-pin")
      .select("title")
      .text((pin) => {
        const train = pin.section.getTrainrun();
        const name = `${train.getCategoryShortName()}${train.getTitle()}`;
        return $localize`:@@app.view.editor-main-view.corridor.drawnode-train-pin:Drag the pin to detach or reattach ${name}:train:.`;
      });
    group
      ?.selectAll<SVGGElement, DrawNodeNudge>("g.corridor-drawnode-nudge")
      .attr("aria-label", (nudge) => this.drawNodeNudgeLabel(nudge.key));
    const moveLabel = $localize`:@@app.view.editor-main-view.corridor.move-drawnode:Move DrawNode, including assigned trains hidden by filters`;
    const convertLabel = $localize`:@@app.view.editor-main-view.corridor.convert-drawnode:Convert to node (S)`;
    group?.selectAll("g.corridor-drawnode-move title").text(moveLabel);
    group
      ?.selectAll("g.corridor-drawnode-convert")
      .attr("aria-label", convertLabel)
      .select("title")
      .text(convertLabel);
    group?.selectAll("text.corridor-drawnode-convert-label").text(convertLabel);
    group
      ?.selectAll<SVGTextElement, DrawNode>("text.corridor-drawnode-filter-warning")
      .each((drawNode, index, groups) => {
        const show =
          drawNode.key === this.hoveredDrawNodeKey ||
          drawNode.key === this.selectedDrawNodeKey ||
          this.selectedDrawNodeKeys.has(drawNode.key) ||
          drawNode.key === this.activeDrawNodeDragKey;
        const counts = show ? this.drawNodeTrainCounts(drawNode) : null;
        const warning = d3.select(groups[index]);
        warning.style(
          "display",
          counts && (counts.move.hidden > 0 || counts.remove.hidden > 0) ? null : "none",
        );
        warning
          .select("tspan.corridor-drawnode-filter-heading")
          .text(
            counts
              ? $localize`:@@app.view.editor-main-view.corridor.move-train-impact:Move · trains: ${counts.move.total}:total: · filtered: ${counts.move.hidden}:hidden:`
              : "",
          );
        warning
          .select("tspan.corridor-drawnode-filter-detail")
          .text(
            counts
              ? $localize`:@@app.view.editor-main-view.corridor.remove-train-impact:Remove point · trains: ${counts.remove.total}:total: · filtered: ${counts.remove.hidden}:hidden:`
              : "",
          );
      });
  }

  private drawNodeTrainCounts(drawNode: DrawNode): DrawNodeTrainCounts {
    const corridor = this.corridors.get(drawNode.corridorKey);
    if (!corridor) {
      throw new Error(`Missing corridor for DrawNode ${drawNode.key}`);
    }
    const points: {corridor: Corridor; position: Vec2D}[] = [
      {corridor, position: drawNode.position},
    ];
    if (
      this.editorView.editorMode === EditorMode.MultiNodeMoving &&
      this.selectedDrawNodeKeys.has(drawNode.key)
    ) {
      points.length = 0;
      this.corridors.forEach((item) =>
        item.points.slice(1, -1).forEach((position, index) => {
          if (this.selectedDrawNodeKeys.has(`${item.key}:${index + 1}`)) {
            points.push({corridor: item, position});
          }
        }),
      );
    } else if (this.selectedCorridorKey === corridor.key) {
      const start = this.findPreviousNodePointIndex(corridor, drawNode.index - 1);
      const end = this.findNextNodePointIndex(corridor, drawNode.index + 1);
      points.length = 0;
      corridor.points.slice(start + 1, end).forEach((position) => {
        points.push({corridor, position});
      });
    }
    const countTrains = (affected: {corridor: Corridor; position: Vec2D}[]) => {
      const trains = new Set<number>();
      const hidden = new Set<number>();
      affected.forEach(({corridor: item, position}) => {
        const segment = this.drawNodeSegment(item, item.points.indexOf(position));
        if (!segment) {
          throw new Error(`Missing corridor segment for DrawNode in ${item.key}`);
        }
        item.sections.forEach((section) => {
          if (
            this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) !==
              segment.key ||
            !this.sectionUsesDrawNode(position, section.getId())
          ) {
            return;
          }
          trains.add(section.getTrainrunId());
          if (!this.editorView.filterTrainrunsection(section)) {
            hidden.add(section.getTrainrunId());
          }
        });
      });
      return {total: trains.size, hidden: hidden.size};
    };
    return {
      move: countTrains(points),
      remove: countTrains([{corridor, position: drawNode.position}]),
    };
  }

  clearSelection() {
    if (!this.selectedCorridorKey && !this.selectedDrawNodeKey) {
      return;
    }
    this.selectedCorridorKey = null;
    this.selectedDrawNodeKey = null;
    this.renderCorridors();
  }

  setActive(active: boolean) {
    window.removeEventListener("keydown", this.onKeyDown, true);
    if (active || this.editorView.editorMode === EditorMode.NetzgrafikEditing) {
      window.addEventListener("keydown", this.onKeyDown, true);
    }
    if (this.active === active) {
      return;
    }
    if (this.drawNodeGroup) {
      this.interactionGroup?.selectAll("g.corridor-drawnode").remove();
      this.drawNodeGroup.selectAll("g.corridor-drawnode").remove();
      this.drawNodePinGroup?.selectAll("g.corridor-drawnode-pins").remove();
    }
    this.setDrawNodeHover(null);
    this.active = active;
    if (!active) {
      this.editorView.transitionsView.transitionsGroup
        ?.selectAll("path.corridor-node-band")
        .remove();
      this.selectedDrawNodeKey = null;
      this.hoveredDrawNodeKey = null;
      this.hoveredCorridorKey = null;
      this.setHoveredTrackSegment(null);
      const creation = this.activeDrawNodeCreation;
      const corridor = creation && this.corridors.get(creation.corridorKey);
      if (corridor && creation.pointIndex !== null) {
        corridor.points.splice(creation.pointIndex, 1);
        corridor.pathNodeIds.splice(creation.pointIndex - 1, 1);
      }
      this.activeDrawNodeCreation = null;
      this.draggedDrawNodeSegment = null;
      this.drawNodeDragStartPosition = null;
      this.drawNodeDragStartPoints = null;
      this.drawNodeMergePreview = null;
      this.drawNodeMergeAnchor = null;
      this.cancelPreviewLine();
    }
  }

  display(trainrunSections: TrainrunSection[], routesPrepared = false) {
    if (!routesPrepared) {
      this.currentTrainrunSections = trainrunSections;
      this.updateCorridors(trainrunSections);
    }
    const corridorOnly = this.editorView.isCorridorOnly();
    const hidden = corridorOnly ? "none" : null;
    this.editorView.trainrunSectionsView.trainrunSectionRootGroup?.attr("display", hidden);
    this.editorView.transitionsView.transitionsRootGroup?.attr("display", hidden);
    this.editorView.connectionsView.connectionsGroup?.attr("display", hidden);
    this.editorView.notesView.notesGroup?.attr("display", hidden);
    if (this.editorView.editorMode !== EditorMode.CorridorEditing) {
      this.backgroundGroup.attr("display", corridorOnly ? null : "none");
      if (corridorOnly) {
        const corridors = [...this.corridors.values()];
        const bands = new Map(
          corridors.map((corridor) => [corridor, this.getCorridorBandSegments(corridor)]),
        );
        this.renderCorridorBands(corridors, bands);
      }
      const editing =
        this.editorView.editorMode === EditorMode.NetzgrafikEditing ||
        this.editorView.editorMode === EditorMode.MultiNodeMoving;
      this.interactionGroup.attr("display", editing ? null : "none");
      this.drawNodeGroup?.attr("display", editing ? null : "none");
      this.drawNodePinGroup?.attr("display", editing ? null : "none");
      this.handleGroup.attr("display", editing && this.sectionDrawNodeDrag ? null : "none");
      this.trackControlGroup.attr("display", "none");
      if (editing) {
        this.interactionGroup.selectAll("path.corridor-hit-area").attr("display", "none");
        this.renderDrawNodes();
      }
      return;
    }

    this.backgroundGroup.attr("display", null);
    this.interactionGroup.attr("display", null);
    this.drawNodeGroup?.attr("display", null);
    this.drawNodePinGroup?.attr("display", null);
    this.handleGroup.attr("display", null);
    this.trackControlGroup.attr("display", null);
    this.renderCorridors(routesPrepared);
  }

  prepareRouting(trainrunSections: TrainrunSection[]) {
    this.currentTrainrunSections = trainrunSections;
    this.updateCorridors(trainrunSections);
    this.applyCorridorRoutes();
    this.editorView.transitionsView.refreshRoutes();
    this.editorView.connectionsView.refreshRoutes();
  }

  startNodeDrag() {
    this.undoService.recordCurrentVersion();
    this.nodeDragTopology = structuredClone(this.editorView.getTopologyData());
    this.selectedDrawNodeStartPositions.clear();
    this.selectedDrawNodeDragOffset = new Vec2D();
    this.corridors.forEach((corridor) =>
      corridor.points.forEach((point, index) => {
        const key = `${corridor.key}:${index}`;
        if (this.selectedDrawNodeKeys.has(key)) {
          this.selectedDrawNodeStartPositions.set(key, point.copy());
        }
      }),
    );
  }

  updateMovedNodes(delta?: Vec2D) {
    if (this.nodeDragTopology) {
      if (delta) {
        this.selectedDrawNodeDragOffset = Vec2D.add(this.selectedDrawNodeDragOffset, delta);
      }
      this.updateCorridors(this.currentTrainrunSections, this.nodeDragTopology);
      this.corridors.forEach((corridor) =>
        corridor.points.forEach((point, index) => {
          const original = this.selectedDrawNodeStartPositions.get(`${corridor.key}:${index}`);
          if (original) {
            const position = Vec2D.add(original, this.selectedDrawNodeDragOffset);
            if (!Vec2D.equal(point, position)) {
              this.markDrawNodeSegmentManual(corridor, index);
            }
            point.setData(position.getX(), position.getY());
          }
        }),
      );
      if (this.selectedDrawNodeStartPositions.size) {
        this.persistTopology();
      }
      this.editorView.refreshTrainrunSections();
    }
  }

  selectDrawNodesInBox(topLeft: Vec2D, bottomRight: Vec2D): boolean {
    this.selectedDrawNodeKeys.clear();
    (this.drawNodeGroup ?? this.interactionGroup)
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .each((drawNode) => {
        if (
          topLeft.getX() < drawNode.position.getX() - drawNode.width / 2 &&
          drawNode.position.getX() + drawNode.width / 2 < bottomRight.getX() &&
          topLeft.getY() < drawNode.position.getY() - drawNode.height / 2 &&
          drawNode.position.getY() + drawNode.height / 2 < bottomRight.getY()
        ) {
          this.selectedDrawNodeKeys.add(drawNode.key);
        }
      });
    if (this.drawNodeGroup || this.interactionGroup) this.renderDrawNodes();
    return this.hasSelectedDrawNodes();
  }

  hasSelectedDrawNodes(): boolean {
    return this.selectedDrawNodeKeys.size > 0;
  }

  hasMovedSelectedDrawNodes(delta: Vec2D): boolean {
    return !Vec2D.equal(Vec2D.add(this.selectedDrawNodeDragOffset, delta), new Vec2D());
  }

  clearSelectedDrawNodes() {
    this.selectedDrawNodeKeys.clear();
    this.drawNodeGroup
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .classed("selected", (node) => this.active && node.corridorKey === this.selectedCorridorKey);
  }

  getSelectedDrawNodesForAlignment() {
    return [...this.corridors.values()].flatMap((corridor) =>
      corridor.points.flatMap((position, index) => {
        const key = `${corridor.key}:${index}`;
        if (!this.selectedDrawNodeKeys.has(key)) return [];
        const layout = this.drawNodeLayouts.get(key);
        const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
        const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
        return [
          {
            key,
            x: position.getX() - width / 2,
            y: position.getY() - height / 2,
            width,
            height,
          },
        ];
      }),
    );
  }

  beginDrawNodeAlignment(): boolean {
    this.startNodeDrag();
    this.editorView.pauseUndoRecording();
    return true;
  }

  finishDrawNodeAlignment(positions: Map<string, Vec2D>) {
    this.updateMovedNodes();
    this.corridors.forEach((corridor) =>
      corridor.points.forEach((point, index) => {
        const position = positions.get(`${corridor.key}:${index}`);
        if (position) {
          point.setData(position.getX(), position.getY());
          this.markDrawNodeSegmentManual(corridor, index);
        }
      }),
    );
    this.persistTopology();
    this.editorView.refreshAfterCorridorChange();
    this.editorView.startUndoRecording();
    this.endNodeDrag();
  }

  scaleMovedNodes(factor: number, center: Vec2D, nodeIds: ReadonlySet<number>) {
    if (!this.nodeDragTopology) return;
    this.nodeDragTopology.corridorSegments = this.nodeDragTopology.corridorSegments.flatMap(
      (corridor) => corridorPathToSegments(this.normalizeCorridor(corridor)),
    );
    this.nodeDragTopology.corridorSegments.forEach((segment) => {
      if (!nodeIds.has(segment.sourceNodeId) || !nodeIds.has(segment.targetNodeId)) return;
      const points = [segment.sourcePosition, ...segment.drawNodes, segment.targetPosition].map(
        (point) =>
          new Vec2D(
            (point.x - center.getX()) * factor + center.getX(),
            (point.y - center.getY()) * factor + center.getY(),
          ),
      );
      const source = this.nodeCenter(this.editorView.getNodeFromId(segment.sourceNodeId));
      const target = this.nodeCenter(this.editorView.getNodeFromId(segment.targetNodeId));
      const transformed = this.transformSegmentPoints(points, source, target);
      segment.sourcePosition = source.toPointDto();
      segment.targetPosition = target.toPointDto();
      segment.drawNodes = segment.drawNodes.map((point, index) => ({
        ...point,
        ...transformed[index + 1].toPointDto(),
      }));
    });
    this.updateMovedNodes();
  }

  endNodeDrag() {
    this.nodeDragTopology = null;
    this.selectedDrawNodeStartPositions.clear();
    this.undoService.recordCurrentVersion();
  }

  getRoutingPort(node: Node, port: Port): TrainrunSectionRoutingPort {
    return this.endpointRoutingPorts.get(`${node.getId()}:${port.getId()}`) ?? port;
  }

  enablePointerEvents() {
    this.backgroundGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.editorView.transitionsView.transitionsGroup
      ?.selectAll("path.corridor-node-band")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.editorView.trainrunSectionsView.trainrunSectionGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.interactionGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.drawNodeGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.drawNodePinGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.handleGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
    this.trackControlGroup
      ?.selectAll("*")
      .classed(StaticDomTags.TAG_ENFORCE_DISABLE_ALL_POINTER_EVENTS, false);
  }

  startPreviewLine(event: MouseEvent, startNode: Node) {
    if (!this.active || !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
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
      const edgeKey = this.corridorKey(startNodeId, endNode.getId());
      if (!this.manualCorridorEdges.has(edgeKey)) {
        this.manualCorridorEdges.add(edgeKey);
        this.persistTopology();
        this.editorView.refreshAfterCorridorChange();
      }
      this.selectCorridor(existingCorridor);
      return true;
    }

    const corridor = this.createCorridor(startNodeId, endNode.getId());
    this.corridors.set(corridor.key, corridor);
    this.manualCorridorEdges.add(this.corridorKey(startNodeId, endNode.getId()));
    this.persistTopology();
    this.updateCorridors(this.currentTrainrunSections);
    this.persistTopology();
    this.selectedCorridorKey =
      this.findCorridorForEdge(startNodeId, endNode.getId())?.key ?? corridor.key;
    this.selectedDrawNodeKey = null;
    this.renderCorridors();
    this.editorView.refreshAfterCorridorChange();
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

  private convertDrawNodeToNode(key: string) {
    const corridor = [...this.corridors.values()].find((item) => key.startsWith(`${item.key}:`));
    const index = corridor ? Number(key.slice(corridor.key.length + 1)) : -1;
    const segment = corridor && this.drawNodeSegment(corridor, index);
    if (!corridor || !segment || corridor.pathNodeIds[index - 1] !== null) {
      throw new Error(`Cannot convert DrawNode ${key}: its corridor no longer exists`);
    }
    if (!this.editorView.addNode || !this.editorView.replaceIntermediateStopWithNode) {
      throw new Error("Node insertion callbacks are not bound");
    }
    const position = corridor.points[index].copy();
    const edgeSections = corridor.sections.filter(
      (section) =>
        this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === segment.key,
    );
    const sections = edgeSections
      .filter((section) => this.sectionUsesDrawNode(corridor.points[index], section.getId()))
      .map((section) => ({
        section,
        originalSource: section.getSourceNodeId(),
        originalTarget: section.getTargetNodeId(),
      }));
    if (sections.length && !this.editorView.toggleNonStop) {
      throw new Error("Non-stop transition callback is not bound");
    }
    const remainingSections = edgeSections.length - sections.length;
    if (remainingSections && !this.editorView.cloneCorridorResource) {
      throw new Error("Corridor resource cloning callback is not bound");
    }
    const originalGeometry = corridorPathToSegments(this.toDto(corridor)).find(
      (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === segment.key,
    );
    const originalSegment = this.editorView
      .getTopologyData()
      .corridorSegments.find(
        (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === segment.key,
      );
    if (!originalGeometry || !originalSegment || originalSegment.resourceId === undefined) {
      throw new Error(`Missing corridor geometry or resource for DrawNode ${key}`);
    }
    const visualPaths = corridor.visualPaths?.get(segment.key);
    const convertedId = this.getDrawNodeMembership(corridor.points[index]).id;
    const originalDrawNodes = originalGeometry.drawNodes.map((point) => ({...point}));
    if (visualPaths && convertedId === undefined) {
      throw new Error(`Missing DrawNode ID for ${key}`);
    }
    const visualSections = sections.map((entry) => {
      const individual = visualPaths?.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === entry.section.getId(),
      );
      const ids = individual?.drawNodeIds ?? visualPaths?.visualPath?.drawNodeIds ?? [];
      if (visualPaths && !ids.includes(convertedId)) {
        throw new Error(`Missing DrawNode ${convertedId} in section ${entry.section.getId()}`);
      }
      return {...entry, ids: [...ids], individual: !!individual};
    });
    const firstNodeIndex = this.findPreviousNodePointIndex(corridor, index - 1);
    const originalPointIndex = index - firstNodeIndex - 1;
    originalGeometry.drawNodes.splice(
      segment.nodeIds[0] < segment.nodeIds[1]
        ? originalPointIndex
        : originalGeometry.drawNodes.length - 1 - originalPointIndex,
      1,
    );

    this.undoService.recordCurrentVersion();
    this.undoService.pauseUndoRecording();
    try {
      const node = this.editorView.addNode(
        position.getX() - NODE_MIN_WIDTH / 2,
        position.getY() - NODE_MIN_HEIGHT / 2,
      );
      this.manualCorridorEdges.add(segment.key);
      this.insertPathNode(corridor, index - 1, node);
      corridor.points.splice(index + 1, 1);
      corridor.pathNodeIds.splice(index, 1);
      const splitGeometry = corridorPathToSegments(this.toDto(corridor));
      this.persistTopology();
      const topology = structuredClone(this.editorView.getTopologyData());
      topology.corridorSegments.forEach((item) => {
        const geometry = splitGeometry.find(
          (part) =>
            this.corridorKey(part.sourceNodeId, part.targetNodeId) ===
            this.corridorKey(item.sourceNodeId, item.targetNodeId),
        );
        if (geometry) item.drawNodes = geometry.drawNodes;
      });

      const splitSections: Array<(typeof visualSections)[number] & {newSectionId: number}> = [];
      visualSections.forEach((entry) => {
        const {section, originalTarget} = entry;
        const existingIds = new Set(
          this.trainrunSectionService
            .getAllTrainrunSectionsForTrainrun(section.getTrainrunId())
            .map((item) => item.getId()),
        );
        section.setNumberOfStops(section.getNumberOfStops() + 1);
        this.editorView.replaceIntermediateStopWithNode(
          section.getId(),
          Math.ceil(section.getNumberOfStops() / 2) - 1,
          node.getId(),
        );
        const newSection = this.trainrunSectionService
          .getAllTrainrunSectionsForTrainrun(section.getTrainrunId())
          .find((item) => !existingIds.has(item.getId()));
        if (!newSection) {
          throw new Error(`Splitting trainrun section ${section.getId()} did not create a section`);
        }
        splitSections.push({...entry, newSectionId: newSection.getId()});
        const transition = node.getTransition(section.getId());
        if (!transition) {
          throw new Error(`Missing transition for trainrun section ${section.getId()}`);
        }
        if (!transition.getIsNonStopTransit()) {
          this.editorView.toggleNonStop(node, transition);
        }
        const targetKey = this.corridorKey(node.getId(), originalTarget);
        topology.corridorSegments
          .filter((item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === targetKey)
          .forEach((item) => {
            item.drawNodes.forEach((point) => {
              if (point.trainrunSectionIds) {
                point.trainrunSectionIds = point.trainrunSectionIds.map((id) =>
                  id === section.getId() ? newSection.getId() : id,
                );
              }
            });
            item.pathPoints?.forEach((point) => {
              if (point.trainrunSectionIds) {
                point.trainrunSectionIds = point.trainrunSectionIds.map((id) =>
                  id === section.getId() ? newSection.getId() : id,
                );
              }
            });
          });
      });
      if (remainingSections > 0) {
        topology.corridorSegments.push({
          ...originalGeometry,
          ...(originalSegment.manual ? {manual: true} : {}),
          resourceId: this.editorView.cloneCorridorResource(originalSegment.resourceId),
        });
      }
      if (visualPaths) {
        const firstNodeId = originalSegment.sourceNodeId;
        const lastNodeId = originalSegment.targetNodeId;
        const split = (ids: readonly string[]) => {
          const position = ids.indexOf(convertedId);
          return position < 0 ? null : ([ids.slice(0, position), ids.slice(position + 1)] as const);
        };
        const defaultParts = visualPaths.visualPath && split(visualPaths.visualPath.drawNodeIds);
        const configureSide = (from: number, to: number, side: 0 | 1) => {
          const key = this.corridorKey(from, to);
          const item = topology.corridorSegments.find(
            (candidate) => this.corridorKey(candidate.sourceNodeId, candidate.targetNodeId) === key,
          );
          if (!item) throw new Error(`Missing split corridor ${key}`);
          const orient = (ids: readonly string[]) => (from < to ? [...ids] : [...ids].reverse());
          const defaultIds = defaultParts ? orient(defaultParts[side]) : [];
          const overrides = splitSections.flatMap((entry) => {
            const parts = split(entry.ids);
            if (!parts) throw new Error(`Cannot split section ${entry.section.getId()}`);
            const ids = orient(parts[side]);
            const sectionId =
              (side === 0) === (entry.originalSource === firstNodeId)
                ? entry.section.getId()
                : entry.newSectionId;
            if (
              !entry.individual &&
              ids.length === defaultIds.length &&
              ids.every((id, index) => id === defaultIds[index])
            ) {
              return [];
            }
            return [{trainrunSectionId: sectionId, drawNodeIds: ids}];
          });
          const referenced = new Set([
            ...defaultIds,
            ...overrides.flatMap((path) => path.drawNodeIds),
          ]);
          item.drawNodes = originalDrawNodes.filter(
            (point) => point.id !== convertedId && referenced.has(point.id),
          );
          item.visualPath = defaultParts ? {drawNodeIds: defaultIds} : null;
          item.visualTrainrunSectionPaths = overrides;
        };
        configureSide(firstNodeId, node.getId(), 0);
        configureSide(node.getId(), lastNodeId, 1);
        if (remainingSections > 0) {
          const original = topology.corridorSegments.find(
            (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === segment.key,
          );
          if (!original) throw new Error(`Missing remaining corridor ${segment.key}`);
          const movedIds = new Set(splitSections.map((entry) => entry.section.getId()));
          original.visualPath = visualPaths.visualPath && {
            drawNodeIds: visualPaths.visualPath.drawNodeIds.filter((id) => id !== convertedId),
          };
          original.visualTrainrunSectionPaths = visualPaths.visualTrainrunSectionPaths
            .filter((path) => !movedIds.has(path.trainrunSectionId))
            .map((path) => ({...path, drawNodeIds: [...path.drawNodeIds]}));
        }
      }
      this.editorView.setTopologyData(topology);
      this.selectedDrawNodeKey = null;
      this.setDrawNodeHover(null);
      this.uiInteractionService.showNodeBaseData();
    } finally {
      this.undoService.startUndoRecording();
    }
    this.editorView.refreshAfterCorridorChange();
  }

  insertNodeOnCorridor(node: Node) {
    this.updateCorridors(this.currentTrainrunSections);
    const position = this.nodeCenter(node);
    const nearest = this.findNearestCorridorSegment(position);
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
    try {
      this.insertNodesIntoCorridors([{node, sourceNodeId, targetNodeId}]);
    } catch (error) {
      if (!(error instanceof CorridorNodeInsertionError)) throw error;
      this.warnNodeInsertionFailed();
      return;
    }
    this.editorView.refreshAfterCorridorChange();
  }

  warnNodeInsertionFailed() {
    this.editorView.controller.showWarning(
      $localize`:@@app.view.editor-main-view.corridor.split.failed:The corridor could not be split at this position. Choose a different position or path.`,
    );
  }

  insertNodesIntoCorridors(insertions: CorridorNodeInsertion[]) {
    if (!insertions.length) return;
    const {topology, edgeKeys, plans} = this.planCorridorNodeInsertions(insertions);
    const prepared = plans.map((plan) => ({
      ...plan,
      resources: [...plan.graph.keys()].map((_, index) =>
        index === 0 && plan.edgeSections.length === plan.routes.length
          ? plan.segment.resourceId
          : this.editorView.cloneCorridorResource(plan.segment.resourceId),
      ),
    }));
    const replacements = prepared.map((plan) => {
      const {ordered, segment, edgeSections, routes, defaultParts, drawNodes, graph} = plan;
      const remaining = edgeSections.length > routes.length;
      const splitRoutes = routes.map((route) => {
        const forward = route.sourceId === segment.sourceNodeId;
        const traversal = forward ? route.ordered : [...route.ordered].reverse();
        const sectionIds: number[] = [];
        let current = route.section;
        traversal.forEach((insertion, index) => {
          sectionIds[forward ? index : route.ordered.length - index] = current.getId();
          const existingIds = new Set(
            this.trainrunSectionService.getTrainrunSections().map((item) => item.getId()),
          );
          if (insertion.splitAtMiddle) current.setNumberOfStops(current.getNumberOfStops() + 1);
          else if (current.getNumberOfStops() < 1) current.setNumberOfStops(1);
          const stopIndex = insertion.splitAtMiddle
            ? Math.ceil(current.getNumberOfStops() / 2) - 1
            : 0;
          this.editorView.replaceIntermediateStopWithNode(
            current.getId(),
            stopIndex,
            insertion.node.getId(),
          );
          const created = this.trainrunSectionService
            .getTrainrunSections()
            .filter((item) => !existingIds.has(item.getId()));
          if (created.length !== 1 || created[0].getTrainrunId() !== current.getTrainrunId()) {
            throw new Error(`Cannot map split trainrun section ${current.getId()}`);
          }
          current = created[0];
        });
        sectionIds[forward ? route.ordered.length : 0] = current.getId();
        return {...route, sectionIds};
      });
      const nodeIds = [
        segment.sourceNodeId,
        ...ordered.map((item) => item.node.getId()),
        segment.targetNodeId,
      ];
      const sides = [...graph].map(([key, [from, to]], index) => {
        const orient = (ids: readonly string[]) => (from < to ? [...ids] : [...ids].reverse());
        const fromIndex = nodeIds.indexOf(from);
        const toIndex = nodeIds.indexOf(to);
        const forwardDefault = defaultParts
          ? defaultParts.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex)).flat()
          : [];
        const defaultIds = orient(fromIndex < toIndex ? forwardDefault : forwardDefault.reverse());
        const visualTrainrunSectionPaths = splitRoutes.flatMap((route) => {
          const routeNodes = [
            segment.sourceNodeId,
            ...route.ordered.map((item) => item.node.getId()),
            segment.targetNodeId,
          ];
          const routeIndex = routeNodes
            .slice(1)
            .findIndex((target, i) => this.corridorKey(routeNodes[i], target) === key);
          if (routeIndex < 0) return [];
          const routeIds = route.parts[routeIndex];
          const ids =
            routeNodes[routeIndex] < routeNodes[routeIndex + 1]
              ? [...routeIds]
              : [...routeIds].reverse();
          if (
            !route.individual &&
            ids.length === defaultIds.length &&
            ids.every((id, i) => id === defaultIds[i])
          ) {
            return [];
          }
          return [{trainrunSectionId: route.sectionIds[routeIndex], drawNodeIds: ids}];
        });
        const referenced = new Set([
          ...defaultIds,
          ...visualTrainrunSectionPaths.flatMap((path) => path.drawNodeIds),
        ]);
        return {
          sourceNodeId: Math.min(from, to),
          targetNodeId: Math.max(from, to),
          sourcePosition: this.nodeCenter(
            this.editorView.getNodeFromId(Math.min(from, to)),
          ).toPointDto(),
          targetPosition: this.nodeCenter(
            this.editorView.getNodeFromId(Math.max(from, to)),
          ).toPointDto(),
          resourceId: plan.resources[index],
          keepWhenUnused: segment.keepWhenUnused,
          manual: segment.manual,
          drawNodes: drawNodes.filter((point) => referenced.has(point.id)),
          visualPath: defaultParts ? {drawNodeIds: defaultIds} : null,
          visualTrainrunSectionPaths,
        };
      });
      const moved = new Set(routes.map((route) => route.section.getId()));
      const direct = remaining
        ? [
            {
              ...segment,
              visualTrainrunSectionPaths: segment.visualTrainrunSectionPaths.filter(
                (path) => !moved.has(path.trainrunSectionId),
              ),
            },
          ]
        : [];
      return [...direct, ...sides];
    });
    this.editorView.setTopologyData({
      corridorSegments: [
        ...topology.corridorSegments.filter(
          (segment) => !edgeKeys.has(this.corridorKey(segment.sourceNodeId, segment.targetNodeId)),
        ),
        ...replacements.flat(),
      ],
    });
  }

  validateNodesIntoCorridors(
    insertions: Array<{
      x: number;
      y: number;
      sourceNodeId: number;
      targetNodeId: number;
      sectionIds: number[];
    }>,
  ) {
    this.planCorridorNodeInsertions(
      insertions.map((insertion, index) => {
        const position = NodeService.alginNodeToRaster(new Vec2D(insertion.x, insertion.y));
        const node = {
          getId: () => -index - 1,
          getPositionX: () => position.getX(),
          getPositionY: () => position.getY(),
          getNodeWidth: () => NODE_MIN_WIDTH,
          getNodeHeight: () => NODE_MIN_HEIGHT,
        } as Node;
        return {...insertion, node};
      }),
    );
  }

  private planCorridorNodeInsertions(insertions: CorridorNodeInsertion[]) {
    const topology = structuredClone(this.editorView.getTopologyData());
    const allSections = this.trainrunSectionService.getTrainrunSections();
    const groups = new Map<string, CorridorNodeInsertion[]>();
    insertions.forEach((insertion) => {
      const key = this.corridorKey(insertion.sourceNodeId, insertion.targetNodeId);
      groups.set(key, [...(groups.get(key) ?? []), insertion]);
    });
    const edgeKeys = new Set(groups.keys());
    const newEdgeKeys = new Set<string>();
    const plans = [...groups].map(([key, group]) => {
      const segment = topology.corridorSegments.find(
        (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === key,
      );
      if (!segment || segment.resourceId === undefined) {
        throw new Error(`Missing corridor geometry or resource for ${key}`);
      }
      const nodeIds = new Set(group.map((item) => item.node.getId()));
      if (
        nodeIds.size !== group.length ||
        nodeIds.has(segment.sourceNodeId) ||
        nodeIds.has(segment.targetNodeId)
      ) {
        throw new Error(`Invalid inserted nodes on corridor ${key}`);
      }
      const edgeSections = allSections.filter(
        (section) => this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === key,
      );
      const selectedSets = group.map((item) => {
        const selected = new Set(item.sectionIds ?? edgeSections.map((section) => section.getId()));
        if (
          (item.sectionIds && selected.size !== item.sectionIds.length) ||
          [...selected].some((id) => !edgeSections.some((section) => section.getId() === id))
        ) {
          throw new Error(`Cannot map selected trainrun sections on corridor ${key}`);
        }
        return selected;
      });
      const sections = edgeSections.filter((section) =>
        selectedSets.some((selected) => selected.has(section.getId())),
      );
      if (sections.length && !this.editorView.replaceIntermediateStopWithNode) {
        throw new Error("Trainrun stop replacement callback is not bound");
      }
      if (!this.editorView.cloneCorridorResource) {
        throw new Error("Corridor resource cloning callback is not bound");
      }
      if (!this.editorView.getCorridorTrackCount) {
        throw new Error("Corridor track count callback is not bound");
      }
      this.editorView.getCorridorTrackCount(segment.resourceId);
      if (segment.visualPath === undefined || !segment.visualTrainrunSectionPaths) {
        throw new Error(`Missing visual paths for corridor ${key}`);
      }
      const drawNodes = segment.drawNodes.map((point) => {
        if (point.id === undefined) throw new Error(`Missing DrawNode ID on corridor ${key}`);
        return {...point, id: point.id};
      });
      const visual = {
        sourceNodeId: segment.sourceNodeId,
        targetNodeId: segment.targetNodeId,
        resourceId: segment.resourceId,
        keepWhenUnused: segment.keepWhenUnused,
        drawNodes,
        visualPath: segment.visualPath,
        visualTrainrunSectionPaths: segment.visualTrainrunSectionPaths,
      };
      validateVisualSegment(visual, new Set(edgeSections.map((section) => section.getId())));
      const points = new Map(drawNodes.map((point) => [point.id, new Vec2D(point.x, point.y)]));
      const source = this.nodeCenter(this.editorView.getNodeFromId(segment.sourceNodeId));
      const target = this.nodeCenter(this.editorView.getNodeFromId(segment.targetNodeId));
      const locate = (ids: readonly string[], candidates: CorridorNodeInsertion[]) => {
        const path = [source, ...ids.map((id) => points.get(id)), target];
        const cuts = candidates
          .map((insertion) => {
            const position = this.nodeCenter(insertion.node);
            let closest = Infinity;
            let link = -1;
            let ambiguous = false;
            for (let index = 0; index < path.length - 1; index++) {
              const distance = distanceToSegment(position, path[index], path[index + 1]);
              if (distance < closest - 1e-8) {
                closest = distance;
                link = index;
                ambiguous = false;
              } else if (Math.abs(distance - closest) <= 1e-8) {
                ambiguous = true;
              }
            }
            if (ambiguous || link < 0 || !Number.isFinite(closest)) {
              throw new CorridorNodeInsertionError(
                `Ambiguous insertion position on corridor ${key}`,
              );
            }
            const dx = path[link + 1].getX() - path[link].getX();
            const dy = path[link + 1].getY() - path[link].getY();
            const length = dx * dx + dy * dy;
            const fraction =
              length === 0
                ? 0
                : Math.max(
                    0,
                    Math.min(
                      1,
                      ((position.getX() - path[link].getX()) * dx +
                        (position.getY() - path[link].getY()) * dy) /
                        length,
                    ),
                  );
            return {insertion, link, fraction};
          })
          .sort((a, b) => a.link - b.link || a.fraction - b.fraction);
        if (
          cuts.some(
            (cut, index) =>
              index > 0 &&
              cut.link === cuts[index - 1].link &&
              Math.abs(cut.fraction - cuts[index - 1].fraction) <= 1e-8,
          )
        ) {
          throw new CorridorNodeInsertionError(`Ambiguous insertion order on corridor ${key}`);
        }
        return cuts;
      };
      const needsTemplateChain =
        segment.visualPath !== null || selectedSets.some((selected) => selected.size === 0);
      const defaultCuts = needsTemplateChain
        ? locate(segment.visualPath?.drawNodeIds ?? [], group)
        : [];
      const routes = sections.map((section) => {
        const override = segment.visualTrainrunSectionPaths.find(
          (path) => path.trainrunSectionId === section.getId(),
        );
        const ids = override?.drawNodeIds ?? segment.visualPath?.drawNodeIds ?? [];
        const selected = group.filter((_, index) => selectedSets[index].has(section.getId()));
        return {
          section,
          sourceId: section.getSourceNodeId(),
          individual: override !== undefined,
          ids,
          cuts: locate(ids, selected),
        };
      });
      const ordered = needsTemplateChain ? defaultCuts.map((cut) => cut.insertion) : group;
      const parts = (ids: readonly string[], cuts: ReturnType<typeof locate>) => {
        let previous = 0;
        const result = cuts.map((cut) => {
          const part = ids.slice(previous, cut.link);
          previous = cut.link;
          return part;
        });
        return [...result, ids.slice(previous)];
      };
      const defaultParts =
        segment.visualPath === null ? null : parts(segment.visualPath.drawNodeIds, defaultCuts);
      const splitRoutes = routes.map((route) => ({
        ...route,
        ordered: route.cuts.map((cut) => cut.insertion),
        parts: parts(route.ids, route.cuts),
      }));
      const chain = [
        segment.sourceNodeId,
        ...ordered.map((item) => item.node.getId()),
        segment.targetNodeId,
      ];
      const graph = new Map<string, [number, number]>();
      const addChain = (nodes: number[]) =>
        nodes.slice(1).forEach((to, index) => {
          const from = nodes[index];
          graph.set(this.corridorKey(from, to), [from, to]);
        });
      if (needsTemplateChain) addChain(chain);
      splitRoutes.forEach((route) =>
        addChain([
          segment.sourceNodeId,
          ...route.ordered.map((item) => item.node.getId()),
          segment.targetNodeId,
        ]),
      );
      graph.forEach((_, sideKey) => {
        if (
          newEdgeKeys.has(sideKey) ||
          topology.corridorSegments.some(
            (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === sideKey,
          )
        ) {
          throw new CorridorNodeInsertionError(
            `Cannot split corridor into existing segment ${sideKey}`,
          );
        }
        newEdgeKeys.add(sideKey);
      });
      return {
        ordered,
        key,
        segment,
        drawNodes,
        edgeSections,
        routes: splitRoutes,
        defaultParts,
        graph,
      };
    });

    return {topology, edgeKeys, plans};
  }

  private insertPathNode(corridor: Corridor, segmentIndex: number, node: Node) {
    const sourceIndex = this.findPreviousNodePointIndex(corridor, segmentIndex);
    const targetIndex = this.findNextNodePointIndex(corridor, segmentIndex + 1);
    const source = this.getNodeIdAtPathIndex(corridor, sourceIndex);
    const target = this.getNodeIdAtPathIndex(corridor, targetIndex);
    if (source !== null && target !== null) {
      const oldKey = this.corridorKey(source, target);
      const existing = new Map(
        this.editorView
          .getTopologyData()
          .corridorSegments.map((segment) => [
            this.corridorKey(segment.sourceNodeId, segment.targetNodeId),
            segment.resourceId,
          ]),
      );
      const resourceId = this.pendingSegmentResources.get(oldKey) ?? existing.get(oldKey);
      const leftKey = this.corridorKey(source, node.getId());
      const rightKey = this.corridorKey(node.getId(), target);
      const leftResource = this.pendingSegmentResources.get(leftKey) ?? existing.get(leftKey);
      const rightResource = this.pendingSegmentResources.get(rightKey) ?? existing.get(rightKey);
      if (resourceId !== undefined) {
        if (!this.editorView.cloneCorridorResource) {
          throw new Error("Corridor resource cloning callback is not bound");
        }
        this.pendingSegmentResources.delete(oldKey);
        this.pendingSegmentResources.set(leftKey, leftResource ?? resourceId);
        this.pendingSegmentResources.set(
          rightKey,
          rightResource ??
            (leftResource === undefined
              ? this.editorView.cloneCorridorResource(resourceId)
              : resourceId),
        );
      }
      if (this.manualCorridorEdges.delete(oldKey)) {
        this.manualCorridorEdges.add(this.corridorKey(source, node.getId()));
        this.manualCorridorEdges.add(this.corridorKey(node.getId(), target));
      }
    }
    corridor.points.splice(segmentIndex + 1, 0, this.nodeCenter(node));
    corridor.pathNodeIds.splice(segmentIndex, 0, node.getId());
  }

  private findNearestCorridorSegment(
    position: Vec2D,
    requiredEdgeKey?: string,
  ): {corridor: Corridor; segmentIndex: number; distance: number} | null {
    let nearest: {corridor: Corridor; segmentIndex: number; distance: number} | null = null;
    this.corridors.forEach((corridor) => {
      for (let index = 0; index < corridor.points.length - 1; index++) {
        if (requiredEdgeKey) {
          const sourcePathIndex = this.findPreviousNodePointIndex(corridor, index);
          const targetPathIndex = this.findNextNodePointIndex(corridor, index + 1);
          const sourceNodeId = this.getNodeIdAtPathIndex(corridor, sourcePathIndex);
          const targetNodeId = this.getNodeIdAtPathIndex(corridor, targetPathIndex);
          if (
            sourceNodeId === null ||
            targetNodeId === null ||
            this.corridorKey(sourceNodeId, targetNodeId) !== requiredEdgeKey
          ) {
            continue;
          }
        }

        const distance = distanceToSegment(
          position,
          corridor.points[index],
          corridor.points[index + 1],
        );
        if (!nearest || distance < nearest.distance) {
          nearest = {corridor, segmentIndex: index, distance};
        }
      }
    });
    return nearest;
  }

  private updateCorridors(
    trainrunSections: TrainrunSection[],
    dragTopology?: CorridorSegmentTopologyDto,
  ) {
    const sectionGroups = d3.group(trainrunSections, (section) =>
      this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()),
    );
    const storedCorridors = this.editorView
      .getTopologyData()
      .corridorSegments.flatMap((corridor) =>
        corridorPathToSegments(this.normalizeCorridor(corridor)),
      )
      .filter(
        (corridor) =>
          corridor.manual === true ||
          sectionGroups.has(this.corridorKey(corridor.sourceNodeId, corridor.targetNodeId)),
      )
      .map((corridor) => this.normalizeCorridor(corridor));
    this.manualCorridorEdges = new Set(
      storedCorridors
        .filter((corridor) => corridor.manual === true)
        .map((corridor) => this.corridorKey(corridor.sourceNodeId, corridor.targetNodeId)),
    );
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
    const dragGeometry = dragTopology
      ? this.getStoredSegmentGeometry(
          dragTopology.corridorSegments
            .flatMap((corridor) => corridorPathToSegments(this.normalizeCorridor(corridor)))
            .map((corridor) => this.normalizeCorridor(corridor)),
        )
      : null;
    const endNodeIds = new Set<number>();
    trainrunSections.forEach((section) => {
      [section.getSourceNode(), section.getTargetNode()].forEach((node) => {
        if (node.isEndNode(section)) {
          endNodeIds.add(node.getId());
        }
      });
    });
    const storedByEdge = new Map(
      storedCorridors.map((segment) => [
        this.corridorKey(segment.sourceNodeId, segment.targetNodeId),
        segment,
      ]),
    );
    graph.forEach((neighbors, nodeId) => {
      if (neighbors.size !== 2) return;
      const counts = [...neighbors].map((neighbor) => {
        const key = this.corridorKey(nodeId, neighbor);
        return storedByEdge.has(key) ? this.getSegmentTrackCount(key) : 2;
      });
      if (counts[0] !== counts[1]) endNodeIds.add(nodeId);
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
        const stored = dragGeometry?.get(edgeKey) ?? segmentGeometry.get(edgeKey);
        const storedSegment =
          stored && stored.fromNodeId === fromNodeId
            ? stored.points
            : stored
              ? [...stored.points].reverse()
              : this.createDefaultSegment(fromNodeId, toNodeId);
        const segment =
          dragGeometry?.has(edgeKey) && this.hasNode(fromNodeId) && this.hasNode(toNodeId)
            ? this.transformSegmentForMovedNodes(storedSegment, fromNodeId, toNodeId)
            : storedSegment;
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
          ...(dto.pathPoints ?? []).map((point) => this.createPathPoint(point)),
          new Vec2D(dto.targetPosition.x, dto.targetPosition.y),
        ],
        pathNodeIds: (dto.pathPoints ?? []).map((point) => point.nodeId ?? null),
        sections,
        visualPaths: new Map(
          [...sectionKeys].flatMap((edgeKey) => {
            const stored = storedByEdge.get(edgeKey);
            return stored?.visualPath === undefined
              ? []
              : [
                  [
                    edgeKey,
                    {
                      visualPath: stored.visualPath,
                      visualTrainrunSectionPaths: stored.visualTrainrunSectionPaths ?? [],
                    },
                  ],
                ];
          }),
        ),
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
        ...(dto.pathPoints ?? []).map((point) => this.createPathPoint(point)),
        new Vec2D(dto.targetPosition.x, dto.targetPosition.y),
      ],
      pathNodeIds: (dto.pathPoints ?? []).map((point) => point.nodeId ?? null),
      sections: [],
      visualPaths: new Map(),
    };
  }

  private normalizeCorridor(corridor: CorridorPathDto): CorridorPathDto {
    const pathPoints: CorridorPathPointDto[] = corridor.pathPoints?.length
      ? corridor.pathPoints.map((point) => ({
          ...point,
          position: {...point.position},
        }))
      : corridor.drawNodes.map((position) => ({
          position: {x: position.x, y: position.y},
          ...(position.id === undefined ? {} : {id: position.id}),
          ...(position.keepWhenUnused === undefined
            ? {}
            : {keepWhenUnused: position.keepWhenUnused}),
          ...(position.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...position.trainrunSectionIds]}),
          ...(position.shared === undefined ? {} : {shared: position.shared}),
          ...(position.retainWhenEmpty === undefined
            ? {}
            : {retainWhenEmpty: position.retainWhenEmpty}),
        }));
    const dto: CorridorPathDto = {
      ...corridor,
      sourcePosition: corridor.sourcePosition ?? this.getNodePosition(corridor.sourceNodeId),
      targetPosition: corridor.targetPosition ?? this.getNodePosition(corridor.targetNodeId),
      drawNodes: pathPoints
        .filter((point) => point.nodeId === undefined)
        .map((point) => ({
          ...point.position,
          ...(point.id === undefined ? {} : {id: point.id}),
          ...(point.keepWhenUnused === undefined ? {} : {keepWhenUnused: point.keepWhenUnused}),
          ...(point.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...point.trainrunSectionIds]}),
          ...(point.shared === undefined ? {} : {shared: point.shared}),
          ...(point.retainWhenEmpty === undefined ? {} : {retainWhenEmpty: point.retainWhenEmpty}),
        })),
      pathPoints,
    };
    const nodeIds = this.getCorridorNodeIds(dto);
    if (this.compareNodePaths(nodeIds, [...nodeIds].reverse()) <= 0) {
      return dto;
    }
    return {
      ...dto,
      sourceNodeId: dto.targetNodeId,
      targetNodeId: dto.sourceNodeId,
      sourcePosition: dto.targetPosition,
      targetPosition: dto.sourcePosition,
      drawNodes: [...dto.drawNodes].reverse(),
      pathPoints: [...(dto.pathPoints ?? [])].reverse(),
      ...(dto.visualPath
        ? {visualPath: {drawNodeIds: [...dto.visualPath.drawNodeIds].reverse()}}
        : {}),
      ...(dto.visualTrainrunSectionPaths
        ? {
            visualTrainrunSectionPaths: dto.visualTrainrunSectionPaths.map((path) => ({
              ...path,
              drawNodeIds: [...path.drawNodeIds].reverse(),
            })),
          }
        : {}),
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
    const segments = new Map<string, CorridorPathDto>();
    this.corridors.forEach((corridor) => {
      corridor.points.slice(1, -1).forEach((point, index) => {
        if (corridor.pathNodeIds[index] !== null) return;
        const edge = this.drawNodeSegment(corridor, index + 1);
        if (!edge || !corridor.visualPaths?.has(edge.key)) return;
        this.ensureDrawNodeId(corridor, point);
      });
      corridorPathToSegments(this.toDto(corridor)).forEach((segment) => {
        const key = this.corridorKey(segment.sourceNodeId, segment.targetNodeId);
        if (segments.has(key)) {
          throw new Error(`Duplicate corridor segment ${key}`);
        }
        const paths = corridor.visualPaths?.get(key);
        const previous = this.editorView
          .getTopologyData()
          .corridorSegments.find(
            (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === key,
          );
        const reconciled = paths
          ? this.reconcileVisualSegment(segment, paths, previous?.trainrunSectionIds ?? [])
          : segment;
        if (paths) {
          paths.visualPath = reconciled.visualPath;
          paths.visualTrainrunSectionPaths = reconciled.visualTrainrunSectionPaths;
        }
        segments.set(key, {
          ...reconciled,
          ...(paths
            ? {
                keepWhenUnused:
                  previous?.keepWhenUnused === true || this.manualCorridorEdges.has(key),
              }
            : {}),
          ...(this.manualCorridorEdges.has(key) ? {manual: true} : {}),
          ...(this.pendingSegmentResources.has(key)
            ? {resourceId: this.pendingSegmentResources.get(key)}
            : {}),
        });
      });
    });
    const corridors = [...segments.values()].sort(
      (first, second) =>
        first.sourceNodeId - second.sourceNodeId || first.targetNodeId - second.targetNodeId,
    );
    this.editorView.setTopologyData({corridorSegments: corridors});
    this.pendingSegmentResources.clear();
  }

  private ensureDrawNodeId(corridor: Corridor, point: Vec2D): string {
    const membership = this.getDrawNodeMembership(point);
    if (membership.id !== undefined) return membership.id;
    const edgeKey = this.drawNodeSegment(corridor, corridor.points.indexOf(point))?.key;
    const paths = corridor.visualPaths?.get(edgeKey);
    const trainrunSectionIds =
      paths && membership.trainrunSectionIds === undefined
        ? corridor.sections
            .filter(
              (section) =>
                this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) ===
                  edgeKey &&
                !paths.visualTrainrunSectionPaths.some(
                  (path) => path.trainrunSectionId === section.getId(),
                ),
            )
            .map((section) => section.getId())
        : membership.trainrunSectionIds;
    const usedIds = new Set(
      corridor.points.flatMap((item) => {
        const id = this.drawNodeMembership.get(item)?.id;
        return id === undefined ? [] : [id];
      }),
    );
    let next = 0;
    while (usedIds.has(`p${next}`)) next++;
    const id = `p${next}`;
    this.drawNodeMembership.set(point, {
      ...membership,
      id,
      ...(trainrunSectionIds === undefined ? {} : {trainrunSectionIds}),
    });
    return id;
  }

  private reconcileVisualSegment(
    segment: CorridorPathDto,
    paths: {
      visualPath: CorridorVisualPathDto | null;
      visualTrainrunSectionPaths: CorridorVisualTrainrunSectionPathDto[];
    },
    sectionIds: readonly number[],
  ): CorridorPathDto {
    const nodes = segment.drawNodes;
    const orderedIds = nodes.map((point) => {
      if (point.id === undefined) throw new Error("Missing DrawNode ID");
      return point.id;
    });
    const reconcile = (previous: readonly string[], wanted: ReadonlySet<string>) => {
      const result = previous.filter((id) => wanted.has(id));
      orderedIds.forEach((id, position) => {
        if (!wanted.has(id) || result.includes(id)) return;
        const next = result.findIndex((other) => orderedIds.indexOf(other) > position);
        result.splice(next < 0 ? result.length : next, 0, id);
      });
      return result;
    };
    const oldDefault = paths.visualPath?.drawNodeIds ?? [];
    const wantedDefault = new Set(
      nodes.flatMap((point) =>
        point.shared !== false && point.id !== undefined ? [point.id] : [],
      ),
    );
    const defaultIds = reconcile(oldDefault, wantedDefault);
    const oldOverrides = new Map(
      paths.visualTrainrunSectionPaths.map((path) => [path.trainrunSectionId, path]),
    );
    const visualTrainrunSectionPaths = sectionIds.flatMap((sectionId) => {
      const old = oldOverrides.get(sectionId);
      const wanted = new Set(
        nodes.flatMap((point) => {
          if (point.id === undefined) return [];
          if (point.trainrunSectionIds !== undefined) {
            return point.trainrunSectionIds.includes(sectionId) ? [point.id] : [];
          }
          return old && !old.drawNodeIds.includes(point.id) ? [] : [point.id];
        }),
      );
      const ids = reconcile(old?.drawNodeIds ?? oldDefault, wanted);
      if (
        !old &&
        ids.length === defaultIds.length &&
        ids.every((id, index) => id === defaultIds[index])
      ) {
        return [];
      }
      return [{trainrunSectionId: sectionId, drawNodeIds: ids}];
    });
    return {
      ...segment,
      visualPath:
        paths.visualPath === null && defaultIds.length === 0 ? null : {drawNodeIds: defaultIds},
      visualTrainrunSectionPaths,
    };
  }

  private toDto(corridor: Corridor): CorridorPathDto {
    return {
      sourceNodeId: corridor.sourceNodeId,
      targetNodeId: corridor.targetNodeId,
      sourcePosition: corridor.points[0].toPointDto(),
      targetPosition: corridor.points[corridor.points.length - 1].toPointDto(),
      drawNodes: corridor.points
        .slice(1, -1)
        .flatMap((point, index) =>
          corridor.pathNodeIds[index] === null
            ? [{...point.toPointDto(), ...this.getDrawNodeMembership(point)}]
            : [],
        ),
      pathPoints: corridor.points.slice(1, -1).map((point, index) => ({
        position: point.toPointDto(),
        ...(corridor.pathNodeIds[index] === null
          ? this.getDrawNodeMembership(point)
          : {nodeId: corridor.pathNodeIds[index]}),
      })),
    };
  }

  private createPathPoint(point: CorridorPathPointDto): Vec2D {
    const position = new Vec2D(point.position.x, point.position.y);
    if (point.nodeId === undefined) {
      this.drawNodeMembership.set(position, {
        ...(point.id === undefined ? {} : {id: point.id}),
        ...(point.keepWhenUnused === undefined ? {} : {keepWhenUnused: point.keepWhenUnused}),
        ...(point.trainrunSectionIds === undefined
          ? {}
          : {trainrunSectionIds: [...point.trainrunSectionIds]}),
        ...(point.shared === undefined ? {} : {shared: point.shared}),
        ...(point.retainWhenEmpty === undefined ? {} : {retainWhenEmpty: point.retainWhenEmpty}),
      });
    }
    return position;
  }

  private getDrawNodeMembership(point: Vec2D): DrawNodeMembership {
    const membership = this.drawNodeMembership.get(point);
    return {
      ...(membership?.id === undefined ? {} : {id: membership.id}),
      ...(membership?.keepWhenUnused === undefined
        ? {}
        : {keepWhenUnused: membership.keepWhenUnused}),
      ...(membership?.trainrunSectionIds === undefined
        ? {}
        : {trainrunSectionIds: [...membership.trainrunSectionIds]}),
      ...(membership?.shared === undefined ? {} : {shared: membership.shared}),
      ...(membership?.retainWhenEmpty === undefined
        ? {}
        : {retainWhenEmpty: membership.retainWhenEmpty}),
    };
  }

  private sectionUsesDrawNode(point: Vec2D, sectionId: number): boolean {
    const ids = this.drawNodeMembership.get(point)?.trainrunSectionIds;
    return ids === undefined || ids.includes(sectionId);
  }

  private sectionPointIndices(corridor: Corridor, section: TrainrunSection): number[] {
    const nodeIds = [corridor.sourceNodeId, ...corridor.pathNodeIds, corridor.targetNodeId];
    const source = nodeIds.indexOf(section.getSourceNodeId());
    const target = nodeIds.indexOf(section.getTargetNodeId());
    if (source < 0 || target < 0 || source === target) {
      return [];
    }
    const direction = source < target ? 1 : -1;
    const key = this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId());
    const paths = corridor.visualPaths?.get(key);
    if (paths) {
      const individual = paths.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === section.getId(),
      );
      const ids = individual?.drawNodeIds ?? paths.visualPath?.drawNodeIds ?? [];
      const orientedIds =
        section.getSourceNodeId() < section.getTargetNodeId() ? ids : [...ids].reverse();
      const candidates: number[] = [];
      for (let index = source + direction; index !== target; index += direction) {
        const membership = this.drawNodeMembership.get(corridor.points[index]);
        if (
          corridor.pathNodeIds[index - 1] === null &&
          this.sectionUsesDrawNode(corridor.points[index], section.getId()) &&
          !(
            individual &&
            membership?.id === undefined &&
            membership?.trainrunSectionIds === undefined
          )
        ) {
          candidates.push(index);
        }
      }
      const byId = new Map(
        candidates.flatMap((index) => {
          const id = this.drawNodeMembership.get(corridor.points[index])?.id;
          return id === undefined ? [] : [[id, index] as const];
        }),
      );
      const indices = orientedIds.flatMap((id) => {
        const index = byId.get(id);
        return index === undefined ? [] : [index];
      });
      candidates.forEach((index) => {
        if (indices.includes(index)) return;
        const insert = indices.findIndex((candidate) =>
          direction > 0 ? candidate > index : candidate < index,
        );
        indices.splice(insert < 0 ? indices.length : insert, 0, index);
      });
      return [source, ...indices, target];
    }
    const indices = [source];
    for (let index = source + direction; index !== target; index += direction) {
      if (
        corridor.pathNodeIds[index - 1] === null &&
        this.sectionUsesDrawNode(corridor.points[index], section.getId())
      ) {
        indices.push(index);
      }
    }
    indices.push(target);
    return indices;
  }

  private sectionsUsingDrawNode(corridor: Corridor, pointIndex: number): TrainrunSection[] {
    return corridor.sections.filter((section) =>
      this.sectionPointIndices(corridor, section).includes(pointIndex),
    );
  }

  private findSectionDrawNode(
    corridor: Corridor,
    section: TrainrunSection,
    position: Vec2D,
    exclude?: Vec2D,
  ): Vec2D | null {
    const edgeKey = this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId());
    return (
      corridor.points.slice(1, -1).find((point, index) => {
        const pointIndex = index + 1;
        if (
          point === exclude ||
          corridor.pathNodeIds[index] !== null ||
          this.drawNodeSegment(corridor, pointIndex)?.key !== edgeKey
        ) {
          return false;
        }
        return this.isPositionInDrawNode(corridor, point, position);
      }) ?? null
    );
  }

  private isPositionInDrawNode(corridor: Corridor, point: Vec2D, position: Vec2D): boolean {
    const index = corridor.points.indexOf(point);
    if (index < 1 || index >= corridor.points.length - 1) {
      return false;
    }
    const layout = this.drawNodeLayouts.get(`${corridor.key}:${index}`);
    const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
    const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
    return (
      Math.abs(position.getX() - point.getX()) <= width / 2 &&
      Math.abs(position.getY() - point.getY()) <= height / 2
    );
  }

  getDragScreenPosition(position: Vec2D): Vec2D {
    const matrix = this.interactionGroup.node().getScreenCTM();
    if (!matrix) {
      throw new Error("Cannot determine screen coordinates for DrawNode drag");
    }
    return new Vec2D(
      matrix.a * position.getX() + matrix.c * position.getY() + matrix.e,
      matrix.b * position.getX() + matrix.d * position.getY() + matrix.f,
    );
  }

  private isDrawNodeDragOutsideThreshold(start: Vec2D, position: Vec2D): boolean {
    return (
      Math.hypot(position.getX() - start.getX(), position.getY() - start.getY()) >
      DRAW_NODE_CREATION_THRESHOLD
    );
  }

  private canApplySectionDrawNodeDrag(
    drag: SectionDrawNodeDrag,
    position: Vec2D,
    screenPosition: Vec2D,
  ): boolean {
    if (drag.origin) {
      return true;
    }
    const distance = Math.hypot(
      screenPosition.getX() - drag.screenStart.getX(),
      screenPosition.getY() - drag.screenStart.getY(),
    );
    if (distance < SECTION_DRAG_PREVIEW_THRESHOLD) {
      return false;
    }
    if (distance > DRAW_NODE_CREATION_THRESHOLD) {
      return true;
    }
    const target = this.findSectionDrawNode(
      drag.corridor,
      drag.section,
      position,
      drag.preview ?? undefined,
    );
    return !!target && !this.sectionUsesDrawNode(target, drag.section.getId());
  }

  beginSectionDrawNodeDrag(
    section: TrainrunSection,
    position: Vec2D,
    origin?: Vec2D,
    screenPosition = position,
  ): void {
    const corridor = this.findCorridorForEdge(section.getSourceNodeId(), section.getTargetNodeId());
    if (!corridor) {
      return;
    }
    this.sectionDrawNodeDrag = {
      section,
      corridor,
      start: position,
      screenStart: screenPosition,
      origin: origin ?? null,
      originMembership: null,
      preview: null,
      previewIndex: null,
      target: null,
      targetMembership: null,
      linePreview: false,
      originalLinePath:
        !origin && this.editorView.trainrunSectionsView.trainrunSectionGroup
          ? this.editorView.trainrunSectionsView.getSectionDragPath(section)
          : null,
      gridVisible: false,
    };
  }

  updateSectionDrawNodeDrag(position: Vec2D, screenPosition = position): void {
    const drag = this.sectionDrawNodeDrag;
    if (!drag) {
      return;
    }
    const distance = Math.hypot(
      screenPosition.getX() - drag.screenStart.getX(),
      screenPosition.getY() - drag.screenStart.getY(),
    );
    if (!drag.origin) {
      this.drawNodeMergePreview = null;
      this.editorView.hideDragSnapOutline();
      const showGrid = distance >= SECTION_DRAG_PREVIEW_THRESHOLD;
      if (drag.gridVisible !== showGrid) {
        this.editorView.setDragGridVisible(showGrid);
        drag.gridVisible = showGrid;
      }
    }
    if (
      (drag.origin && this.isPositionInDrawNode(drag.corridor, drag.origin, position)) ||
      !this.canApplySectionDrawNodeDrag(drag, position, screenPosition)
    ) {
      if (drag.preview) {
        this.clearSectionDrawNodePreview(drag);
        this.renderSectionDrawNodeRoutes();
      }
      if (drag.originalLinePath && distance >= SECTION_DRAG_PREVIEW_THRESHOLD) {
        this.editorView.trainrunSectionsView.previewSectionDrag(
          drag.section,
          drag.start,
          position,
          drag.originalLinePath,
        );
        drag.linePreview = true;
      } else if (drag.linePreview) {
        this.editorView.trainrunSectionsView.clearSectionDragPreview(drag.section);
        drag.linePreview = false;
      }
      return;
    }
    if (drag.linePreview) {
      this.editorView.trainrunSectionsView.clearSectionDragPreview(drag.section);
      drag.linePreview = false;
    }
    if (!drag.preview) {
      const insertionIndex = drag.origin
        ? drag.corridor.points.indexOf(drag.origin)
        : this.getSectionDrawNodeInsertionIndex(drag.corridor, drag.section, drag.start);
      if (insertionIndex === null || insertionIndex < 1) {
        return;
      }
      if (drag.origin) {
        drag.originMembership = this.getDrawNodeMembership(drag.origin);
        this.setSectionDrawNodeMembership(drag.corridor, drag.section, drag.origin, false);
      }
      drag.preview = position.copy();
      drag.previewIndex = insertionIndex;
      this.drawNodeMembership.set(drag.preview, {
        shared: false,
        trainrunSectionIds: [drag.section.getId()],
      });
      drag.corridor.points.splice(insertionIndex, 0, drag.preview);
      drag.corridor.pathNodeIds.splice(insertionIndex - 1, 0, null);
    } else if (drag.target && drag.targetMembership) {
      this.drawNodeMembership.set(drag.target, drag.targetMembership);
      drag.target = null;
      drag.targetMembership = null;
      drag.corridor.points.splice(drag.previewIndex, 0, drag.preview);
      drag.corridor.pathNodeIds.splice(drag.previewIndex - 1, 0, null);
    }
    drag.preview.setData(position.getX(), position.getY());
    const target = drag.origin
      ? this.findSectionDrawNode(drag.corridor, drag.section, position, drag.preview)
      : null;
    if (target) {
      drag.target = target;
      drag.targetMembership = this.getDrawNodeMembership(target);
      this.setSectionDrawNodeMembership(drag.corridor, drag.section, target, true);
      const index = drag.corridor.points.indexOf(drag.preview);
      drag.corridor.points.splice(index, 1);
      drag.corridor.pathNodeIds.splice(index - 1, 1);
    }
    this.renderSectionDrawNodeRoutes();
    if (!drag.origin && !drag.target) {
      this.snapDrawNodePreview(drag.corridor, drag.preview, position);
      this.previewDrawNodeMerge(drag.corridor, drag.corridor.points.indexOf(drag.preview));
      if (this.drawNodeMergePreview) this.renderDrawNodeMergePreview(this.drawNodeMergePreview);
    }
  }

  private getDrawNodeSnapGuides(
    drag: Pick<SectionDrawNodeDrag, "corridor" | "section" | "preview">,
  ): DrawNodeSnapGuide[] {
    const pointIndex = drag.corridor.points.indexOf(drag.preview);
    const indices = this.sectionPointIndices(drag.corridor, drag.section);
    const index = indices.indexOf(pointIndex);
    const paths = this.trainrunDisplayPaths.get(drag.section.getId());
    if (index <= 0 || index >= indices.length - 1 || !paths) return [];

    const alignment = (sectionIndex: number, incoming: boolean): PortAlignment | undefined => {
      if (sectionIndex === 0) {
        const node = drag.section.getSourceNode();
        return this.getRoutingPort(
          node,
          node.getPort(drag.section.getSourcePortId()),
        ).getPositionAlignment();
      }
      if (sectionIndex === indices.length - 1) {
        const node = drag.section.getTargetNode();
        return this.getRoutingPort(
          node,
          node.getPort(drag.section.getTargetPortId()),
        ).getPositionAlignment();
      }
      const layout = this.drawNodeLayouts.get(`${drag.corridor.key}:${indices[sectionIndex]}`);
      const ports = layout?.portIndicesBySectionId.get(drag.section.getId());
      return incoming ? ports?.incomingAlignment : ports?.outgoingAlignment;
    };
    const guides: DrawNodeSnapGuide[] = [];
    for (const linkIndex of [index - 1, index]) {
      const points = paths.find((path) => path.key === `link-${linkIndex}`)?.points;
      const fromSide = alignment(linkIndex, false);
      const toSide = alignment(linkIndex + 1, true);
      if (!points || points.length < 2) continue;
      const from = points[0];
      const to = points[points.length - 1];
      const horizontal =
        (fromSide === PortAlignment.Left && toSide === PortAlignment.Right) ||
        (fromSide === PortAlignment.Right && toSide === PortAlignment.Left);
      const vertical =
        (fromSide === PortAlignment.Top && toSide === PortAlignment.Bottom) ||
        (fromSide === PortAlignment.Bottom && toSide === PortAlignment.Top);
      const sign = linkIndex === index - 1 ? 1 : -1;
      if (horizontal) {
        guides.push({axis: "y", delta: sign * (from.getY() - to.getY())});
      } else if (vertical) {
        guides.push({axis: "x", delta: sign * (from.getX() - to.getX())});
      }
    }
    return guides;
  }

  private snapDrawNodePreview(
    corridor: Corridor,
    point: Vec2D,
    position: Vec2D,
    setPosition: (position: Vec2D) => void = (next) => point.setData(next.getX(), next.getY()),
    render: () => void = () => this.renderSectionDrawNodeRoutes(),
  ): void {
    const contexts = this.sectionsUsingDrawNode(corridor, corridor.points.indexOf(point)).map(
      (section) => ({corridor, section, preview: point}),
    );
    const getGuides = () => contexts.flatMap((context) => this.getDrawNodeSnapGuides(context));
    const snapped = this.getRasterAlignedDrawNodePosition(position);
    const guides = getGuides();
    const screenPosition = this.getDragScreenPosition(position);
    const selected = new Map<"x" | "y", DrawNodeSnapGuide>();
    guides.forEach((guide) => {
      const offset = guide.axis === "x" ? new Vec2D(guide.delta, 0) : new Vec2D(0, guide.delta);
      const screenOffset = Vec2D.sub(
        this.getDragScreenPosition(Vec2D.add(position, offset)),
        screenPosition,
      );
      const distance = Vec2D.norm(screenOffset);
      const previous = selected.get(guide.axis);
      if (
        distance <= DRAW_NODE_ALIGNMENT_SNAP_DISTANCE &&
        (!previous || Math.abs(guide.delta) < Math.abs(previous.delta))
      ) {
        selected.set(guide.axis, guide);
      }
    });
    const x = selected.has("x") ? position.getX() + selected.get("x").delta : snapped.getX();
    const y = selected.has("y") ? position.getY() + selected.get("y").delta : snapped.getY();
    setPosition(new Vec2D(x, y));
    render();

    let actualGuides = getGuides();
    for (let pass = 0; pass < 2; pass++) {
      const invalid = [...selected.keys()].filter(
        (axis) =>
          !actualGuides.some((guide) => guide.axis === axis && Math.abs(guide.delta) < 0.001),
      );
      if (invalid.length === 0) break;
      invalid.forEach((axis) => selected.delete(axis));
      setPosition(
        new Vec2D(selected.has("x") ? x : snapped.getX(), selected.has("y") ? y : snapped.getY()),
      );
      render();
      actualGuides = getGuides();
    }
  }

  private clearSectionDrawNodePreview(drag: SectionDrawNodeDrag): void {
    if (drag.target && drag.targetMembership) {
      this.drawNodeMembership.set(drag.target, drag.targetMembership);
    }
    const previewIndex = drag.corridor.points.indexOf(drag.preview);
    if (previewIndex >= 0) {
      drag.corridor.points.splice(previewIndex, 1);
      drag.corridor.pathNodeIds.splice(previewIndex - 1, 1);
    }
    if (drag.origin && drag.originMembership) {
      this.drawNodeMembership.set(drag.origin, drag.originMembership);
    }
    drag.preview = null;
    drag.previewIndex = null;
    drag.target = null;
    drag.targetMembership = null;
    drag.originMembership = null;
  }

  endSectionDrawNodeDrag(position: Vec2D, screenPosition = position): void {
    const drag = this.sectionDrawNodeDrag;
    if (!drag) {
      return;
    }
    if (!drag.origin && drag.preview) {
      this.updateSectionDrawNodeDrag(position, screenPosition);
    }
    this.sectionDrawNodeDrag = null;
    if (drag.gridVisible) this.editorView.setDragGridVisible(false);
    const {corridor, section, origin} = drag;
    if (drag.linePreview) {
      this.editorView.trainrunSectionsView.clearSectionDragPreview(section);
    }
    const insideOrigin = !!origin && this.isPositionInDrawNode(corridor, origin, position);
    const mergeTarget = !origin ? this.drawNodeMergePreview?.target : null;
    this.drawNodeMergePreview = null;
    const hadPreview = !!drag.preview;
    const previewPosition = !origin && !drag.target ? drag.preview?.copy() : null;
    if (hadPreview) {
      this.clearSectionDrawNodePreview(drag);
    }
    if (
      insideOrigin ||
      !this.canApplySectionDrawNodeDrag(drag, position, screenPosition) ||
      (!origin &&
        (this.findNodeContainingPosition(position) ||
          (previewPosition && this.findNodeContainingPosition(previewPosition))))
    ) {
      if (hadPreview) {
        this.renderSectionDrawNodeRoutes();
      }
      return;
    }
    const destination = mergeTarget ?? this.findSectionDrawNode(corridor, section, position);
    if (!origin && destination && this.sectionUsesDrawNode(destination, section.getId())) {
      if (hadPreview) {
        this.renderSectionDrawNodeRoutes();
      }
      return;
    }
    const insertionIndex = this.getSectionDrawNodeInsertionIndex(corridor, section, drag.start);
    if (insertionIndex === null) {
      if (hadPreview) {
        this.renderSectionDrawNodeRoutes();
      }
      return;
    }
    const paths = corridor.visualPaths?.get(
      this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()),
    );
    const route = paths ? this.sectionPointIndices(corridor, section) : [];
    const routeIds = route
      .slice(1, -1)
      .map((index) => this.ensureDrawNodeId(corridor, corridor.points[index]));
    let routeInsertion = 0;
    if (paths && origin) {
      routeInsertion = routeIds.indexOf(this.ensureDrawNodeId(corridor, origin));
    } else if (paths) {
      let distance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < route.length - 1; index++) {
        const candidate = distanceToSegment(
          drag.start,
          corridor.points[route[index]],
          corridor.points[route[index + 1]],
        );
        if (candidate < distance) {
          distance = candidate;
          routeInsertion = index;
        }
      }
    }
    this.undoService.recordCurrentVersion();
    if (origin) {
      this.setSectionDrawNodeMembership(corridor, section, origin, false);
      const index = corridor.points.indexOf(origin);
      this.markDrawNodeSegmentManual(corridor, index);
      const membership = this.getDrawNodeMembership(origin);
      if (
        membership.trainrunSectionIds?.length === 0 &&
        !(membership.retainWhenEmpty ?? membership.shared !== false)
      ) {
        corridor.points.splice(index, 1);
        corridor.pathNodeIds.splice(index - 1, 1);
      }
    }
    let addedPoint: Vec2D | null = null;
    if (destination) {
      this.setSectionDrawNodeMembership(corridor, section, destination, true);
      this.markDrawNodeSegmentManual(corridor, corridor.points.indexOf(destination));
      addedPoint = destination;
    } else if (!origin) {
      const newPoint = previewPosition ?? position;
      this.drawNodeMembership.set(newPoint, {
        shared: false,
        retainWhenEmpty: false,
        trainrunSectionIds: [section.getId()],
      });
      corridor.points.splice(insertionIndex, 0, newPoint);
      corridor.pathNodeIds.splice(insertionIndex - 1, 0, null);
      if (!previewPosition) this.snapDrawNodeToRaster(corridor, insertionIndex);
      this.markDrawNodeSegmentManual(corridor, insertionIndex);
      addedPoint = newPoint;
    }
    if (paths) {
      if (origin && routeInsertion >= 0) routeIds.splice(routeInsertion, 1);
      if (addedPoint) {
        const id = this.ensureDrawNodeId(corridor, addedPoint);
        if (!routeIds.includes(id)) routeIds.splice(Math.max(0, routeInsertion), 0, id);
      }
      const ids =
        section.getSourceNodeId() < section.getTargetNodeId() ? routeIds : routeIds.reverse();
      const override = {trainrunSectionId: section.getId(), drawNodeIds: ids};
      const existing = paths.visualTrainrunSectionPaths.findIndex(
        (path) => path.trainrunSectionId === section.getId(),
      );
      if (existing < 0) paths.visualTrainrunSectionPaths.push(override);
      else paths.visualTrainrunSectionPaths[existing] = override;
    }
    this.hoveredDrawNodeKey = null;
    this.persistTopology();
    if (hadPreview) {
      this.renderSectionDrawNodeRoutes();
    }
    this.editorView.refreshAfterCorridorChange();
  }

  private renderSectionDrawNodeRoutes(): void {
    if (this.active) {
      this.renderCorridors();
      return;
    }
    this.applyCorridorRoutes();
    this.editorView.transitionsView.refreshRoutes();
    this.editorView.connectionsView.refreshRoutes();
    this.editorView.trainrunSectionsView.renderRoutedTrainrunSections(this.currentTrainrunSections);
    this.renderDrawNodes();
  }

  private setSectionDrawNodeMembership(
    corridor: Corridor,
    section: TrainrunSection,
    point: Vec2D,
    add: boolean,
  ): void {
    const current = this.getDrawNodeMembership(point);
    const edgeKey = this.drawNodeSegment(corridor, corridor.points.indexOf(point))?.key;
    const ids =
      current.trainrunSectionIds ??
      corridor.sections
        .filter(
          (item) => this.corridorKey(item.getSourceNodeId(), item.getTargetNodeId()) === edgeKey,
        )
        .map((item) => item.getId());
    const next = ids.filter((id) => id !== section.getId());
    if (add) {
      next.push(section.getId());
    }
    this.drawNodeMembership.set(point, {...current, trainrunSectionIds: next});
  }

  private getSectionDrawNodeInsertionIndex(
    corridor: Corridor,
    section: TrainrunSection,
    start: Vec2D,
  ): number | null {
    const indices = this.sectionPointIndices(corridor, section);
    if (indices.length < 2) {
      return null;
    }
    let nearest = 0;
    let distance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < indices.length - 1; index++) {
      const candidate = distanceToSegment(
        start,
        corridor.points[indices[index]],
        corridor.points[indices[index + 1]],
      );
      if (candidate < distance) {
        distance = candidate;
        nearest = index;
      }
    }
    const low = Math.min(indices[nearest], indices[nearest + 1]);
    const high = Math.max(indices[nearest], indices[nearest + 1]);
    let insertionIndex = low + 1;
    distance = Number.POSITIVE_INFINITY;
    for (let index = low; index < high; index++) {
      const candidate = distanceToSegment(
        start,
        corridor.points[index],
        corridor.points[index + 1],
      );
      if (candidate < distance) {
        distance = candidate;
        insertionIndex = index + 1;
      }
    }
    return insertionIndex;
  }

  private corridorKey(sourceNodeId: number, targetNodeId: number): string {
    return [Math.min(sourceNodeId, targetNodeId), Math.max(sourceNodeId, targetNodeId)].join(":");
  }

  private markDrawNodeSegmentManual(corridor: Corridor, pointIndex: number) {
    const sourceIndex = this.findPreviousNodePointIndex(corridor, pointIndex - 1);
    const targetIndex = this.findNextNodePointIndex(corridor, pointIndex + 1);
    const source = this.getNodeIdAtPathIndex(corridor, sourceIndex);
    const target = this.getNodeIdAtPathIndex(corridor, targetIndex);
    if (source !== null && target !== null) {
      this.manualCorridorEdges.add(this.corridorKey(source, target));
    }
  }

  private corridorPathKey(nodeIds: number[]): string {
    const reversedNodeIds = [...nodeIds].reverse();
    const canonicalNodeIds =
      this.compareNodePaths(nodeIds, reversedNodeIds) <= 0 ? nodeIds : reversedNodeIds;
    return canonicalNodeIds.length === 2
      ? this.corridorKey(canonicalNodeIds[0], canonicalNodeIds[1])
      : canonicalNodeIds.join(":");
  }

  private getCorridorNodeIds(corridor: CorridorPathDto): number[] {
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

  private getStoredSegmentGeometry(
    corridors: CorridorPathDto[],
  ): Map<string, CorridorSegmentGeometry> {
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

  private transformSegmentForMovedNodes(
    points: CorridorPathPointDto[],
    fromNodeId: number,
    toNodeId: number,
  ): CorridorPathPointDto[] {
    const newStart = this.getNodePosition(fromNodeId);
    const newEnd = this.getNodePosition(toNodeId);
    const transformed = this.transformSegmentPoints(
      points.map((point) => new Vec2D(point.position.x, point.position.y)),
      new Vec2D(newStart.x, newStart.y),
      new Vec2D(newEnd.x, newEnd.y),
    );
    return points.map((point, index) => ({...point, position: transformed[index].toPointDto()}));
  }

  private transformSegmentPoints(points: Vec2D[], newStart: Vec2D, newEnd: Vec2D): Vec2D[] {
    const oldStart = points[0];
    const oldEnd = points[points.length - 1];
    const weights = points.slice(1).map((point, index) => {
      const dx = Math.abs(point.getX() - points[index].getX());
      const dy = Math.abs(point.getY() - points[index].getY());
      return dx >= dy ? {x: dx, y: 0} : {x: 0, y: dy};
    });
    const total = weights.reduce((sum, weight) => ({x: sum.x + weight.x, y: sum.y + weight.y}), {
      x: 0,
      y: 0,
    });
    let x = 0;
    let y = 0;
    return points.map((point, index) => {
      if (index > 0) {
        x += weights[index - 1].x;
        y += weights[index - 1].y;
      }
      const xRatio = total.x ? x / total.x : index / (points.length - 1);
      const yRatio = total.y ? y / total.y : index / (points.length - 1);
      return new Vec2D(
        point.getX() +
          (newStart.getX() - oldStart.getX()) * (1 - xRatio) +
          (newEnd.getX() - oldEnd.getX()) * xRatio,
        point.getY() +
          (newStart.getY() - oldStart.getY()) * (1 - yRatio) +
          (newEnd.getY() - oldEnd.getY()) * yRatio,
      );
    });
  }

  private moveDrawNode(
    corridor: Corridor,
    pointIndex: number,
    originalPoints: Vec2D[],
    position: Vec2D,
  ) {
    const first = this.findPreviousNodePointIndex(corridor, pointIndex - 1);
    const last = this.findNextNodePointIndex(corridor, pointIndex + 1);
    const anchorForNeighbor = (neighborIndex: number): Vec2D => {
      if (
        neighborIndex <= first ||
        neighborIndex >= last ||
        corridor.pathNodeIds[neighborIndex - 1] !== null
      ) {
        return position;
      }
      const original = originalPoints[pointIndex];
      const neighbor = originalPoints[neighborIndex];
      const dx = neighbor.getX() - original.getX();
      const dy = neighbor.getY() - original.getY();
      const remainingMovement = (movement: number, gap: number) =>
        movement * gap > 0
          ? movement - Math.sign(movement) * Math.min(Math.abs(movement), Math.abs(gap))
          : movement;
      return new Vec2D(
        original.getX() + remainingMovement(position.getX() - original.getX(), dx),
        original.getY() + remainingMovement(position.getY() - original.getY(), dy),
      );
    };
    const left = this.transformSegmentPoints(
      originalPoints.slice(first, pointIndex + 1),
      originalPoints[first],
      anchorForNeighbor(pointIndex - 1),
    );
    const right = this.transformSegmentPoints(
      originalPoints.slice(pointIndex, last + 1),
      anchorForNeighbor(pointIndex + 1),
      originalPoints[last],
    );
    [...left, ...right.slice(1)].forEach((point, index) => {
      corridor.points[first + index].setData(point.getX(), point.getY());
    });
    corridor.points[pointIndex].setData(position.getX(), position.getY());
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

  private renderCorridors(routesPrepared = false) {
    const corridors = [...this.corridors.values()];
    let routesChanged = false;
    if (!routesPrepared) {
      const routingSignature = (section: TrainrunSection) =>
        [
          ...(section.getRoutedPath() ?? section.getPath()),
          ...(section.getRoutedMainSegment() ?? []),
        ]
          .map((point) => point.toString())
          .join("|");
      const previousRoutes = this.currentTrainrunSections.map(routingSignature);
      this.applyCorridorRoutes();
      this.editorView.transitionsView.refreshRoutes();
      this.editorView.connectionsView.refreshRoutes();
      routesChanged = this.currentTrainrunSections.some(
        (section, index) => previousRoutes[index] !== routingSignature(section),
      );
    }

    const bandSegments = new Map(
      corridors.map((corridor) => [corridor, this.getCorridorBandSegments(corridor)]),
    );
    this.renderCorridorBands(corridors, bandSegments);

    if (this.editorView.trainrunSectionsView.trainrunSectionGroup) {
      if (routesChanged) {
        this.editorView.trainrunSectionsView.renderRoutedTrainrunSections(
          this.currentTrainrunSections,
        );
      }
      this.editorView.trainrunSectionsView.trainrunSectionGroup
        .selectAll<SVGGElement, TrainrunSectionViewObject>(
          StaticDomTags.EDGE_ROOT_CONTAINER_DOM_REF,
        )
        .classed(
          "corridor-drawnode-dimmed",
          ({trainrunSection}) =>
            this.draggedDrawNodeSegment !== null &&
            this.corridorKey(
              trainrunSection.getSourceNodeId(),
              trainrunSection.getTargetNodeId(),
            ) !== this.draggedDrawNodeSegment.key,
        );
    }
    this.renderCorridorNodeBands(corridors, bandSegments);
    this.renderInteractionPaths(corridors, bandSegments);
    this.renderDrawNodes();
    const emptyCorridors = corridors.filter(
      (corridor) => !this.getOccupiedSection(this.getCorridorEdgeKeys(corridor)),
    );
    this.renderEndpoints(emptyCorridors);
    this.renderTransitionPins(emptyCorridors, bandSegments);
    this.renderTrackControls(corridors, bandSegments);
    this.renderPreviewLine();
    this.enablePointerEvents();
  }

  private renderCorridorBands(
    corridors: Corridor[],
    bandSegments: ReadonlyMap<Corridor, CorridorBandSegment[]>,
  ) {
    const backgroundJoin = this.backgroundGroup
      .selectAll<SVGGElement, Corridor>("g.corridor-band-group")
      .data(corridors, (corridor) => corridor.key);
    backgroundJoin.exit().remove();
    const backgroundEnter = backgroundJoin.enter().append("g").attr("class", "corridor-band-group");
    const backgroundMerged = backgroundEnter.merge(backgroundJoin);
    backgroundMerged.each((corridor, index, groups) => {
      const selected = corridor.key === this.selectedCorridorKey;
      const segments = corridor.pathNodeIds.includes(null)
        ? this.getCorridorBandSegments(corridor, true)
        : bandSegments.get(corridor);
      const drawNodeAreas = new Map<string, {path: string; bounds: Vec2D[]}[]>();
      corridor.points.slice(1, -1).forEach((position, index) => {
        const pointIndex = index + 1;
        if (corridor.pathNodeIds[index] !== null) return;
        const edge = this.drawNodeSegment(corridor, pointIndex);
        if (!edge) return;
        const layout = this.drawNodeLayouts.get(`${corridor.key}:${pointIndex}`);
        const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
        const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
        const left = position.getX() - width / 2;
        const right = position.getX() + width / 2;
        const top = position.getY() - height / 2;
        const bottom = position.getY() + height / 2;
        const radius = Math.min(NODE_ROUND_EDGE_SIZE, width / 2, height / 2);
        const area = {
          path: `M${left},${top + radius}L${left},${bottom - radius}Q${left},${bottom} ${left + radius},${bottom}L${right - radius},${bottom}Q${right},${bottom} ${right},${bottom - radius}L${right},${top + radius}Q${right},${top} ${right - radius},${top}L${left + radius},${top}Q${left},${top} ${left},${top + radius}Z`,
          bounds: [new Vec2D(left, top), new Vec2D(right, bottom)],
        };
        const areas = drawNodeAreas.get(edge.key) ?? [];
        areas.push(area);
        drawNodeAreas.set(edge.key, areas);
      });
      const visibleSegments = this.getVisibleCorridorBandSegments(corridor, segments);
      const visibleKeys = new Set(visibleSegments.map((segment) => segment.key));
      d3.select(groups[index])
        .selectAll<SVGPathElement, CorridorBandSegment>("path.corridor-band")
        .data(
          segments.filter((segment) => {
            if (visibleKeys.has(segment.key)) return true;
            const edgeKey = segment.key.slice(0, segment.key.lastIndexOf(":"));
            return (
              segment.key === `${edgeKey}:0` &&
              (drawNodeAreas.get(edgeKey) ?? []).some((area) =>
                this.editorView.doCullCheckPositionsInViewport(area.bounds),
              )
            );
          }),
          (segment) => segment.key,
        )
        .join("path")
        .attr("class", "corridor-band")
        .attr(
          "d",
          (segment) =>
            createCorridorBundlePath(segment.routes, NODE_PIN_SPAN) +
            (segment.sharedRoutes ?? []).map(createCorridorBundleFillPath).join("") +
            (segment.key.endsWith(":0")
              ? (drawNodeAreas.get(segment.key.slice(0, segment.key.lastIndexOf(":"))) ?? [])
                  .map((area) => area.path)
                  .join("")
              : ""),
        )
        .attr("fill", (segment) => {
          const edgeKey = segment.key.slice(0, segment.key.lastIndexOf(":"));
          return CORRIDOR_TRACK_COLORS[this.getSegmentTrackCount(edgeKey)];
        })
        .attr("stroke", "none")
        .attr("fill-opacity", CORRIDOR_BAND_FILL_OPACITY)
        .attr("opacity", 1)
        .classed("selected", selected)
        .classed("hover", corridor.key === this.hoveredCorridorKey)
        .classed(
          "corridor-drawnode-dimmed",
          (segment) =>
            this.draggedDrawNodeSegment !== null &&
            !segment.key.startsWith(`${this.draggedDrawNodeSegment.key}:`),
        )
        .classed("dragging", (segment) => this.isDraggedCorridorSegment(corridor, segment.key));
    });
  }

  private getSegmentTrackCount(edgeKey: string): TrackCount {
    const segment = this.editorView
      .getTopologyData()
      .corridorSegments.find(
        (item) => this.corridorKey(item.sourceNodeId, item.targetNodeId) === edgeKey,
      );
    if (segment?.resourceId === undefined || !this.editorView.getCorridorTrackCount) {
      throw new Error(`Missing track resource for corridor segment ${edgeKey}`);
    }
    return this.editorView.getCorridorTrackCount(segment.resourceId);
  }

  private renderTrackControls(
    corridors: Corridor[],
    bandSegments?: ReadonlyMap<Corridor, CorridorBandSegment[]>,
  ) {
    const nodeClearance = CORRIDOR_PIN_HIT_RADIUS + 2;
    const controls: CorridorTrackControl[] = corridors.flatMap((corridor) => {
      const bands = bandSegments?.get(corridor) ?? this.getCorridorBandSegments(corridor);
      const nodeIds = this.getCorridorNodeIds(corridor);
      return nodeIds.slice(1).flatMap((targetNodeId, index) => {
        const sourceNodeId = nodeIds[index];
        const key = this.corridorKey(sourceNodeId, targetNodeId);
        const empty =
          this.getCorridorSectionsForEdge(corridor, sourceNodeId, targetNodeId).length === 0;
        const edgeBands = bands.filter((item) => item.key.startsWith(`${key}:`));
        if (!edgeBands.length || edgeBands.some((band) => band.points.length < 2)) {
          throw new Error(`Missing routing geometry for corridor segment ${key}`);
        }
        return [edgeBands[0], edgeBands[edgeBands.length - 1]].map((band, side) => {
          const points = side === 0 ? band.points : [...band.points].reverse();
          const alignWithLine = empty;
          const direction = Vec2D.sub(points[1], points[0]);
          const directionIsVertical = Math.abs(direction.getY()) > Math.abs(direction.getX());
          const vertical = !alignWithLine && directionIsVertical;
          let angle = alignWithLine
            ? (Math.atan2(direction.getY(), direction.getX()) * 180) / Math.PI
            : 0;
          if (angle > 90) angle -= 180;
          if (angle < -90) angle += 180;
          const edgePosition = Vec2D.add(
            points[0],
            Vec2D.scale(Vec2D.normalize(direction), Math.min(38, Vec2D.norm(direction) / 2)),
          );
          const offsets = band.routes.map((route) => {
            const endpoint = side === 0 ? route[0] : route[route.length - 1];
            return directionIsVertical
              ? endpoint.getX() - points[0].getX()
              : endpoint.getY() - points[0].getY();
          });
          const minimum = Math.min(0, ...offsets) - NODE_PIN_SPAN / 2;
          const maximum = Math.max(0, ...offsets) + NODE_PIN_SPAN / 2;
          const offset = alignWithLine
            ? 0
            : maximum - minimum < 22.5
              ? (minimum + maximum) / 2
              : minimum + 11.25;
          let position = Vec2D.add(
            edgePosition,
            directionIsVertical ? new Vec2D(offset, 0) : new Vec2D(0, offset),
          );
          const radians = (angle * Math.PI) / 180;
          const halfWidth = alignWithLine
            ? 32 * Math.abs(Math.cos(radians)) + 11.25 * Math.abs(Math.sin(radians))
            : vertical
              ? 11.25
              : 32;
          const halfHeight = alignWithLine
            ? 32 * Math.abs(Math.sin(radians)) + 11.25 * Math.abs(Math.cos(radians))
            : vertical
              ? 32
              : 11.25;
          const nodeId = side === 0 ? sourceNodeId : targetNodeId;
          if (this.hasNode(nodeId)) {
            const node = this.editorView.getNodeFromId(nodeId);
            if (alignWithLine && Vec2D.norm(direction) > 0) {
              const unit = Vec2D.normalize(direction);
              const left = node.getPositionX() - halfWidth - nodeClearance;
              const right = node.getPositionX() + node.getNodeWidth() + halfWidth + nodeClearance;
              const top = node.getPositionY() - halfHeight - nodeClearance;
              const bottom =
                node.getPositionY() + node.getNodeHeight() + halfHeight + nodeClearance;
              if (
                position.getX() > left &&
                position.getX() < right &&
                position.getY() > top &&
                position.getY() < bottom
              ) {
                const exitX =
                  unit.getX() > 0
                    ? (right - position.getX()) / unit.getX()
                    : unit.getX() < 0
                      ? (left - position.getX()) / unit.getX()
                      : Infinity;
                const exitY =
                  unit.getY() > 0
                    ? (bottom - position.getY()) / unit.getY()
                    : unit.getY() < 0
                      ? (top - position.getY()) / unit.getY()
                      : Infinity;
                position = Vec2D.add(position, Vec2D.scale(unit, Math.min(exitX, exitY) + 0.001));
              }
            }
            if (!alignWithLine && vertical) {
              position.setY(
                direction.getY() >= 0
                  ? Math.max(
                      position.getY(),
                      node.getPositionY() + node.getNodeHeight() + halfHeight + nodeClearance,
                    )
                  : Math.min(position.getY(), node.getPositionY() - halfHeight - nodeClearance),
              );
            } else if (!alignWithLine) {
              position.setX(
                direction.getX() >= 0
                  ? Math.max(
                      position.getX(),
                      node.getPositionX() + node.getNodeWidth() + halfWidth + nodeClearance,
                    )
                  : Math.min(position.getX(), node.getPositionX() - halfWidth - nodeClearance),
              );
            }
          }
          const nodes = this.editorView.getNodes();
          let overlappingNode: Node | undefined;
          while (
            (overlappingNode = nodes.find(
              (node) =>
                position.getX() + halfWidth + nodeClearance > node.getPositionX() &&
                position.getX() - halfWidth - nodeClearance <
                  node.getPositionX() + node.getNodeWidth() &&
                position.getY() + halfHeight + nodeClearance > node.getPositionY() &&
                position.getY() - halfHeight - nodeClearance <
                  node.getPositionY() + node.getNodeHeight(),
            ))
          ) {
            position = directionIsVertical
              ? new Vec2D(
                  overlappingNode.getPositionX() - halfWidth - nodeClearance,
                  position.getY(),
                )
              : new Vec2D(
                  position.getX(),
                  overlappingNode.getPositionY() - halfHeight - nodeClearance,
                );
          }
          return {
            key: `${key}:${side}`,
            corridorKey: corridor.key,
            sourceNodeId,
            targetNodeId,
            position,
            vertical,
            angle,
            direction,
            alignWithLine,
            halfWidth,
            halfHeight,
            trackCount: this.getSegmentTrackCount(key),
          };
        });
      });
    });
    const placed: CorridorTrackControl[] = [];
    controls.forEach((control) => {
      const obstacles = [
        ...this.editorView.getNodes().map((node) => ({
          left: node.getPositionX() - control.halfWidth - nodeClearance,
          right: node.getPositionX() + node.getNodeWidth() + control.halfWidth + nodeClearance,
          top: node.getPositionY() - control.halfHeight - nodeClearance,
          bottom: node.getPositionY() + node.getNodeHeight() + control.halfHeight + nodeClearance,
        })),
        ...placed.map((other) => ({
          left: other.position.getX() - other.halfWidth - control.halfWidth - 2,
          right: other.position.getX() + other.halfWidth + control.halfWidth + 2,
          top: other.position.getY() - other.halfHeight - control.halfHeight - 2,
          bottom: other.position.getY() + other.halfHeight + control.halfHeight + 2,
        })),
      ];
      const overlaps = (position: Vec2D) =>
        obstacles.find(
          (obstacle) =>
            position.getX() > obstacle.left &&
            position.getX() < obstacle.right &&
            position.getY() > obstacle.top &&
            position.getY() < obstacle.bottom,
        );
      if (overlaps(control.position)) {
        const vector =
          control.alignWithLine && Vec2D.norm(control.direction) > 0
            ? Vec2D.normalize(control.direction)
            : control.vertical
              ? new Vec2D(1, 0)
              : new Vec2D(0, 1);
        const findFreePosition = (sign: number) => {
          const direction = Vec2D.scale(vector, sign);
          let position = control.position;
          let obstacle: (typeof obstacles)[number] | undefined;
          while ((obstacle = overlaps(position))) {
            const exitX =
              direction.getX() > 0
                ? (obstacle.right - position.getX()) / direction.getX()
                : direction.getX() < 0
                  ? (obstacle.left - position.getX()) / direction.getX()
                  : Infinity;
            const exitY =
              direction.getY() > 0
                ? (obstacle.bottom - position.getY()) / direction.getY()
                : direction.getY() < 0
                  ? (obstacle.top - position.getY()) / direction.getY()
                  : Infinity;
            position = Vec2D.add(position, Vec2D.scale(direction, Math.min(exitX, exitY) + 0.001));
          }
          return position;
        };
        const forward = findFreePosition(1);
        const backward = findFreePosition(-1);
        const forwardDistance = Vec2D.norm(Vec2D.sub(forward, control.position));
        const backwardDistance = Vec2D.norm(Vec2D.sub(backward, control.position));
        const preferred = control.vertical ? control.direction.getX() : control.direction.getY();
        control.position =
          forwardDistance + 0.01 < backwardDistance ||
          (Math.abs(forwardDistance - backwardDistance) <= 0.01 && preferred >= 0)
            ? forward
            : backward;
      }
      placed.push(control);
    });
    const visible = controls.filter((control) =>
      this.editorView.doCullCheckPositionsInViewport([control.position], 40),
    );
    const join = this.trackControlGroup
      .selectAll<SVGGElement, CorridorTrackControl>("g.corridor-track-control")
      .data(visible, (control) => control.key);
    join.exit().remove();
    const enter = join.enter().append("g").attr("class", "corridor-track-control");
    const merged = enter
      .merge(join)
      .classed("visible", (control) => this.isTrackControlVisible(control))
      .classed("drag-suppressed", this.draggedDrawNodeSegment !== null)
      .attr(
        "transform",
        (control) =>
          `translate(${control.position.getX()},${control.position.getY()}) rotate(${control.angle})`,
      )
      .on("mouseenter", (_, control) => {
        this.setHoveredTrackSegment(this.trackControlSegmentKey(control));
        this.setTrackControlScope(control);
      })
      .on("mouseleave", (event: MouseEvent) => {
        if (
          !(event.currentTarget instanceof Element) ||
          !event.currentTarget.contains(document.activeElement)
        ) {
          this.setTrackControlScope(null);
        }
        this.scheduleTrackControlHide();
      })
      .on("focusin", (_, control) => this.setTrackControlScope(control))
      .on("focusout", (event: FocusEvent) => {
        if (
          !(event.currentTarget instanceof Element) ||
          !(event.relatedTarget instanceof globalThis.Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          if (!(event.currentTarget instanceof Element) || !event.currentTarget.matches(":hover")) {
            this.setTrackControlScope(null);
          }
        }
      });
    merged.each((control, index, groups) => {
      const group = d3.select(groups[index]);
      group
        .selectAll<SVGRectElement, CorridorTrackControl>("rect.corridor-track-background")
        .data([control])
        .join("rect")
        .attr("class", "corridor-track-background")
        .attr("x", control.vertical ? -11.25 : -32)
        .attr("y", control.vertical ? -32 : -11.25)
        .attr("width", control.vertical ? 22.5 : 64)
        .attr("height", control.vertical ? 64 : 22.5)
        .attr("rx", 2)
        .attr("pointer-events", "none")
        .lower();
      group
        .selectAll<SVGTitleElement, CorridorTrackControl>("title")
        .data([control])
        .join("title")
        .lower();
      group
        .selectAll<SVGTextElement, CorridorTrackControl>("text.corridor-track-scope-label")
        .data([control])
        .join("text")
        .attr("class", `corridor-track-scope-label ${StaticDomTags.REMOVE_ON_EXPORT}`)
        .attr("x", 0)
        .attr("y", control.vertical ? -45 : 25)
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("aria-hidden", "true");
      const buttons = group
        .selectAll<SVGTextElement, TrackCount>("text.corridor-track-button")
        .data<TrackCount>([1, 2, 4], (count) => count);
      buttons
        .join("text")
        .attr("class", "corridor-track-button")
        .attr("x", (_, buttonIndex) => (control.vertical ? 0 : (buttonIndex - 1) * 21))
        .attr("y", (_, buttonIndex) => (control.vertical ? (buttonIndex - 1) * 21 : 0))
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("role", "button")
        .attr("tabindex", 0)
        .attr(
          "aria-disabled",
          String(!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()),
        )
        .attr("aria-pressed", (count) => String(count === control.trackCount))
        .classed("selected", (count) => count === control.trackCount)
        .text((count) => String(count))
        .on("mousedown", (event: MouseEvent) => event.stopPropagation())
        .on("click", (event: MouseEvent, count) => {
          event.stopPropagation();
          this.changeTrackCount(control, count);
        })
        .on("keydown", (event: KeyboardEvent, count) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            this.changeTrackCount(control, count);
          }
        });
    });
    this.updateTrackControlLabels();
    merged.raise();
    this.trackControlGroup.raise();
    this.handleGroup?.raise();
  }

  private trackControlSegmentKey(control: CorridorTrackControl): string {
    return control.key.slice(0, control.key.lastIndexOf(":"));
  }

  private setTrackControlScope(control: CorridorTrackControl | null) {
    this.backgroundGroup
      ?.selectAll<SVGPathElement, CorridorBandSegment>("path.corridor-band")
      .classed(
        "track-scope",
        (segment) =>
          !!control && segment.key.startsWith(`${this.trackControlSegmentKey(control)}:`),
      )
      .classed(
        "track-scope-excluded",
        (segment) =>
          !!control &&
          segment.corridorKey === control.corridorKey &&
          !segment.key.startsWith(`${this.trackControlSegmentKey(control)}:`),
      );
  }

  private isTrackControlVisible(control: CorridorTrackControl): boolean {
    return (
      control.corridorKey === this.selectedCorridorKey ||
      this.trackControlSegmentKey(control) === this.hoveredTrackSegmentKey
    );
  }

  private setHoveredTrackSegment(key: string | null) {
    if (this.trackControlHideTimer !== null) {
      window.clearTimeout(this.trackControlHideTimer);
      this.trackControlHideTimer = null;
    }
    this.hoveredTrackSegmentKey = key;
    this.trackControlGroup
      ?.selectAll<SVGGElement, CorridorTrackControl>("g.corridor-track-control")
      .classed("visible", (control) => this.isTrackControlVisible(control));
  }

  private scheduleTrackControlHide() {
    if (this.trackControlHideTimer !== null) window.clearTimeout(this.trackControlHideTimer);
    this.trackControlHideTimer = window.setTimeout(() => this.setHoveredTrackSegment(null), 100);
  }

  private hoverTrackSegment(event: MouseEvent, corridor: Corridor) {
    const [x, y] = d3.pointer(event, this.interactionGroup.node());
    const position = new Vec2D(x, y);
    let nearest: {key: string; distance: number} | null = null;
    this.getVisibleCorridorBandSegments(corridor).forEach((band) => {
      band.routes.forEach((route) => {
        route.slice(1).forEach((point, index) => {
          const distance = distanceToSegment(position, route[index], point);
          if (!nearest || distance < nearest.distance) {
            nearest = {key: band.key.slice(0, band.key.lastIndexOf(":")), distance};
          }
        });
      });
    });
    this.setHoveredTrackSegment(nearest?.key ?? null);
  }

  private changeTrackCount(control: CorridorTrackControl, count: TrackCount) {
    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) return;
    if (!this.editorView.setCorridorTrackCounts) {
      throw new Error("Corridor track counts callback is not bound");
    }
    if (count === control.trackCount) return;
    const wasSelected = this.selectedCorridorKey === control.corridorKey;
    this.editorView.setCorridorTrackCounts(
      [{sourceNodeId: control.sourceNodeId, targetNodeId: control.targetNodeId}],
      count,
    );
    this.updateCorridors(this.currentTrainrunSections);
    if (wasSelected) {
      const merged = [...this.corridors.values()].find((corridor) => {
        const nodeIds = this.getCorridorNodeIds(corridor);
        return nodeIds
          .slice(1)
          .some(
            (nodeId, index) =>
              this.corridorKey(nodeIds[index], nodeId) ===
              this.corridorKey(control.sourceNodeId, control.targetNodeId),
          );
      });
      if (!merged) {
        throw new Error(
          `Missing corridor after track count change for ${control.sourceNodeId}:${control.targetNodeId}`,
        );
      }
      this.selectedCorridorKey = merged.key;
    }
    this.renderCorridors();
    this.editorView.refreshAfterCorridorChange();
  }

  private renderCorridorNodeBands(
    corridors: Corridor[],
    bandSegments?: ReadonlyMap<Corridor, CorridorBandSegment[]>,
  ) {
    const bands =
      this.editorView.editorMode === EditorMode.CorridorEditing
        ? corridors
            .flatMap((corridor) => this.getCorridorNodeBands(corridor, bandSegments?.get(corridor)))
            .filter((band) =>
              this.editorView.doCullCheckPositionsInViewport(
                band.route,
                band.width / 2 + NODE_PIN_SPAN,
              ),
            )
        : [];
    this.editorView.transitionsView.transitionsGroup
      .selectAll<SVGPathElement, CorridorNodeBand>("path.corridor-node-band")
      .data(bands, (band) => band.key)
      .join("path")
      .attr("class", "corridor-node-band")
      .attr("d", (band) => band.path)
      .attr("fill", "var(--COLOR_DRAWNODE, #d3e1ec)")
      .attr("fill-opacity", CORRIDOR_BAND_FILL_OPACITY)
      .attr("opacity", 1)
      .classed(
        "corridor-drawnode-dimmed",
        (band) =>
          this.draggedDrawNodeSegment !== null &&
          (band.corridorKey !== this.draggedDrawNodeSegment.corridorKey ||
            !this.draggedDrawNodeSegment.nodeIds.some(
              (nodeId) => band.key === `${band.corridorKey}:${nodeId}`,
            )),
      )
      .attr("pointer-events", "none")
      .classed("selected", (band) => band.corridorKey === this.selectedCorridorKey)
      .classed("hover", (band) => band.corridorKey === this.hoveredCorridorKey);
  }

  private getCorridorNodeBands(
    corridor: Corridor,
    segments = this.getCorridorBandSegments(corridor),
  ): CorridorNodeBand[] {
    const nodeIds = this.getCorridorNodeIds(corridor);
    return nodeIds.slice(1, -1).flatMap((nodeId, index) => {
      if (!this.hasNode(nodeId)) {
        return [];
      }
      const previousKey = `${this.corridorKey(nodeIds[index], nodeId)}:`;
      const nextKey = `${this.corridorKey(nodeId, nodeIds[index + 2])}:`;
      const previous = segments.filter((segment) => segment.key.startsWith(previousKey)).at(-1);
      const next = segments.find((segment) => segment.key.startsWith(nextKey));
      if (!previous || !next) {
        throw new Error(`Missing corridor segments at node ${nodeId} in ${corridor.key}`);
      }
      const node = this.editorView.getNodeFromId(nodeId);
      const makePort = (segment: CorridorBandSegment, atEnd: boolean) => {
        const path = segment.points;
        const endpoint = atEnd ? path[path.length - 1] : path[0];
        const adjacent = atEnd ? path[path.length - 2] : path[1];
        const alignment = CorridorRouter.getPortAlignment(endpoint, adjacent);
        const horizontal = alignment === PortAlignment.Top || alignment === PortAlignment.Bottom;
        const values = segment.routes.map((route) => {
          const point = atEnd ? route[route.length - 1] : route[0];
          return horizontal ? point.getX() : point.getY();
        });
        const minimum = Math.min(...values);
        const maximum = Math.max(...values);
        const nodeStart = horizontal ? node.getPositionX() : node.getPositionY();
        const port: TrainrunSectionRoutingPort = {
          getPositionAlignment: () => alignment,
          getPositionIndex: () => ((minimum + maximum) / 2 - nodeStart) / NODE_PIN_SPAN - 0.5,
        };
        return {port, width: maximum - minimum + NODE_PIN_SPAN};
      };
      const source = makePort(previous, true);
      const target = makePort(next, false);
      const route = SimpleTrainrunSectionRouter.routeTransition(node, source.port, target.port);
      return [
        {
          key: `${corridor.key}:${nodeId}`,
          corridorKey: corridor.key,
          path: createCorridorBandPath(route, source.width, target.width),
          route,
          width: Math.max(source.width, target.width),
        },
      ];
    });
  }

  private renderInteractionPaths(
    corridors: Corridor[],
    bandSegments?: ReadonlyMap<Corridor, CorridorBandSegment[]>,
  ) {
    const pathJoin = this.interactionGroup
      .selectAll<SVGPathElement, Corridor>("path.corridor-hit-area")
      .data(corridors, (corridor) => corridor.key);
    pathJoin.exit().remove();
    pathJoin
      .enter()
      .append("path")
      .attr("class", "corridor-hit-area")
      .attr("fill", "transparent")
      .attr("stroke", "none")
      .attr("pointer-events", "fill")
      .style("cursor", "grab")
      .on("mouseover", (event: MouseEvent, corridor) => {
        if (this.hoveredCorridorKey !== corridor.key) {
          this.warnAboutFilteredCorridorTrains(corridor);
        }
        this.hoveredCorridorKey = corridor.key;
        this.hoverTrackSegment(event, corridor);
        this.backgroundGroup
          .selectAll<SVGPathElement, CorridorBandSegment>("path.corridor-band")
          .classed("hover", (item) => item.corridorKey === corridor.key);
        this.editorView.transitionsView.transitionsGroup
          .selectAll<SVGPathElement, CorridorNodeBand>("path.corridor-node-band")
          .classed("hover", (item) => item.corridorKey === corridor.key);
      })
      .on("mouseout", (_, corridor) => {
        this.scheduleTrackControlHide();
        if (this.hoveredCorridorKey === corridor.key) {
          this.hoveredCorridorKey = null;
          this.backgroundGroup
            .selectAll<SVGPathElement, CorridorBandSegment>("path.corridor-band")
            .classed("hover", false);
          this.editorView.transitionsView.transitionsGroup
            .selectAll<SVGPathElement, CorridorNodeBand>("path.corridor-node-band")
            .classed("hover", false);
        }
      })
      .on("mousemove", (event: MouseEvent, corridor) => this.hoverTrackSegment(event, corridor))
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
      .attr("display", this.active ? null : "none")
      .attr("d", (corridor) => this.getCorridorPath(corridor, bandSegments?.get(corridor)))
      .classed(
        "dragging",
        (corridor) =>
          this.activeEndpointDrag?.undocked &&
          corridor.key === this.activeEndpointDrag.endpoint.corridorKey,
      )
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
              this.editorView.setDragGridVisible(true);
              this.selectedCorridorKey = corridor.key;
              this.selectedDrawNodeKey = null;
              this.renderDrawNodes();
            }
            this.activeDrawNodeCreation = this.corridorDragStartPoints
              ? null
              : {
                  corridorKey: corridor.key,
                  pointIndex: null,
                  start: new Vec2D(event.x, event.y),
                  screenStart: this.getDragScreenPosition(new Vec2D(event.x, event.y)),
                  position: new Vec2D(event.x, event.y),
                  gridVisible: false,
                };
          })
          .on("drag", (event, corridor) => {
            if (this.activeDrawNodeCreation?.corridorKey === corridor.key) {
              const creation = this.activeDrawNodeCreation;
              this.drawNodeMergePreview = null;
              this.editorView.hideDragSnapOutline();
              const position = new Vec2D(event.x, event.y);
              const screenPosition = this.getDragScreenPosition(position);
              const showGrid =
                Vec2D.norm(Vec2D.sub(screenPosition, creation.screenStart)) >=
                SECTION_DRAG_PREVIEW_THRESHOLD;
              if (creation.gridVisible !== showGrid) {
                this.editorView.setDragGridVisible(showGrid);
                creation.gridVisible = showGrid;
              }
              if (!this.isDrawNodeDragOutsideThreshold(creation.screenStart, screenPosition)) {
                if (creation.pointIndex !== null) {
                  corridor.points.splice(creation.pointIndex, 1);
                  corridor.pathNodeIds.splice(creation.pointIndex - 1, 1);
                  creation.pointIndex = null;
                  this.draggedDrawNodeSegment = null;
                  this.renderCorridors();
                }
                return;
              }
              if (this.activeDrawNodeCreation.pointIndex === null) {
                const pointIndex = this.findDrawNodeInsertionIndex(corridor, creation.start);
                corridor.points.splice(pointIndex, 0, this.activeDrawNodeCreation.position);
                corridor.pathNodeIds.splice(pointIndex - 1, 0, null);
                this.activeDrawNodeCreation.pointIndex = pointIndex;
                this.setDraggedDrawNodeSegment(corridor, pointIndex);
                this.selectedCorridorKey = corridor.key;
                this.selectedDrawNodeKey = null;
              }
              this.activeDrawNodeCreation.position.setData(event.x, event.y);
              this.renderCorridors();
              this.snapDrawNodePreview(corridor, creation.position, position, undefined, () =>
                this.renderCorridors(),
              );
              this.previewDrawNodeMerge(corridor, corridor.points.indexOf(creation.position));
              if (this.drawNodeMergePreview) {
                this.renderDrawNodeMergePreview(this.drawNodeMergePreview);
              }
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
            this.editorView.setDragGridVisible(false);
            const drawNodeCreation = this.activeDrawNodeCreation;
            this.activeDrawNodeCreation = null;
            this.draggedDrawNodeSegment = null;
            const startPoints = this.corridorDragStartPoints;
            this.corridorDragStartPoints = null;
            if (drawNodeCreation?.corridorKey === corridor.key) {
              if (drawNodeCreation.pointIndex === null) {
                return;
              }
              const position = new Vec2D(event.x, event.y);
              drawNodeCreation.position.setData(position.getX(), position.getY());
              this.renderCorridors();
              this.snapDrawNodePreview(
                corridor,
                drawNodeCreation.position,
                position,
                undefined,
                () => this.renderCorridors(),
              );
              this.previewDrawNodeMerge(
                corridor,
                corridor.points.indexOf(drawNodeCreation.position),
              );
              if (
                !this.isDrawNodeDragOutsideThreshold(
                  drawNodeCreation.screenStart,
                  this.getDragScreenPosition(position),
                ) ||
                this.findNodeContainingPosition(position) ||
                this.findNodeContainingPosition(drawNodeCreation.position)
              ) {
                corridor.points.splice(drawNodeCreation.pointIndex, 1);
                corridor.pathNodeIds.splice(drawNodeCreation.pointIndex - 1, 1);
                this.drawNodeMergePreview = null;
                this.renderCorridors();
              } else {
                const preview = this.drawNodeMergePreview;
                if (preview) this.mergeDrawNodes(preview);
                this.drawNodeMergePreview = null;
                this.markDrawNodeSegmentManual(
                  corridor,
                  preview ? corridor.points.indexOf(preview.target) : drawNodeCreation.pointIndex,
                );
                this.persistTopology();
                this.renderCorridors();
                this.editorView.refreshAfterCorridorChange();
              }
              return;
            }
            if (this.wasDroppedOnCanvas(event.sourceEvent)) {
              if (startPoints) {
                corridor.points.forEach((point, index) => {
                  point.setData(startPoints[index].getX(), startPoints[index].getY());
                });
                this.renderCorridors();
              }
              this.deleteCorridor(corridor);
            } else {
              if (startPoints) {
                corridor.points.slice(1, -1).forEach((point, index) => {
                  if (
                    corridor.pathNodeIds[index] === null &&
                    !Vec2D.equal(point, startPoints[index + 1])
                  ) {
                    this.snapDrawNodeToRaster(corridor, index + 1);
                    this.markDrawNodeSegmentManual(corridor, index + 1);
                  }
                });
              }
              this.persistTopology();
              this.editorView.refreshAfterCorridorChange();
            }
          }),
      );
  }

  private warnAboutFilteredCorridorTrains(corridor: Corridor) {
    if (
      this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable() &&
      corridor.sections.some((section) => !this.editorView.filterTrainrunsection(section))
    ) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.filtered-corridor-warning:Editing this corridor can also change the display of filtered trains.`,
      );
    }
  }

  private renderDrawNodes() {
    if (this.editorView.areDrawNodesHidden()) {
      this.selectedDrawNodeKeys.clear();
      this.selectedDrawNodeKey = null;
    }
    const drawNodes: DrawNode[] = [...this.corridors.values()]
      .flatMap((corridor) =>
        corridor.points.slice(1, -1).flatMap((position, index) => {
          if (
            corridor.pathNodeIds[index] !== null ||
            (this.sectionDrawNodeDrag?.origin && this.sectionDrawNodeDrag.preview === position)
          ) {
            return [];
          }
          const key = `${corridor.key}:${index + 1}`;
          const layout = this.drawNodeLayouts.get(key);
          return [
            {
              key,
              corridorKey: corridor.key,
              index: index + 1,
              position,
              width: layout?.width ?? DRAW_NODE_MIN_SIZE,
              height: layout?.height ?? DRAW_NODE_MIN_SIZE,
            },
          ];
        }),
      )
      .filter(
        (drawNode) =>
          !this.editorView.areDrawNodesHidden() &&
          (this.drawNodeDragStartPosition !== null ||
            this.editorView.doCullCheckPositionsInViewport([
              new Vec2D(
                drawNode.position.getX() - drawNode.width / 2,
                drawNode.position.getY() - drawNode.height / 2,
              ),
              new Vec2D(
                drawNode.position.getX() + drawNode.width / 2,
                drawNode.position.getY() + drawNode.height / 2,
              ),
            ])),
      );

    if (
      this.hoveredDrawNodeKey &&
      !drawNodes.some((drawNode) => drawNode.key === this.hoveredDrawNodeKey)
    ) {
      this.setDrawNodeHover(null);
    }

    const drawNodeGroup = this.drawNodeGroup ?? this.interactionGroup;
    const join = drawNodeGroup
      .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .data(drawNodes, (drawNode) => drawNode.key);
    join.exit().remove();
    const enter = join.enter().append("g").attr("class", "corridor-drawnode");
    enter.append("rect").attr("class", "corridor-drawnode-area");
    const merged = enter.merge(join);
    merged.attr("data-drawnode-key", (drawNode) => drawNode.key);
    merged
      .attr("role", this.active ? "button" : null)
      .attr(
        "tabindex",
        this.active && this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
          ? 0
          : null,
      );
    merged.classed("individual-editor", !this.active);
    merged.classed(
      "preview",
      (drawNode) =>
        (!this.sectionDrawNodeDrag?.origin &&
          drawNode.position === this.sectionDrawNodeDrag?.preview) ||
        drawNode.position === this.activeDrawNodeCreation?.position,
    );
    merged.attr(
      "transform",
      (drawNode) => `translate(${drawNode.position.getX()},${drawNode.position.getY()})`,
    );
    merged.classed(
      "selected",
      (drawNode) =>
        (this.active && drawNode.corridorKey === this.selectedCorridorKey) ||
        this.selectedDrawNodeKeys.has(drawNode.key),
    );
    merged.classed(
      "corridor-selected",
      (drawNode) => this.active && drawNode.corridorKey === this.selectedCorridorKey,
    );
    merged.classed("multi-selected", (drawNode) => this.selectedDrawNodeKeys.has(drawNode.key));
    merged.classed("point-selected", (drawNode) => drawNode.key === this.selectedDrawNodeKey);
    merged.classed("hover", (drawNode) => drawNode.key === this.hoveredDrawNodeKey);
    merged.classed("moving", (drawNode) => drawNode.key === this.activeDrawNodeDragKey);
    merged.classed("corridor-drawnode-dimmed", (drawNode) => {
      if (!this.draggedDrawNodeSegment) return false;
      const corridor = this.corridors.get(drawNode.corridorKey);
      return (
        !corridor ||
        this.drawNodeSegment(corridor, drawNode.index)?.key !== this.draggedDrawNodeSegment.key
      );
    });
    merged.classed("dragging", (drawNode) => {
      const endpoint = this.activeEndpointDrag?.undocked && this.activeEndpointDrag.endpoint;
      return (
        !!endpoint &&
        drawNode.corridorKey === endpoint.corridorKey &&
        drawNode.index > endpoint.sourcePointIndex &&
        drawNode.index < endpoint.targetPointIndex
      );
    });
    const drawNodeDrag = d3
      .drag<SVGGElement, DrawNode, {x: number; y: number}>()
      .filter((event: MouseEvent, drawNode) => {
        if (
          event.button ||
          !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
        ) {
          return false;
        }
        if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
          return this.selectedDrawNodeKeys.has(drawNode.key);
        }
        return true;
      })
      .container(() => this.interactionGroup.node())
      .subject((_, drawNode) => ({
        x: drawNode.position.getX(),
        y: drawNode.position.getY(),
      }));
    merged
      .select<SVGRectElement>("rect.corridor-drawnode-area")
      .attr("x", (drawNode) => -drawNode.width / 2)
      .attr("y", (drawNode) => -drawNode.height / 2)
      .attr("width", (drawNode) => drawNode.width)
      .attr("height", (drawNode) => drawNode.height)
      .attr("rx", NODE_ROUND_EDGE_SIZE)
      .attr("fill", "var(--COLOR_DRAWNODE, #d3e1ec)")
      .attr("fill-opacity", 1)
      .attr("stroke", this.active ? "var(--COLOR_DRAWNODE_OUTLINE, #829ba9)" : "none")
      .attr("stroke-width", this.active ? 1 : null)
      .attr("stroke-opacity", this.active ? 0.7 : null);
    const pinGroups = this.drawNodePinGroup
      ? this.drawNodePinGroup
          .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode-pins")
          .data(drawNodes, (drawNode) => drawNode.key)
          .join("g")
          .attr("class", "corridor-drawnode-pins")
          .attr("data-drawnode-key", (drawNode) => drawNode.key)
          .attr(
            "transform",
            (drawNode) => `translate(${drawNode.position.getX()},${drawNode.position.getY()})`,
          )
          .classed("hover", (drawNode) => drawNode.key === this.hoveredDrawNodeKey)
          .classed("moving", (drawNode) => drawNode.key === this.activeDrawNodeDragKey)
          .classed("point-selected", (drawNode) => drawNode.key === this.selectedDrawNodeKey)
          .classed("multi-selected", (drawNode) => this.selectedDrawNodeKeys.has(drawNode.key))
      : merged;
    pinGroups.each((drawNode, index, groups) => {
      const corridor = this.corridors.get(drawNode.corridorKey);
      const edgeKey = corridor && this.drawNodeSegment(corridor, drawNode.index)?.key;
      const sections =
        corridor && this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
          ? corridor.sections.filter(
              (section) =>
                this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) ===
                  edgeKey &&
                this.sectionUsesDrawNode(drawNode.position, section.getId()) &&
                this.editorView.filterTrainrunsection(section),
            )
          : [];
      const pinData: DrawNodePin[] = sections.flatMap((section) => {
        const position = this.getDrawNodePinPosition(corridor, drawNode.index, section);
        return position ? [{section, position}] : [];
      });
      const pins = d3
        .select(groups[index])
        .selectAll<SVGCircleElement, DrawNodePin>("circle.corridor-drawnode-section-pin")
        .data(pinData, (pin) => pin.section.getId());
      pins.exit().remove();
      const enterPins = pins
        .enter()
        .append("circle")
        .attr("class", `corridor-drawnode-section-pin ${StaticDomTags.REMOVE_ON_EXPORT}`)
        .attr("r", DEFAULT_PIN_RADIUS);
      enterPins.append("title");
      enterPins
        .merge(pins)
        .attr("data-section-id", (pin) => pin.section.getId())
        .attr("cx", (pin) => pin.position.getX() - drawNode.position.getX())
        .attr("cy", (pin) => pin.position.getY() - drawNode.position.getY())
        .attr("fill", "white")
        .attr("stroke", (pin) =>
          pin.section.getTrainrun().selected() || pin.section.selected()
            ? "var(--COLOR_Edit)"
            : `var(--${StaticDomTags.PREFIX_COLOR_VARIABLE}_${pin.section.getTrainrun().getCategoryColorRef()}, #555)`,
        )
        .on("mouseenter", function () {
          d3.select(this).attr("r", PIN_RADIUS_HOVER);
        })
        .on("mouseleave", function () {
          d3.select(this).attr("r", DEFAULT_PIN_RADIUS);
        })
        .on("click", (event: MouseEvent) => event.stopPropagation())
        .call(
          d3
            .drag<SVGCircleElement, DrawNodePin>()
            .container(() => this.interactionGroup.node())
            .clickDistance(4)
            .filter(
              (event: MouseEvent) =>
                !event.button &&
                this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable(),
            )
            .on("start", (event, pin) => {
              event.sourceEvent.stopPropagation();
              this.beginSectionDrawNodeDrag(
                pin.section,
                new Vec2D(event.x, event.y),
                drawNode.position,
                this.getDragScreenPosition(new Vec2D(event.x, event.y)),
              );
            })
            .on("drag", (event) => {
              const position = new Vec2D(event.x, event.y);
              this.updateSectionDrawNodeDrag(position, this.getDragScreenPosition(position));
            })
            .on("end", (event) => {
              const position = new Vec2D(event.x, event.y);
              this.endSectionDrawNodeDrag(position, this.getDragScreenPosition(position));
            }),
        );
    });
    const isSameDrawNode = (target: EventTarget | null, drawNode: DrawNode): boolean =>
      target instanceof Element &&
      target.closest("[data-drawnode-key]")?.getAttribute("data-drawnode-key") === drawNode.key;
    const selectDrawNode = (drawNode: DrawNode) => {
      if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
        if (this.selectedDrawNodeKeys.has(drawNode.key)) {
          this.selectedDrawNodeKeys.delete(drawNode.key);
        } else {
          this.selectedDrawNodeKeys.add(drawNode.key);
        }
        this.renderDrawNodes();
      } else if (this.active) {
        this.selectedCorridorKey = drawNode.corridorKey;
        this.selectedDrawNodeKey = drawNode.key;
        this.renderCorridors();
      }
    };
    pinGroups
      .on("mouseenter", (_, drawNode) => this.setDrawNodeHover(drawNode))
      .on("mouseleave", (event: MouseEvent, drawNode) => {
        if (
          !isSameDrawNode(event.relatedTarget, drawNode) &&
          this.hoveredDrawNodeKey === drawNode.key
        ) {
          this.setDrawNodeHover(null);
        }
      });
    merged
      .on("mouseenter", (_, drawNode) => {
        this.setDrawNodeHover(drawNode);
        const corridor = this.corridors.get(drawNode.corridorKey);
        if (corridor) {
          const previous = this.findPreviousNodePointIndex(corridor, drawNode.index - 1);
          const next = this.findNextNodePointIndex(corridor, drawNode.index + 1);
          const source = this.getNodeIdAtPathIndex(corridor, previous);
          const target = this.getNodeIdAtPathIndex(corridor, next);
          if (source !== null && target !== null) {
            this.setHoveredTrackSegment(this.corridorKey(source, target));
          }
        }
      })
      .on("mouseleave", (event: MouseEvent, drawNode) => {
        this.scheduleTrackControlHide();
        if (
          !isSameDrawNode(event.relatedTarget, drawNode) &&
          this.hoveredDrawNodeKey === drawNode.key
        ) {
          this.setDrawNodeHover(null);
        }
      })
      .on("click", (event: MouseEvent, drawNode) => {
        event.stopPropagation();
        selectDrawNode(drawNode);
      })
      .on("focus", (_, drawNode) => this.setDrawNodeHover(drawNode))
      .on("blur", (event: FocusEvent, drawNode) => {
        if (!isSameDrawNode(event.relatedTarget, drawNode)) this.setDrawNodeHover(null);
      })
      .on("keydown", (event: KeyboardEvent, drawNode) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          selectDrawNode(drawNode);
        } else if (
          this.active &&
          this.editorView.editorMode === EditorMode.CorridorEditing &&
          this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
        ) {
          const nudge = DRAW_NODE_NUDGES.find(
            (item) => `Arrow${item.key[0].toUpperCase()}${item.key.slice(1)}` === event.key,
          );
          if (!nudge) return;
          event.preventDefault();
          event.stopPropagation();
          this.moveDrawNodeByOffset(drawNode, nudge.offset, nudge.key);
        }
      })
      .call(
        drawNodeDrag
          .on("start", (event, drawNode) => {
            event.sourceEvent.stopPropagation();
            D3Utils.enableFastRenderingUpdate();
            this.editorView.setDragGridVisible(true);
            this.activeDrawNodeDragKey = drawNode.key;
            pinGroups.classed("moving", (item) => item.key === drawNode.key);
            this.updateDrawNodeControlLabels();
            if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
              this.multiDrawNodeDragPosition = new Vec2D(event.x, event.y);
              this.startNodeDrag();
              this.editorView.pauseUndoRecording();
              return;
            }
            this.drawNodeDragStartPosition = drawNode.position.copy();
            this.drawNodeDragStartManualEdges = new Set(this.manualCorridorEdges);
            this.drawNodeDragSnapped = false;
            this.drawNodeMergeAnchor = null;
            this.setHoveredTrackSegment(null);
            this.trackControlGroup
              ?.selectAll("g.corridor-track-control")
              .classed("drag-suppressed", true);
            const corridor = this.corridors.get(drawNode.corridorKey);
            if (corridor) this.setDraggedDrawNodeSegment(corridor, drawNode.index);
            this.drawNodeDragStartPoints =
              corridor && this.selectedCorridorKey === corridor.key
                ? corridor.points.map((point) => point.copy())
                : null;
          })
          .on("drag", (event, drawNode) => {
            this.editorView.enableElementDragging();
            try {
              if (this.multiDrawNodeDragPosition) {
                const position = new Vec2D(event.x, event.y);
                const delta = Vec2D.sub(position, this.multiDrawNodeDragPosition);
                this.multiDrawNodeDragPosition = position;
                this.editorView.moveSelectedNodes(delta.getX(), delta.getY(), 1, false, true);
                this.editorView.moveSelectedNotes(delta.getX(), delta.getY(), 1, true);
                this.updateMovedNodes(delta);
                const start = this.selectedDrawNodeStartPositions.get(drawNode.key);
                const current = start
                  ? Vec2D.add(start, this.selectedDrawNodeDragOffset)
                  : Vec2D.add(drawNode.position, delta);
                const snapped = this.getRasterAlignedDrawNodePosition(current);
                this.editorView.showDragSnapOutline(
                  snapped.getX() - drawNode.width / 2,
                  snapped.getY() - drawNode.height / 2,
                  drawNode.width,
                  drawNode.height,
                );
                return;
              }
              const corridor = this.corridors.get(drawNode.corridorKey);
              this.restoreDrawNodeMergePreview();
              const point = drawNode.position;
              const pointIndex = corridor?.points.indexOf(point) ?? -1;
              if (corridor && pointIndex > 0) {
                if (this.drawNodeDragStartPoints) {
                  this.moveDrawNode(
                    corridor,
                    pointIndex,
                    this.drawNodeDragStartPoints,
                    new Vec2D(event.x, event.y),
                  );
                } else {
                  point.setData(event.x, event.y);
                }
                this.keepDrawNodeMergeAnchor(corridor);
                this.markDrawNodeSegmentManual(corridor, pointIndex);
                this.renderCorridors();
                this.previewDrawNodeMerge(corridor, pointIndex);
                if (this.drawNodeMergePreview && !this.drawNodeMergeAnchor) {
                  const target = this.drawNodeMergePreview.target;
                  this.drawNodeMergeAnchor = {corridor, target, position: target.copy()};
                }
                if (
                  !this.drawNodeMergePreview &&
                  !this.findNodeContainingPosition(new Vec2D(event.x, event.y))
                ) {
                  this.snapDrawNodePreview(
                    corridor,
                    point,
                    new Vec2D(event.x, event.y),
                    (position) => {
                      if (this.drawNodeDragStartPoints) {
                        this.moveDrawNode(
                          corridor,
                          pointIndex,
                          this.drawNodeDragStartPoints,
                          position,
                        );
                      } else {
                        point.setData(position.getX(), position.getY());
                      }
                      this.keepDrawNodeMergeAnchor(corridor);
                    },
                    () => this.renderCorridors(),
                  );
                  const snapped = point.copy();
                  const layout = this.drawNodeLayouts.get(`${corridor.key}:${pointIndex}`);
                  const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
                  const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
                  this.editorView.showDragSnapOutline(
                    snapped.getX() - width / 2,
                    snapped.getY() - height / 2,
                    width,
                    height,
                  );
                  if (this.drawNodeDragStartPoints) {
                    this.moveDrawNode(
                      corridor,
                      pointIndex,
                      this.drawNodeDragStartPoints,
                      new Vec2D(event.x, event.y),
                    );
                  } else {
                    point.setData(event.x, event.y);
                  }
                  this.keepDrawNodeMergeAnchor(corridor);
                  this.renderCorridors();
                  this.drawNodeDragSnapped = true;
                } else {
                  this.drawNodeDragSnapped = false;
                  if (this.drawNodeMergePreview) {
                    this.renderDrawNodeMergePreview(this.drawNodeMergePreview);
                  } else {
                    this.editorView.hideDragSnapOutline();
                  }
                }
              }
            } finally {
              this.editorView.disableElementDragging();
            }
          })
          .on("end", (event, drawNode) => {
            D3Utils.disableFastRenderingUpdate();
            this.editorView.setDragGridVisible(false);
            this.activeDrawNodeDragKey = null;
            pinGroups.classed("moving", false);
            if (this.multiDrawNodeDragPosition) {
              let delta = Vec2D.sub(new Vec2D(event.x, event.y), this.multiDrawNodeDragPosition);
              const start = this.selectedDrawNodeStartPositions.get(drawNode.key);
              if (start && this.hasMovedSelectedDrawNodes(delta)) {
                const current = Vec2D.add(start, this.selectedDrawNodeDragOffset);
                const position = Vec2D.add(current, delta);
                delta = Vec2D.add(
                  delta,
                  Vec2D.sub(this.getRasterAlignedDrawNodePosition(position), position),
                );
              }
              this.multiDrawNodeDragPosition = null;
              this.editorView.moveSelectedNodes(delta.getX(), delta.getY(), 1, true, true);
              this.editorView.moveSelectedNotes(delta.getX(), delta.getY(), 1, true);
              this.updateMovedNodes(delta);
              this.editorView.startUndoRecording();
              this.endNodeDrag();
              return;
            }
            const corridor = this.corridors.get(drawNode.corridorKey);
            const startPosition = this.drawNodeDragStartPosition;
            const startPoints = this.drawNodeDragStartPoints;
            const startManualEdges = this.drawNodeDragStartManualEdges;
            let snapped = this.drawNodeDragSnapped;
            this.drawNodeDragSnapped = false;
            this.drawNodeDragStartPosition = null;
            this.drawNodeDragStartPoints = null;
            this.drawNodeDragStartManualEdges = null;
            this.draggedDrawNodeSegment = null;
            this.trackControlGroup
              ?.selectAll("g.corridor-track-control")
              .classed("drag-suppressed", false);
            if (corridor && this.findNodeContainingPosition(new Vec2D(event.x, event.y))) {
              this.restoreDrawNodeMergePreview();
              this.drawNodeMergeAnchor = null;
              if (startPoints) {
                corridor.points.forEach((point, index) =>
                  point.setData(startPoints[index].getX(), startPoints[index].getY()),
                );
              } else if (startPosition) {
                drawNode.position.setData(startPosition.getX(), startPosition.getY());
              }
              if (startManualEdges) this.manualCorridorEdges = startManualEdges;
              this.renderCorridors();
              this.deleteDrawNode(drawNode.key);
              return;
            }
            if (corridor && (snapped || this.drawNodeMergePreview)) {
              const pointIndex = corridor.points.indexOf(drawNode.position);
              if (pointIndex > 0) {
                const position = new Vec2D(event.x, event.y);
                if (startPoints) this.moveDrawNode(corridor, pointIndex, startPoints, position);
                else drawNode.position.setData(position.getX(), position.getY());
                this.keepDrawNodeMergeAnchor(corridor);
                this.renderCorridors();
                this.previewDrawNodeMerge(corridor, pointIndex);
                snapped = true;
              }
            }
            if (this.drawNodeMergePreview?.corridor === corridor) {
              const preview = this.drawNodeMergePreview;
              const target = preview.target;
              this.mergeDrawNodes(preview);
              this.drawNodeMergePreview = null;
              this.drawNodeMergeAnchor = null;
              this.markDrawNodeSegmentManual(corridor, corridor.points.indexOf(target));
              this.selectedDrawNodeKey = null;
              this.hoveredDrawNodeKey = null;
              this.persistTopology();
              this.renderCorridors();
              this.editorView.refreshAfterCorridorChange();
              return;
            }
            const pointIndex = corridor?.points.indexOf(drawNode.position) ?? -1;
            if (corridor && snapped && pointIndex > 0) {
              const position = new Vec2D(event.x, event.y);
              const setPosition = (next: Vec2D) => {
                if (startPoints) this.moveDrawNode(corridor, pointIndex, startPoints, next);
                else drawNode.position.setData(next.getX(), next.getY());
                this.keepDrawNodeMergeAnchor(corridor);
              };
              setPosition(position);
              this.renderCorridors();
              this.snapDrawNodePreview(corridor, drawNode.position, position, setPosition, () =>
                this.renderCorridors(),
              );
            }
            if (
              corridor &&
              startPosition &&
              pointIndex > 0 &&
              !Vec2D.equal(corridor.points[pointIndex], startPosition)
            ) {
              if (!snapped) this.snapDrawNodeToRaster(corridor, pointIndex);
              if (startPoints) {
                this.moveDrawNode(
                  corridor,
                  pointIndex,
                  startPoints,
                  corridor.points[pointIndex].copy(),
                );
                this.keepDrawNodeMergeAnchor(corridor);
              }
              this.renderCorridors();
            }
            this.drawNodeMergeAnchor = null;
            this.persistTopology();
            this.editorView.refreshAfterCorridorChange();
          }),
      );
    const controls = pinGroups
      .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode-controls")
      .data((drawNode) =>
        this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable() ? [drawNode] : [],
      )
      .join((enterControls) => {
        const group = enterControls
          .append("g")
          .attr("class", `corridor-drawnode-controls ${StaticDomTags.REMOVE_ON_EXPORT}`);
        const move = group.append("g").attr("class", "corridor-drawnode-move");
        move.append("rect").attr("width", 28).attr("height", 28);
        move
          .append("path")
          .attr("d", StaticDomTags.NODE_MOVE_ICON_PATH)
          .attr("transform", "translate(3,3)");
        move.append("title");
        const edit = group
          .append("g")
          .attr("class", "corridor-drawnode-convert")
          .attr("role", "button")
          .attr("tabindex", 0);
        edit.append("rect").attr("width", 28).attr("height", 28);
        edit
          .append("path")
          .attr("d", "M3 3h18v18H3zM5 5v14h14V5zM11 7h2v4h4v2h-4v4h-2v-4H7v-2h4z")
          .attr("fill-rule", "evenodd")
          .attr("transform", "translate(2,2)");
        edit.append("title");
        edit
          .append("text")
          .attr("class", "corridor-drawnode-convert-label")
          .attr("x", 27)
          .attr("y", 14)
          .attr("dominant-baseline", "central")
          .attr("aria-hidden", "true");
        return group;
      });
    controls
      .select<SVGGElement>("g.corridor-drawnode-move")
      .attr(
        "transform",
        (drawNode) => `translate(${-drawNode.width / 2 - 28},${drawNode.height / 2 - 18})`,
      )
      .call(drawNodeDrag);
    controls
      .select<SVGGElement>("g.corridor-drawnode-convert")
      .attr(
        "transform",
        (drawNode) => `translate(${drawNode.width / 2},${drawNode.height / 2 - 18})`,
      )
      .on("mousedown", (event: MouseEvent) => event.stopPropagation())
      .on("click", (event: MouseEvent, drawNode) => {
        event.stopPropagation();
        if (this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
          this.convertDrawNodeToNode(drawNode.key);
        }
      })
      .on("keydown", (event: KeyboardEvent, drawNode) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          if (this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
            this.convertDrawNodeToNode(drawNode.key);
          }
        }
      });
    pinGroups
      .selectAll<SVGGElement, DrawNode>("g.corridor-drawnode-nudge-controls")
      .data((drawNode) =>
        this.active &&
        drawNode.key === this.selectedDrawNodeKey &&
        this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
          ? [drawNode]
          : [],
      )
      .join("g")
      .attr("class", `corridor-drawnode-nudge-controls ${StaticDomTags.REMOVE_ON_EXPORT}`)
      .attr("transform", (drawNode) => `translate(-64,${drawNode.height / 2 + 16})`)
      .each((drawNode, index, groups) => {
        d3.select(groups[index])
          .selectAll<SVGGElement, DrawNodeNudge>("g.corridor-drawnode-nudge")
          .data(DRAW_NODE_NUDGES, (nudge) => nudge.key)
          .join((enterNudge) => {
            const button = enterNudge
              .append("g")
              .attr("class", "corridor-drawnode-nudge")
              .attr("role", "button")
              .attr("tabindex", 0);
            button.append("rect").attr("width", 32).attr("height", 32).attr("rx", 4);
            button
              .append("text")
              .attr("x", 16)
              .attr("y", 16)
              .attr("text-anchor", "middle")
              .attr("dominant-baseline", "central");
            return button;
          })
          .attr("transform", (_, nudgeIndex) => `translate(${nudgeIndex * 32},0)`)
          .attr("aria-label", (nudge) => this.drawNodeNudgeLabel(nudge.key))
          .on("mousedown", (event: MouseEvent) => event.stopPropagation())
          .on("click", (event: MouseEvent, nudge) => {
            event.stopPropagation();
            this.moveDrawNodeByOffset(drawNode, nudge.offset, nudge.key);
          })
          .on("keydown", (event: KeyboardEvent, nudge) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.stopPropagation();
              this.moveDrawNodeByOffset(drawNode, nudge.offset, nudge.key);
            }
          })
          .select("text")
          .text((nudge) => nudge.symbol);
      });
    pinGroups
      .selectAll<SVGTextElement, DrawNode>("text.corridor-drawnode-filter-warning")
      .data((drawNode) =>
        this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable() ? [drawNode] : [],
      )
      .join((enterWarning) => {
        const warning = enterWarning.append("text");
        warning.append("tspan").attr("class", "corridor-drawnode-filter-heading").attr("x", 0);
        warning
          .append("tspan")
          .attr("class", "corridor-drawnode-filter-detail")
          .attr("x", 0)
          .attr("dy", 14);
        return warning;
      })
      .attr("class", `corridor-drawnode-filter-warning ${StaticDomTags.REMOVE_ON_EXPORT}`)
      .attr("x", 0)
      .attr("y", (drawNode) => -drawNode.height / 2 - 25)
      .attr("text-anchor", "middle")
      .attr("aria-hidden", "true");
    pinGroups
      .selectAll<SVGRectElement, DrawNode>("rect.corridor-drawnode-hover-outline")
      .data((drawNode) => [drawNode])
      .join("rect")
      .attr("class", `corridor-drawnode-hover-outline ${StaticDomTags.REMOVE_ON_EXPORT}`)
      .attr("x", (drawNode) => -drawNode.width / 2)
      .attr("y", (drawNode) => -drawNode.height / 2)
      .attr("width", (drawNode) => drawNode.width)
      .attr("height", (drawNode) => drawNode.height)
      .attr("rx", NODE_ROUND_EDGE_SIZE)
      .raise();
    this.updateDrawNodeControlLabels();
    this.enablePointerEvents();
  }

  private getDrawNodePinPosition(
    corridor: Corridor,
    pointIndex: number,
    section: TrainrunSection,
  ): Vec2D | null {
    const waypointIndex = this.sectionPointIndices(corridor, section).indexOf(pointIndex) - 1;
    const transition = this.trainrunDisplayPaths
      .get(section.getId())
      ?.find((path) => path.key === `transition-${waypointIndex}`);
    if (!transition || waypointIndex < 0 || transition.points.length === 0) {
      return null;
    }
    const lengths = transition.points
      .slice(1)
      .map((point, index) =>
        Math.hypot(
          point.getX() - transition.points[index].getX(),
          point.getY() - transition.points[index].getY(),
        ),
      );
    let remaining = lengths.reduce((sum, length) => sum + length, 0) / 2;
    for (let index = 0; index < lengths.length; index++) {
      if (remaining <= lengths[index] && lengths[index] > 0) {
        const from = transition.points[index];
        const to = transition.points[index + 1];
        const ratio = remaining / lengths[index];
        return new Vec2D(
          from.getX() + (to.getX() - from.getX()) * ratio,
          from.getY() + (to.getY() - from.getY()) * ratio,
        );
      }
      remaining -= lengths[index];
    }
    return transition.points[0].copy();
  }

  private previewDrawNodeMerge(corridor: Corridor, sourceIndex: number): void {
    this.drawNodeMergePreview = null;
    const source = corridor.points[sourceIndex];
    const edgeKey = this.drawNodeSegment(corridor, sourceIndex)?.key;
    const sourceLayout = this.drawNodeLayouts.get(`${corridor.key}:${sourceIndex}`);
    const sourceWidth = sourceLayout?.width ?? DRAW_NODE_MIN_SIZE;
    const sourceHeight = sourceLayout?.height ?? DRAW_NODE_MIN_SIZE;
    // Off-grid (alignment-snapped) positions must not inflate the occupied cells.
    const cells = (position: Vec2D, width: number, height: number) => {
      const left = Math.round((position.getX() - width / 2) / RASTERING_BASIC_GRID_SIZE);
      const top = Math.round((position.getY() - height / 2) / RASTERING_BASIC_GRID_SIZE);
      return {
        left,
        right: left + Math.max(1, Math.round(width / RASTERING_BASIC_GRID_SIZE)) - 1,
        top,
        bottom: top + Math.max(1, Math.round(height / RASTERING_BASIC_GRID_SIZE)) - 1,
      };
    };
    const sourceCells = cells(source, sourceWidth, sourceHeight);
    let target: Vec2D | undefined;
    let closestGap = Infinity;
    let closestCenter = Infinity;
    corridor.points.slice(1, -1).forEach((candidate, index) => {
      const targetIndex = index + 1;
      if (
        candidate === source ||
        corridor.pathNodeIds[index] !== null ||
        this.drawNodeSegment(corridor, targetIndex)?.key !== edgeKey ||
        !this.canMergeDrawNodes(corridor, source, candidate)
      ) {
        return;
      }
      const layout = this.drawNodeLayouts.get(`${corridor.key}:${targetIndex}`);
      const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
      const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
      const targetCells = cells(candidate, width, height);
      const cellGapX = Math.max(
        0,
        targetCells.left - sourceCells.right,
        sourceCells.left - targetCells.right,
      );
      const cellGapY = Math.max(
        0,
        targetCells.top - sourceCells.bottom,
        sourceCells.top - targetCells.bottom,
      );
      if (!((cellGapX <= 1 && cellGapY === 0) || (cellGapY <= 1 && cellGapX === 0))) {
        return;
      }
      const gapX = Math.abs(source.getX() - candidate.getX()) - (sourceWidth + width) / 2;
      const gapY = Math.abs(source.getY() - candidate.getY()) - (sourceHeight + height) / 2;
      const gap = Math.max(0, gapX, gapY);
      const center = Math.hypot(source.getX() - candidate.getX(), source.getY() - candidate.getY());
      if (gap < closestGap || (gap === closestGap && center < closestCenter)) {
        target = candidate;
        closestGap = gap;
        closestCenter = center;
      }
    });
    if (!target) {
      return;
    }
    this.drawNodeMergePreview = {corridor, source, target};
  }

  private canMergeDrawNodes(corridor: Corridor, source: Vec2D, target: Vec2D): boolean {
    const edgeKey = this.drawNodeSegment(corridor, corridor.points.indexOf(source))?.key;
    const paths = corridor.visualPaths?.get(edgeKey);
    const sourceId = this.drawNodeMembership.get(source)?.id;
    const targetId = this.drawNodeMembership.get(target)?.id;
    if (!paths || sourceId === undefined || targetId === undefined) return true;
    return [paths.visualPath, ...paths.visualTrainrunSectionPaths].every(
      (path) =>
        !path || !(path.drawNodeIds.includes(sourceId) && path.drawNodeIds.includes(targetId)),
    );
  }

  private mergeDrawNodes({corridor, source, target}: DrawNodeMergePreview): void {
    const sourceIndex = corridor.points.indexOf(source);
    const edgeKey = this.drawNodeSegment(corridor, sourceIndex)?.key;
    if (corridor.visualPaths?.has(edgeKey)) {
      this.ensureDrawNodeId(corridor, source);
      this.ensureDrawNodeId(corridor, target);
    }
    const sourceMembership = this.getDrawNodeMembership(source);
    const targetMembership = this.getDrawNodeMembership(target);
    if (!this.canMergeDrawNodes(corridor, source, target)) {
      throw new Error("Cannot merge DrawNodes visited by the same visual path");
    }
    const paths = corridor.visualPaths?.get(edgeKey);
    if (paths && sourceMembership.id !== undefined && targetMembership.id !== undefined) {
      const replace = (ids: string[]) =>
        ids.map((id) => (id === sourceMembership.id ? targetMembership.id : id));
      paths.visualPath = paths.visualPath && {drawNodeIds: replace(paths.visualPath.drawNodeIds)};
      paths.visualTrainrunSectionPaths = paths.visualTrainrunSectionPaths.map((path) => ({
        ...path,
        drawNodeIds: replace(path.drawNodeIds),
      }));
    }
    const edgeIds = corridor.sections
      .filter(
        (section) =>
          this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === edgeKey,
      )
      .map((section) => section.getId());
    this.drawNodeMembership.set(target, {
      ...targetMembership,
      keepWhenUnused: sourceMembership.keepWhenUnused || targetMembership.keepWhenUnused,
      shared: sourceMembership.shared !== false || targetMembership.shared !== false,
      retainWhenEmpty:
        (sourceMembership.retainWhenEmpty ?? sourceMembership.shared !== false) ||
        (targetMembership.retainWhenEmpty ?? targetMembership.shared !== false),
      trainrunSectionIds: [
        ...new Set([
          ...(targetMembership.trainrunSectionIds ?? edgeIds),
          ...(sourceMembership.trainrunSectionIds ?? edgeIds),
        ]),
      ],
    });
    corridor.points.splice(sourceIndex, 1);
    corridor.pathNodeIds.splice(sourceIndex - 1, 1);
  }

  private renderDrawNodeMergePreview(preview: DrawNodeMergePreview): void {
    const {corridor, source, target} = preview;
    const bounds = [source, target].map((point) => {
      const layout = this.drawNodeLayouts.get(`${corridor.key}:${corridor.points.indexOf(point)}`);
      const width = layout?.width ?? DRAW_NODE_MIN_SIZE;
      const height = layout?.height ?? DRAW_NODE_MIN_SIZE;
      return {
        left: point.getX() - width / 2,
        top: point.getY() - height / 2,
        right: point.getX() + width / 2,
        bottom: point.getY() + height / 2,
      };
    });
    const left = Math.min(...bounds.map((bound) => bound.left));
    const top = Math.min(...bounds.map((bound) => bound.top));
    const right = Math.max(...bounds.map((bound) => bound.right));
    const bottom = Math.max(...bounds.map((bound) => bound.bottom));
    this.editorView.showDragSnapOutline(left, top, right - left, bottom - top);
  }

  private restoreDrawNodeMergePreview(): void {
    this.drawNodeMergePreview = null;
  }

  private keepDrawNodeMergeAnchor(corridor: Corridor): void {
    const anchor = this.drawNodeMergeAnchor;
    if (anchor?.corridor === corridor) {
      anchor.target.setData(anchor.position.getX(), anchor.position.getY());
    }
  }

  private drawNodeSegment(corridor: Corridor, pointIndex: number) {
    const previous = this.findPreviousNodePointIndex(corridor, pointIndex - 1);
    const next = this.findNextNodePointIndex(corridor, pointIndex + 1);
    const source = this.getNodeIdAtPathIndex(corridor, previous);
    const target = this.getNodeIdAtPathIndex(corridor, next);
    return source === null || target === null
      ? null
      : {
          corridorKey: corridor.key,
          key: this.corridorKey(source, target),
          nodeIds: [source, target],
        };
  }

  private setDraggedDrawNodeSegment(corridor: Corridor, pointIndex: number) {
    this.draggedDrawNodeSegment = this.drawNodeSegment(corridor, pointIndex);
  }

  private snapDrawNodeToRaster(corridor: Corridor, pointIndex: number) {
    const point = corridor.points[pointIndex];
    const aligned = this.getRasterAlignedDrawNodePosition(point);
    point.setData(aligned.getX(), aligned.getY());
  }

  private getRasterAlignedDrawNodePosition(point: Vec2D): Vec2D {
    const halfSize = DRAW_NODE_MIN_SIZE / 2;
    const aligned = NodeService.alginNodeToRaster(
      new Vec2D(point.getX() - halfSize, point.getY() - halfSize),
    );
    return new Vec2D(aligned.getX() + halfSize, aligned.getY() + halfSize);
  }

  private renderEndpoints(corridors: Corridor[]) {
    const endpoints = corridors
      .filter((corridor) => corridor.key === this.selectedCorridorKey)
      .flatMap((corridor) => {
        const endpoints: CorridorEndpoint[] = [];
        let sourcePointIndex = 0;
        while (sourcePointIndex < corridor.points.length - 1) {
          const targetPointIndex = this.findNextNodePointIndex(corridor, sourcePointIndex + 1);
          const sourceNodeId = this.getNodeIdAtPathIndex(corridor, sourcePointIndex);
          const targetNodeId = this.getNodeIdAtPathIndex(corridor, targetPointIndex);
          if (sourceNodeId !== null && targetNodeId !== null && sourceNodeId !== targetNodeId) {
            for (const side of ["source", "target"] as const) {
              const nodeId = side === "source" ? sourceNodeId : targetNodeId;
              for (const geometry of this.getCorridorEndpointGeometries(
                corridor,
                sourcePointIndex,
                targetPointIndex,
                nodeId,
              )) {
                const key = `${corridor.key}:${sourcePointIndex}:${targetPointIndex}:${side}:${geometry.alignment}`;
                endpoints.push({
                  key,
                  corridorKey: corridor.key,
                  side,
                  nodeId,
                  sourcePointIndex,
                  targetPointIndex,
                  position: geometry.position,
                  width: geometry.width,
                  height: geometry.height,
                });
              }
            }
          }
          sourcePointIndex = targetPointIndex;
        }
        return endpoints;
      })
      .filter(
        (endpoint) =>
          endpoint.key === this.activeEndpointDrag?.endpoint.key ||
          this.editorView.doCullCheckPositionsInViewport([
            new Vec2D(
              endpoint.position.getX() - endpoint.width / 2,
              endpoint.position.getY() - endpoint.height / 2,
            ),
            new Vec2D(
              endpoint.position.getX() + endpoint.width / 2,
              endpoint.position.getY() + endpoint.height / 2,
            ),
          ]),
      );
    this.handleGroup
      .selectAll<SVGRectElement, CorridorEndpoint>("rect.corridor-endpoint-hit-area")
      .data(endpoints, (endpoint) => endpoint.key)
      .join("rect")
      .attr("class", "corridor-endpoint-hit-area")
      .attr(
        "x",
        (endpoint) => endpoint.position.getX() - endpoint.width / 2 - CORRIDOR_PIN_HIT_PADDING,
      )
      .attr(
        "y",
        (endpoint) => endpoint.position.getY() - endpoint.height / 2 - CORRIDOR_PIN_HIT_PADDING,
      )
      .attr("width", (endpoint) => endpoint.width + 2 * CORRIDOR_PIN_HIT_PADDING)
      .attr("height", (endpoint) => endpoint.height + 2 * CORRIDOR_PIN_HIT_PADDING)
      .attr("rx", CORRIDOR_PIN_HIT_RADIUS)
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
          .drag<SVGRectElement, CorridorEndpoint>()
          .container(() => this.handleGroup.node())
          .on("start", (event, endpoint) => {
            event.sourceEvent.stopPropagation();
            const corridor = this.corridors.get(endpoint.corridorKey);
            if (!corridor) {
              return;
            }
            const pointIndex =
              endpoint.side === "source" ? endpoint.sourcePointIndex : endpoint.targetPointIndex;
            this.activeHandleDragStartPosition = corridor.points[pointIndex].copy();
            const fixedIndex =
              endpoint.side === "source" ? endpoint.targetPointIndex : endpoint.sourcePointIndex;
            const fixedNodeId = this.getNodeIdAtPathIndex(corridor, fixedIndex);
            if (fixedNodeId === null) {
              return;
            }
            const fixedPosition = this.getCorridorSegmentAnchorPosition(
              corridor,
              endpoint.sourcePointIndex,
              endpoint.targetPointIndex,
              fixedNodeId,
            );
            this.activeEndpointDrag = {
              endpoint,
              fixedPosition,
              undocked: false,
              moved: false,
            };
            this.startPinPreviewLine();
            d3.selectAll(StaticDomTags.PREVIEW_LINE_DOM_REF).attr("display", "none");
          })
          .on("drag", (event, endpoint) => {
            const activeDrag = this.activeEndpointDrag;
            if (activeDrag?.endpoint.key === endpoint.key) {
              activeDrag.moved = true;
              const node = this.findNodeContainingPosition(new Vec2D(event.x, event.y));
              const undocked = node?.getId() !== endpoint.nodeId;
              if (activeDrag.undocked !== undocked) {
                activeDrag.undocked = undocked;
                d3.selectAll(StaticDomTags.PREVIEW_LINE_DOM_REF).attr(
                  "display",
                  undocked ? null : "none",
                );
                this.renderCorridors();
              }
              if (event.sourceEvent instanceof MouseEvent) {
                D3Utils.updateTrainrunSectionPreviewLine(
                  event.sourceEvent,
                  activeDrag.fixedPosition,
                );
              }
            }
          })
          .on("end", (event, endpoint) => {
            this.stopPinPreviewLine();
            const moved = this.activeEndpointDrag?.moved;
            this.activeEndpointDrag = null;
            if (!moved) {
              this.activeHandleDragStartPosition = null;
              return;
            }
            this.finishEndpointDrag(event, endpoint);
          }),
      );

    this.handleGroup
      .selectAll<SVGRectElement, CorridorEndpoint>("rect.corridor-endpoint")
      .data(endpoints, (endpoint) => endpoint.key)
      .join("rect")
      .attr(
        "class",
        (endpoint) => `corridor-endpoint${this.hasNode(endpoint.nodeId) ? "" : " orphan"}`,
      )
      .attr("x", (endpoint) => endpoint.position.getX() - endpoint.width / 2)
      .attr("y", (endpoint) => endpoint.position.getY() - endpoint.height / 2)
      .attr("width", (endpoint) => endpoint.width)
      .attr("height", (endpoint) => endpoint.height)
      .attr("rx", CORRIDOR_PIN_RADIUS)
      .attr("fill", "var(--COLOR_GRAYEDOUT)")
      .attr("stroke", "var(--COLOR_Edit)")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none");
  }

  private getCorridorSegmentAnchorPosition(
    corridor: Corridor,
    sourcePointIndex: number,
    targetPointIndex: number,
    fixedNodeId: number,
  ): Vec2D {
    return this.getCorridorEndpointGeometries(
      corridor,
      sourcePointIndex,
      targetPointIndex,
      fixedNodeId,
    )[0].position;
  }

  private getCorridorEndpointGeometries(
    corridor: Corridor,
    sourcePointIndex: number,
    targetPointIndex: number,
    nodeId: number,
  ): CorridorEndpointGeometry[] {
    const sourceNodeId = this.getNodeIdAtPathIndex(corridor, sourcePointIndex);
    const targetNodeId = this.getNodeIdAtPathIndex(corridor, targetPointIndex);
    if (sourceNodeId === null || targetNodeId === null) {
      throw new Error(`Missing corridor segment endpoint in ${corridor.key}`);
    }

    const positionsByAlignment = new Map<PortAlignment, Vec2D[]>();
    for (const section of this.getCorridorSectionsForEdge(corridor, sourceNodeId, targetNodeId)) {
      const isSource = section.getSourceNodeId() === nodeId;
      const node = isSource ? section.getSourceNode() : section.getTargetNode();
      const port = node.getPort(isSource ? section.getSourcePortId() : section.getTargetPortId());
      const alignment = this.getRoutingPort(node, port).getPositionAlignment();
      const path = this.getTrainrunRoutePath(section);
      const positions = positionsByAlignment.get(alignment) ?? [];
      positions.push(isSource ? path[0] : path[path.length - 1]);
      positionsByAlignment.set(alignment, positions);
    }

    if (positionsByAlignment.size === 0) {
      const pointIndex = nodeId === sourceNodeId ? sourcePointIndex : targetPointIndex;
      const adjacentIndex =
        pointIndex === sourcePointIndex ? sourcePointIndex + 1 : targetPointIndex - 1;
      const direction = Vec2D.sub(corridor.points[adjacentIndex], corridor.points[pointIndex]);
      const alignment = CorridorRouter.getPortAlignment(new Vec2D(0, 0), direction);
      const position = this.getCorridorPointSide(corridor, pointIndex, direction).position;
      positionsByAlignment.set(alignment, [position]);
    }

    return [...positionsByAlignment.entries()]
      .sort(([first], [second]) => first - second)
      .map(([alignment, positions]) => {
        const vertical = alignment === PortAlignment.Left || alignment === PortAlignment.Right;
        const coordinates = positions.map((position) =>
          vertical ? position.getY() : position.getX(),
        );
        const minimum = Math.min(...coordinates);
        const maximum = Math.max(...coordinates);
        const center = (minimum + maximum) / 2;
        const length = Math.max(NODE_PIN_SPAN, maximum - minimum + 2 * CORRIDOR_PIN_RADIUS);
        return {
          alignment,
          position: vertical
            ? new Vec2D(positions[0].getX(), center)
            : new Vec2D(center, positions[0].getY()),
          width: vertical ? 2 * CORRIDOR_PIN_RADIUS : length,
          height: vertical ? length : 2 * CORRIDOR_PIN_RADIUS,
        };
      });
  }

  private isDraggedCorridorSegment(corridor: Corridor, segmentKey: string): boolean {
    const endpoint = this.activeEndpointDrag?.undocked && this.activeEndpointDrag.endpoint;
    if (!endpoint || endpoint.corridorKey !== corridor.key) {
      return false;
    }
    const source = this.getNodeIdAtPathIndex(corridor, endpoint.sourcePointIndex);
    const target = this.getNodeIdAtPathIndex(corridor, endpoint.targetPointIndex);
    return (
      source !== null &&
      target !== null &&
      segmentKey.startsWith(`${this.corridorKey(source, target)}:`)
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

  private renderTransitionPins(
    corridors: Corridor[],
    bandSegments?: ReadonlyMap<Corridor, CorridorBandSegment[]>,
  ) {
    const pins = corridors
      .filter((corridor) => corridor.key === this.selectedCorridorKey)
      .flatMap((corridor) => {
        const bands = new Map(
          this.getCorridorNodeBands(corridor, bandSegments?.get(corridor)).map((band) => [
            band.key,
            band,
          ]),
        );
        return corridor.pathNodeIds.flatMap((nodeId, index) => {
          if (nodeId === null || !this.hasNode(nodeId)) {
            return [];
          }
          const band = bands.get(`${corridor.key}:${nodeId}`);
          if (!band) {
            throw new Error(`Missing corridor transition at node ${nodeId} in ${corridor.key}`);
          }
          const lengths = band.route
            .slice(1)
            .map((point, routeIndex) => Vec2D.norm(Vec2D.sub(point, band.route[routeIndex])));
          const midpoint = lengths.reduce((sum, length) => sum + length, 0) / 2;
          let distance = 0;
          let routeIndex = 0;
          while (routeIndex < lengths.length - 1 && distance + lengths[routeIndex] < midpoint) {
            distance += lengths[routeIndex++];
          }
          const from = band.route[routeIndex];
          const to = band.route[routeIndex + 1];
          const fraction =
            lengths[routeIndex] > 0 ? (midpoint - distance) / lengths[routeIndex] : 0;
          const position = Vec2D.add(from, Vec2D.scale(Vec2D.sub(to, from), fraction));
          return [
            {
              key: `${corridor.key}:${nodeId}`,
              corridorKey: corridor.key,
              nodeId,
              pointIndex: index + 1,
              position,
              angle:
                Math.atan2(to.getY() - from.getY(), to.getX() - from.getX()) * (180 / Math.PI) + 90,
            },
          ];
        });
      })
      .filter(
        (pin) =>
          pin.key === this.activeTransitionPinDrag?.pin.key ||
          this.editorView.doCullCheckPositionsInViewport([pin.position]),
      );
    this.handleGroup
      .selectAll<SVGCircleElement, CorridorTransitionPin>("circle.corridor-transition-pin-hit-area")
      .data(pins, (pin) => pin.key)
      .join("circle")
      .raise()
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
      .on("click", (event: MouseEvent) => {
        event.stopPropagation();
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
      .raise()
      .attr("class", "corridor-transition-pin")
      .attr("points", CORRIDOR_TRANSITION_HEXAGON_POINTS)
      .attr(
        "transform",
        (pin) => `translate(${pin.position.getX()},${pin.position.getY()}) rotate(${pin.angle})`,
      )
      .attr("fill", "#ffffff")
      .attr("stroke", "var(--COLOR_Edit)")
      .attr("stroke-width", 2)
      .attr("pointer-events", "none");
  }

  private finishEndpointDrag(
    event: d3.D3DragEvent<SVGRectElement, CorridorEndpoint, unknown>,
    endpoint: CorridorEndpoint,
  ) {
    const corridor = this.corridors.get(endpoint.corridorKey);
    this.activeHandleDragStartPosition = null;
    if (!corridor) {
      return;
    }
    if (this.warnIfOccupied(this.getCorridorEdgeKeys(corridor))) {
      this.renderCorridors();
      return;
    }
    const pointer = new Vec2D(event.x, event.y);
    const overOriginalHandle =
      Math.abs(pointer.getX() - endpoint.position.getX()) <=
        endpoint.width / 2 + CORRIDOR_PIN_HIT_PADDING &&
      Math.abs(pointer.getY() - endpoint.position.getY()) <=
        endpoint.height / 2 + CORRIDOR_PIN_HIT_PADDING;
    const target =
      this.findNodeContainingPosition(pointer) ??
      (overOriginalHandle && this.hasNode(endpoint.nodeId)
        ? this.editorView.getNodeFromId(endpoint.nodeId)
        : null) ??
      this.findNearestNode(pointer, CORRIDOR_PIN_SNAP_RADIUS);
    if (target) {
      const fixedPointIndex =
        endpoint.side === "source" ? endpoint.targetPointIndex : endpoint.sourcePointIndex;
      const fixedNodeId = this.getNodeIdAtPathIndex(corridor, fixedPointIndex);
      if (fixedNodeId !== null) {
        const destination = new Set([this.corridorKey(fixedNodeId, target.getId())]);
        const original = new Set([this.corridorKey(fixedNodeId, endpoint.nodeId)]);
        if (this.warnIfOccupied(destination) || this.warnIfExistingTarget(destination, original)) {
          this.renderCorridors();
          return;
        }
      }
      this.reattachSegment(corridor, endpoint, target);
    } else if (!this.hasNode(endpoint.nodeId)) {
      const pointIndex =
        endpoint.side === "source" ? endpoint.sourcePointIndex : endpoint.targetPointIndex;
      corridor.points[pointIndex] = pointer;
      this.persistTopology();
      this.editorView.refreshAfterCorridorChange();
    } else {
      const sourceNodeId = this.getNodeIdAtPathIndex(corridor, endpoint.sourcePointIndex);
      const targetNodeId = this.getNodeIdAtPathIndex(corridor, endpoint.targetPointIndex);
      if (sourceNodeId !== null && targetNodeId !== null) {
        this.deleteCorridorEdges(new Set([this.corridorKey(sourceNodeId, targetNodeId)]));
      }
      this.renderCorridors();
    }
  }

  private reattachSegment(corridor: Corridor, endpoint: CorridorEndpoint, node: Node) {
    const sourceNodeId = this.getNodeIdAtPathIndex(corridor, endpoint.sourcePointIndex);
    const targetNodeId = this.getNodeIdAtPathIndex(corridor, endpoint.targetPointIndex);
    if (sourceNodeId === null || targetNodeId === null || node.getId() === endpoint.nodeId) {
      this.renderCorridors();
      return;
    }
    const fixedNodeId = endpoint.side === "source" ? targetNodeId : sourceNodeId;
    if (node.getId() === fixedNodeId) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.reattach.same-node:Both ends of a corridor segment must be different nodes.`,
      );
      this.renderCorridors();
      return;
    }
    const edgeKey = this.corridorKey(sourceNodeId, targetNodeId);
    const targetKey = this.corridorKey(fixedNodeId, node.getId());
    const destination = this.editorView
      .getTopologyData()
      .corridorSegments.find(
        (segment) => this.corridorKey(segment.sourceNodeId, segment.targetNodeId) === targetKey,
      );
    if (
      destination &&
      this.getSegmentTrackCount(edgeKey) !== this.getSegmentTrackCount(targetKey)
    ) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.merge.track-count:Corridor segments with different track counts cannot be merged.`,
      );
      this.renderCorridors();
      return;
    }
    const sections = corridor.sections.filter(
      (section) =>
        this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === edgeKey,
    );
    if (sections.length && !this.editorView.reconnectTrainrunSection) {
      throw new Error("Trainrun reconnection callback is not bound");
    }
    const segments = this.editorView.getTopologyData().corridorSegments.flatMap((segment) => {
      if (this.corridorKey(segment.sourceNodeId, segment.targetNodeId) !== edgeKey) {
        return [segment];
      }
      if (destination) return [];
      const position = this.nodeCenter(node).toPointDto();
      return [
        segment.sourceNodeId === endpoint.nodeId
          ? {...segment, sourceNodeId: node.getId(), sourcePosition: position, manual: true}
          : {...segment, targetNodeId: node.getId(), targetPosition: position, manual: true},
      ];
    });
    sections.forEach((section) => {
      const source =
        section.getSourceNodeId() === endpoint.nodeId
          ? node
          : this.editorView.getNodeFromId(section.getSourceNodeId());
      const target =
        section.getTargetNodeId() === endpoint.nodeId
          ? node
          : this.editorView.getNodeFromId(section.getTargetNodeId());
      this.editorView.reconnectTrainrunSection!(source, target, section, false);
    });
    this.editorView.setTopologyData({corridorSegments: segments});
    this.updateCorridors(this.currentTrainrunSections);
    this.selectedCorridorKey = this.findCorridorForEdge(fixedNodeId, node.getId())?.key ?? null;
    this.editorView.refreshAfterCorridorChange();
    this.renderCorridors();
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
    const target =
      this.findNodeContainingPosition(pointer) ??
      this.findNearestNode(pointer, CORRIDOR_PIN_SNAP_RADIUS);
    const previousIndex = this.findPreviousNodePointIndex(corridor, pin.pointIndex - 1);
    const nextIndex = this.findNextNodePointIndex(corridor, pin.pointIndex + 1);
    const previousNodeId = this.getNodeIdAtPathIndex(corridor, previousIndex);
    const nextNodeId = this.getNodeIdAtPathIndex(corridor, nextIndex);
    const affectedEdges = this.getCorridorEdgeKeys(corridor);
    const destinationEdges = new Set<string>();
    if (previousNodeId !== null && nextNodeId !== null) {
      if (target) {
        destinationEdges.add(this.corridorKey(previousNodeId, target.getId()));
        destinationEdges.add(this.corridorKey(target.getId(), nextNodeId));
      } else {
        destinationEdges.add(this.corridorKey(previousNodeId, nextNodeId));
      }
    }
    const originalEdges = new Set<string>();
    if (previousNodeId !== null && nextNodeId !== null) {
      originalEdges.add(this.corridorKey(previousNodeId, pin.nodeId));
      originalEdges.add(this.corridorKey(pin.nodeId, nextNodeId));
    }
    if (
      this.warnIfOccupied(new Set([...affectedEdges, ...destinationEdges])) ||
      this.warnIfExistingTarget(destinationEdges, originalEdges)
    ) {
      if (startPosition) {
        corridor.points[pin.pointIndex].setData(startPosition.getX(), startPosition.getY());
      }
      this.renderCorridors();
      return;
    }
    if (target) {
      if (!this.reattachPathNode(corridor, pin.pointIndex, target) && startPosition) {
        corridor.points[pin.pointIndex].setData(startPosition.getX(), startPosition.getY());
        this.renderCorridors();
      }
    } else {
      if (startPosition) {
        corridor.points[pin.pointIndex].setData(startPosition.getX(), startPosition.getY());
      }
      this.renderCorridors();
      this.mergePathNode(corridor, pin.pointIndex);
    }
  }

  private mergePathNode(corridor: Corridor, pointIndex: number) {
    const nodeId = this.getNodeIdAtPathIndex(corridor, pointIndex);
    const previousIndex = this.findPreviousNodePointIndex(corridor, pointIndex - 1);
    const nextIndex = this.findNextNodePointIndex(corridor, pointIndex + 1);
    const previousNodeId = this.getNodeIdAtPathIndex(corridor, previousIndex);
    const nextNodeId = this.getNodeIdAtPathIndex(corridor, nextIndex);
    if (nodeId === null || previousNodeId === null || nextNodeId === null) {
      return;
    }
    if (previousNodeId === nextNodeId) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.reattach.same-node:Both ends of a corridor segment must be different nodes.`,
      );
      return;
    }

    const oldKeys = new Set([
      this.corridorKey(previousNodeId, nodeId),
      this.corridorKey(nodeId, nextNodeId),
    ]);
    const mergedKey = this.corridorKey(previousNodeId, nextNodeId);
    const compatibleTrackCounts = () => {
      const stored = this.editorView.getTopologyData().corridorSegments;
      const relevant = stored.filter((segment) => {
        const key = this.corridorKey(segment.sourceNodeId, segment.targetNodeId);
        return oldKeys.has(key) || key === mergedKey;
      });
      return (
        new Set(
          relevant.map((segment) =>
            this.getSegmentTrackCount(this.corridorKey(segment.sourceNodeId, segment.targetNodeId)),
          ),
        ).size <= 1
      );
    };
    const warnDifferentTrackCounts = () =>
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.merge.track-count:Corridor segments with different track counts cannot be merged.`,
      );
    if (!compatibleTrackCounts()) {
      warnDifferentTrackCounts();
      return;
    }
    const node = this.editorView.getNodeFromId(nodeId);
    const sections = this.currentTrainrunSections.filter((section) =>
      oldKeys.has(this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId())),
    );
    const transitions = node.getTransitions().filter((transition) => {
      const first = node.getPort(transition.getPortId1()).getTrainrunSection();
      const second = node.getPort(transition.getPortId2()).getTrainrunSection();
      return (
        sections.includes(first) &&
        sections.includes(second) &&
        this.corridorKey(first.getSourceNodeId(), first.getTargetNodeId()) !==
          this.corridorKey(second.getSourceNodeId(), second.getTargetNodeId())
      );
    });
    const connectedSections = new Set(
      transitions.flatMap((transition) => [
        node.getPort(transition.getPortId1()).getTrainrunSection(),
        node.getPort(transition.getPortId2()).getTrainrunSection(),
      ]),
    );
    const unconnectedSections = sections.filter((section) => !connectedSections.has(section));
    const merge = () => {
      if (!compatibleTrackCounts()) {
        warnDifferentTrackCounts();
        return;
      }
      const currentSections = this.currentTrainrunSections.filter((section) =>
        oldKeys.has(this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId())),
      );
      if (
        currentSections.length !== sections.length ||
        currentSections.some((section) => !sections.includes(section)) ||
        transitions.some((transition) => !node.getTransitions().includes(transition))
      ) {
        this.editorView.controller.showWarning(
          $localize`:@@app.view.editor-main-view.corridor.delete.changed:The corridor changed. Please try deleting it again.`,
        );
        return;
      }
      if (transitions.length && !this.editorView.undockTransition) {
        throw new Error("Transition undocking callback is not bound");
      }
      if (unconnectedSections.length && !this.editorView.deleteTrainrunSection) {
        throw new Error("Trainrun section deletion callback is not bound");
      }

      const stored = this.editorView
        .getTopologyData()
        .corridorSegments.flatMap(corridorPathToSegments);
      if (this.warnIfExistingTarget(new Set([mergedKey]), oldKeys)) {
        return;
      }
      const first = stored.find(
        (segment) =>
          this.corridorKey(segment.sourceNodeId, segment.targetNodeId) ===
          this.corridorKey(previousNodeId, nodeId),
      );
      const second = stored.find(
        (segment) =>
          this.corridorKey(segment.sourceNodeId, segment.targetNodeId) ===
          this.corridorKey(nodeId, nextNodeId),
      );
      if (!first || !second) {
        throw new Error("Cannot merge corridor segments without their visual geometry");
      }
      const asVisualSegment = (segment: CorridorPathDto) => {
        const key = this.corridorKey(segment.sourceNodeId, segment.targetNodeId);
        const sectionIds = this.trainrunSectionService
          .getTrainrunSections()
          .filter(
            (section) =>
              this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId()) === key,
          )
          .map((section) => section.getId());
        if (segment.visualPath === undefined && segment.visualTrainrunSectionPaths === undefined) {
          return migrateLegacyVisualSegment(segment, sectionIds);
        }
        if (segment.visualPath === undefined || segment.visualTrainrunSectionPaths === undefined) {
          throw new Error(`Incomplete visual paths for corridor ${key}`);
        }
        const visual = {
          ...segment,
          drawNodes: segment.drawNodes.map((point) => {
            if (point.id === undefined) throw new Error(`Missing DrawNode ID on corridor ${key}`);
            return {...point, id: point.id};
          }),
          visualPath: segment.visualPath,
          visualTrainrunSectionPaths: segment.visualTrainrunSectionPaths,
        };
        validateVisualSegment(visual, new Set(sectionIds));
        return visual;
      };
      const sectionMappings = transitions.map((transition) => {
        const retained = node.getPort(transition.getPortId1()).getTrainrunSection();
        const removed = node.getPort(transition.getPortId2()).getTrainrunSection();
        const retainedIsFirst =
          this.corridorKey(retained.getSourceNodeId(), retained.getTargetNodeId()) ===
          this.corridorKey(previousNodeId, nodeId);
        return {
          sectionId: retained.getId(),
          firstSectionId: retainedIsFirst ? retained.getId() : removed.getId(),
          secondSectionId: retainedIsFirst ? removed.getId() : retained.getId(),
        };
      });
      const visual = mergeVisualSegments(
        asVisualSegment(first),
        asVisualSegment(second),
        nodeId,
        sectionMappings,
      );
      visual.keepWhenUnused = true;
      visual.resourceId = first.resourceId ?? second.resourceId;
      const reversed = previousNodeId > nextNodeId;
      const merged = toRuntimeVisualSegment(
        visual,
        sectionMappings.map((mapping) => mapping.sectionId),
        corridor.points[reversed ? nextIndex : previousIndex].toPointDto(),
        corridor.points[reversed ? previousIndex : nextIndex].toPointDto(),
      );
      transitions.forEach((transition) => {
        if (!this.editorView.undockTransition!(nodeId, transition.getId(), false)) {
          throw new Error(`Could not undock corridor transition ${transition.getId()}`);
        }
      });
      unconnectedSections.forEach((section) =>
        this.editorView.deleteTrainrunSection!(section, false),
      );
      this.editorView.setTopologyData({
        corridorSegments: [
          ...stored.filter(
            (segment) =>
              !oldKeys.has(this.corridorKey(segment.sourceNodeId, segment.targetNodeId)) &&
              this.corridorKey(segment.sourceNodeId, segment.targetNodeId) !== mergedKey,
          ),
          merged,
        ],
      });
      this.selectedCorridorKey = null;
      this.editorView.refreshAfterCorridorChange();
      this.renderCorridors();
    };
    if (!unconnectedSections.length) {
      merge();
      return;
    }
    const parameter = new ConfirmationDialogParameter(
      $localize`:@@app.view.editor-main-view.corridor.merge.title:Merge corridor`,
      $localize`:@@app.view.editor-main-view.corridor.merge.confirm:Some trainrun sections start or end at this node and cannot be merged. Delete those sections and merge the corridor?`,
    );
    this.uiInteractionService
      .showConfirmationDiagramDialog(parameter)
      .pipe(take(1))
      .subscribe((confirmed) => {
        if (confirmed) {
          merge();
        }
      });
  }

  private reattachPathNode(corridor: Corridor, pointIndex: number, node: Node): boolean {
    const oldNodeId = this.getNodeIdAtPathIndex(corridor, pointIndex);
    if (oldNodeId === null) {
      return false;
    }
    if (oldNodeId === node.getId()) {
      corridor.points[pointIndex] = this.nodeCenter(node);
      this.renderCorridors();
      return true;
    }

    const pathNodeIds = this.getCorridorNodeIds(corridor);
    if (pathNodeIds.includes(node.getId())) {
      return false;
    }
    const movingSections = corridor.sections.filter(
      (section) =>
        section.getSourceNodeId() === oldNodeId || section.getTargetNodeId() === oldNodeId,
    );
    const movingTrainrunIds = new Set(movingSections.map((section) => section.getTrainrunId()));
    if (
      node
        .getConnectedTrainrunSections()
        .some((section) => movingTrainrunIds.has(section.getTrainrunId()))
    ) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.reattach.train-already-present:A train using this corridor already passes through the target node.`,
      );
      return false;
    }
    const previousIndex = this.findPreviousNodePointIndex(corridor, pointIndex - 1);
    const nextIndex = this.findNextNodePointIndex(corridor, pointIndex + 1);
    const stored = this.editorView.getTopologyData().corridorSegments;
    const resourceMoves = new Map<string, number>();
    const visualMoves = new Map<
      string,
      {
        visualPath: CorridorVisualPathDto | null;
        visualTrainrunSectionPaths: CorridorVisualTrainrunSectionPathDto[];
      }
    >();
    for (const neighborIndex of [previousIndex, nextIndex]) {
      const neighbor = this.getNodeIdAtPathIndex(corridor, neighborIndex);
      if (neighbor === null || neighbor === oldNodeId) continue;
      const oldKey = this.corridorKey(oldNodeId, neighbor);
      const newKey = this.corridorKey(node.getId(), neighbor);
      const oldSegment = stored.find(
        (segment) => this.corridorKey(segment.sourceNodeId, segment.targetNodeId) === oldKey,
      );
      const destination = stored.find(
        (segment) => this.corridorKey(segment.sourceNodeId, segment.targetNodeId) === newKey,
      );
      if (destination && this.getSegmentTrackCount(oldKey) !== this.getSegmentTrackCount(newKey)) {
        this.editorView.controller.showWarning(
          $localize`:@@app.view.editor-main-view.corridor.merge.track-count:Corridor segments with different track counts cannot be merged.`,
        );
        return false;
      }
      if (destination) {
        this.editorView.controller.showWarning(
          $localize`:@@app.view.editor-main-view.corridor.reattach.target-exists:A corridor already exists on the target connection. Its geometry and properties have not been changed.`,
        );
        return false;
      }
      const paths = corridor.visualPaths?.get(oldKey);
      if (paths) {
        const reverse = oldNodeId < neighbor !== node.getId() < neighbor;
        visualMoves.set(newKey, {
          visualPath: paths.visualPath && {
            drawNodeIds: reverse
              ? [...paths.visualPath.drawNodeIds].reverse()
              : [...paths.visualPath.drawNodeIds],
          },
          visualTrainrunSectionPaths: paths.visualTrainrunSectionPaths.map((path) => ({
            ...path,
            drawNodeIds: reverse ? [...path.drawNodeIds].reverse() : [...path.drawNodeIds],
          })),
        });
      }
      if (!destination && oldSegment?.resourceId !== undefined) {
        resourceMoves.set(newKey, oldSegment.resourceId);
      }
    }
    resourceMoves.forEach((resourceId, key) => this.pendingSegmentResources.set(key, resourceId));
    const oldNode = this.editorView.getNodeFromId(oldNodeId);
    const transitionStates = oldNode.getTransitions().map((transition) => ({
      first: oldNode.getPort(transition.getPortId1()).getTrainrunSection(),
      second: oldNode.getPort(transition.getPortId2()).getTrainrunSection(),
      nonStop: transition.getIsNonStopTransit(),
    }));
    for (const neighborIndex of [previousIndex, nextIndex]) {
      const neighbor = this.getNodeIdAtPathIndex(corridor, neighborIndex);
      if (neighbor !== null && neighbor !== oldNodeId) {
        this.manualCorridorEdges.delete(this.corridorKey(oldNodeId, neighbor));
        this.manualCorridorEdges.add(this.corridorKey(node.getId(), neighbor));
        corridor.visualPaths?.delete(this.corridorKey(oldNodeId, neighbor));
      }
    }
    visualMoves.forEach((paths, key) => corridor.visualPaths?.set(key, paths));

    movingSections.forEach((section) => {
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
    this.persistTopology();
    transitionStates.forEach(({first, second, nonStop}) => {
      if (!corridor.sections.includes(first) || !corridor.sections.includes(second)) {
        return;
      }
      const transition = node.getTransition(first.getId());
      if (
        transition &&
        node.getTransition(second.getId()) === transition &&
        transition.getIsNonStopTransit() !== nonStop
      ) {
        if (!this.editorView.toggleNonStop) {
          throw new Error("Transition toggle callback is not bound");
        }
        this.editorView.toggleNonStop(node, transition);
      }
    });
    this.editorView.refreshAfterCorridorChange();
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

  private selectCorridor(corridor: Corridor) {
    this.selectedCorridorKey = corridor.key;
    this.selectedDrawNodeKey = null;
    this.renderCorridors();
  }

  private toggleCorridorSelection(corridor: Corridor) {
    this.selectedCorridorKey = this.selectedCorridorKey === corridor.key ? null : corridor.key;
    this.selectedDrawNodeKey = null;
    this.renderCorridors();
  }

  private insertDrawNode(corridor: Corridor, point: Vec2D) {
    const pointIndex = this.findDrawNodeInsertionIndex(corridor, point);
    corridor.points.splice(pointIndex, 0, point);
    corridor.pathNodeIds.splice(pointIndex - 1, 0, null);
    this.snapDrawNodeToRaster(corridor, pointIndex);
    this.markDrawNodeSegmentManual(corridor, pointIndex);
    this.selectedCorridorKey = corridor.key;
    this.selectedDrawNodeKey = `${corridor.key}:${pointIndex}`;
    this.persistTopology();
    this.renderCorridors();
    this.editorView.refreshAfterCorridorChange();
  }

  private findDrawNodeInsertionIndex(corridor: Corridor, point: Vec2D): number {
    let nearestSegmentIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < corridor.points.length - 1; index++) {
      const distance = distanceToSegment(point, corridor.points[index], corridor.points[index + 1]);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestSegmentIndex = index;
      }
    }
    return nearestSegmentIndex + 1;
  }

  private drawNodeNudgeLabel(key: DrawNodeNudge["key"]): string {
    switch (key) {
      case "left":
        return $localize`:@@app.view.editor-main-view.corridor.nudge-left:Move form point left`;
      case "right":
        return $localize`:@@app.view.editor-main-view.corridor.nudge-right:Move form point right`;
      case "up":
        return $localize`:@@app.view.editor-main-view.corridor.nudge-up:Move form point up`;
      case "down":
        return $localize`:@@app.view.editor-main-view.corridor.nudge-down:Move form point down`;
    }
    throw new Error(`Unknown DrawNode nudge direction: ${key}`);
  }

  private moveDrawNodeByOffset(
    drawNode: DrawNode,
    offset: Vec2D,
    focusNudge?: DrawNodeNudge["key"],
  ) {
    if (!this.active || !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
    const corridor = this.corridors.get(drawNode.corridorKey);
    const pointIndex = corridor?.points.indexOf(drawNode.position) ?? -1;
    if (!corridor || pointIndex <= 0 || corridor.pathNodeIds[pointIndex - 1] !== null) {
      return;
    }
    this.undoService.recordCurrentVersion();
    const position = Vec2D.add(drawNode.position, offset);
    if (this.selectedCorridorKey === corridor.key) {
      this.moveDrawNode(
        corridor,
        pointIndex,
        corridor.points.map((point) => point.copy()),
        position,
      );
    } else {
      drawNode.position.setData(position.getX(), position.getY());
    }
    this.markDrawNodeSegmentManual(corridor, pointIndex);
    this.persistTopology();
    this.renderCorridors();
    this.editorView.refreshAfterCorridorChange();
    if (focusNudge) {
      (this.drawNodePinGroup ?? this.drawNodeGroup ?? this.interactionGroup)
        ?.selectAll<SVGGElement, DrawNode>(
          this.drawNodePinGroup ? "g.corridor-drawnode-pins" : "g.corridor-drawnode",
        )
        .filter((item) => item.key === drawNode.key)
        .selectAll<SVGGElement, DrawNodeNudge>("g.corridor-drawnode-nudge")
        .filter((item) => item.key === focusNudge)
        .node()
        ?.focus();
      return;
    }
    (this.drawNodeGroup ?? this.interactionGroup)
      ?.selectAll<SVGGElement, DrawNode>("g.corridor-drawnode")
      .filter((item) => item.key === drawNode.key)
      .node()
      ?.focus();
  }

  private deleteSelectedDrawNode() {
    if (!this.selectedDrawNodeKey) {
      return;
    }
    this.deleteDrawNode(this.selectedDrawNodeKey);
  }

  private deleteDrawNode(key: string) {
    const lastSeparator = key.lastIndexOf(":");
    const corridor = this.corridors.get(key.slice(0, lastSeparator));
    const pointIndex = Number(key.slice(lastSeparator + 1));
    if (
      !corridor ||
      !Number.isInteger(pointIndex) ||
      pointIndex <= 0 ||
      pointIndex >= corridor.points.length - 1 ||
      corridor.pathNodeIds[pointIndex - 1] !== null
    ) {
      return;
    }
    const position = corridor.points[pointIndex];
    const counts = this.drawNodeTrainCounts({
      key,
      corridorKey: corridor.key,
      index: pointIndex,
      position,
      width: 0,
      height: 0,
    }).remove;
    const remove = () => {
      if (
        this.corridors.get(corridor.key) !== corridor ||
        !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()
      ) {
        return;
      }
      const currentIndex = corridor.points.indexOf(position);
      if (currentIndex <= 0 || corridor.pathNodeIds[currentIndex - 1] !== null) return;
      if (!this.active) this.undoService.recordCurrentVersion();
      this.removeDrawNode(corridor, currentIndex);
    };
    if (!counts.hidden) {
      remove();
      return;
    }
    const parameter = new ConfirmationDialogParameter(
      $localize`:@@app.view.editor-main-view.corridor.remove-point-title:Remove form point?`,
      $localize`:@@app.view.editor-main-view.corridor.remove-point-confirm:Trains affected: ${counts.total}:total: (${counts.hidden}:hidden: filtered). No trains or stops are deleted.`,
      $localize`:@@app.view.editor-main-view.corridor.remove-point-action:Remove point`,
      $localize`:@@app.view.editor-main-view.corridor.remove-point-cancel:Cancel`,
    );
    this.uiInteractionService
      .showConfirmationDiagramDialog(parameter)
      .pipe(take(1))
      .subscribe((confirmed) => {
        if (confirmed) remove();
      });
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
    this.markDrawNodeSegmentManual(corridor, pointIndex);
    corridor.points.splice(pointIndex, 1);
    corridor.pathNodeIds.splice(pointIndex - 1, 1);
    this.selectedDrawNodeKey = null;
    this.hoveredDrawNodeKey = null;
    this.persistTopology();
    this.renderCorridors();
    this.editorView.refreshAfterCorridorChange();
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
    this.deleteCorridorEdges(this.getCorridorEdgeKeys(corridor));
  }

  private getCorridorEdgeKeys(corridor: Corridor): Set<string> {
    const nodeIds = this.getCorridorNodeIds(this.toDto(corridor));
    return new Set(
      nodeIds.slice(1).map((nodeId, index) => this.corridorKey(nodeIds[index], nodeId)),
    );
  }

  private getOccupiedSection(edgeKeys: ReadonlySet<string>): TrainrunSection | undefined {
    return this.trainrunSectionService
      .getTrainrunSections()
      .find((section) =>
        edgeKeys.has(this.corridorKey(section.getSourceNodeId(), section.getTargetNodeId())),
      );
  }

  private warnIfOccupied(edgeKeys: ReadonlySet<string>): boolean {
    const occupiedSection = this.getOccupiedSection(edgeKeys);
    if (occupiedSection) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.edit.occupied:This corridor is used by trains. Edit the trainruns before changing its endpoints or deleting it.`,
      );
      return true;
    }
    return false;
  }

  private warnIfExistingTarget(
    destinationEdges: ReadonlySet<string>,
    originalEdges: ReadonlySet<string>,
  ): boolean {
    const exists = this.editorView
      .getTopologyData()
      .corridorSegments.flatMap(corridorPathToSegments)
      .some((segment) => {
        const key = this.corridorKey(segment.sourceNodeId, segment.targetNodeId);
        return destinationEdges.has(key) && !originalEdges.has(key);
      });
    if (exists) {
      this.editorView.controller.showWarning(
        $localize`:@@app.view.editor-main-view.corridor.reattach.target-exists:A corridor already exists on the target connection. Its geometry and properties have not been changed.`,
      );
    }
    return exists;
  }

  private deleteCorridorEdges(edgeKeys: Set<string>) {
    if (this.warnIfOccupied(edgeKeys)) {
      return;
    }
    const corridors = this.editorView
      .getTopologyData()
      .corridorSegments.filter(
        (segment) => !edgeKeys.has(this.corridorKey(segment.sourceNodeId, segment.targetNodeId)),
      );
    this.editorView.setTopologyData({corridorSegments: corridors});
    this.selectedCorridorKey = null;
    this.selectedDrawNodeKey = null;
    this.hoveredDrawNodeKey = null;
    this.hoveredCorridorKey = null;
    this.updateCorridors(this.currentTrainrunSections);
    this.editorView.refreshAfterCorridorChange();
    this.renderCorridors();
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
      .attr("stroke", "var(--COLOR_Edit)")
      .attr("stroke-width", 4)
      .attr("stroke-dasharray", "7 5")
      .attr("pointer-events", "none");
  }

  private applyCorridorRoutes() {
    this.trainrunDisplayPaths.clear();
    this.endpointRoutingPorts.clear();
    const nodes = this.editorView.getNodes();
    const previousSizes = new Map(
      nodes.map((node) => [node, [node.getNodeWidth(), node.getNodeHeight()]]),
    );
    const portCounts = new Map<Node, {horizontal: number; vertical: number}>();
    nodes.forEach((node) => node.setRoutingPortCounts(0, 0));

    let routeContexts: CorridorSectionRouteContext[];
    let endpointPorts: Map<CorridorSectionRouteContext, CorridorEndpointRoutingPorts>;
    let sizeChanged: boolean;
    // Growing bounds monotonically within this pass avoids oscillating port sides.
    do {
      this.drawNodeLayouts.clear();
      routeContexts = [];
      this.corridors.forEach((corridor) => {
        this.updateCorridorEndpoints(corridor);
        if (!corridor.pathNodeIds.includes(null)) {
          return;
        }

        const useOrthogonal = this.editorView.getActiveSectionRenderingStyle() === "orthogonal";
        const nodePointIndices = new Map<number, number>([
          [corridor.sourceNodeId, 0],
          [corridor.targetNodeId, corridor.points.length - 1],
        ]);
        corridor.pathNodeIds.forEach((nodeId, index) => {
          if (nodeId !== null) {
            nodePointIndices.set(nodeId, index + 1);
          }
        });
        const layouts = this.createDrawNodeLayouts(corridor, nodePointIndices);
        layouts.forEach((layout, pointIndex) => {
          this.drawNodeLayouts.set(`${corridor.key}:${pointIndex}`, layout);
        });

        corridor.sections.forEach((section) => {
          const waypoints = this.getSectionVirtualWaypoints(
            corridor,
            section,
            nodePointIndices,
            layouts,
          );
          if (waypoints.length > 0) {
            routeContexts.push({section, waypoints, useOrthogonal, corridorKey: corridor.key});
          }
        });
      });

      endpointPorts = this.createEndpointPortAssignments(routeContexts);
      sizeChanged = false;
      endpointPorts.forEach((ports, context) => {
        [
          {node: context.section.getSourceNode(), port: ports.source},
          {node: context.section.getTargetNode(), port: ports.target},
        ].forEach(({node, port}) => {
          const counts = portCounts.get(node) ?? {horizontal: 0, vertical: 0};
          if (port.alignment === PortAlignment.Top || port.alignment === PortAlignment.Bottom) {
            counts.horizontal = Math.max(counts.horizontal, port.positionIndex + 1);
          } else {
            counts.vertical = Math.max(counts.vertical, port.positionIndex + 1);
          }
          portCounts.set(node, counts);
          const width = node.getNodeWidth();
          const height = node.getNodeHeight();
          node.setRoutingPortCounts(counts.horizontal, counts.vertical);
          sizeChanged ||= width !== node.getNodeWidth() || height !== node.getNodeHeight();
        });
      });
    } while (sizeChanged);

    this.corridors.forEach((corridor) =>
      corridor.sections.forEach((section) => section.routeEdgeAndPlaceText()),
    );
    const routedContexts = routeContexts.map((context) => {
      const ports = endpointPorts.get(context);
      if (!ports) {
        throw new Error(
          `Missing corridor endpoint ports for trainrun section ${context.section.getId()}`,
        );
      }
      const routed = CorridorRouter.routeSection(
        context.section,
        context.waypoints.map(({waypoint}) => waypoint),
        context.useOrthogonal,
        ports,
      );
      this.endpointRoutingPorts.set(
        `${context.section.getSourceNodeId()}:${context.section.getSourcePortId()}`,
        {
          getPositionAlignment: () => ports.source.alignment,
          getPositionIndex: () => ports.source.positionIndex,
        },
      );
      this.endpointRoutingPorts.set(
        `${context.section.getTargetNodeId()}:${context.section.getTargetPortId()}`,
        {
          getPositionAlignment: () => ports.target.alignment,
          getPositionIndex: () => ports.target.positionIndex,
        },
      );
      return {context, routed};
    });
    const mainSegments = routedContexts.map(({routed}) => routed.mainSegment);
    const contextsByCorridor = new Map<string, number[]>();
    routedContexts.forEach(({context}, index) => {
      contextsByCorridor.set(context.corridorKey, [
        ...(contextsByCorridor.get(context.corridorKey) ?? []),
        index,
      ]);
    });
    contextsByCorridor.forEach((indices) => {
      const aligned = CorridorRouter.alignParallelMainSegments(
        indices.map((index) => mainSegments[index]),
      );
      indices.forEach((index, position) => (mainSegments[index] = aligned[position]));
    });
    routedContexts.forEach(({context, routed}, index) => {
      const firstLink = routed.linkPaths[0];
      const lastLink = routed.linkPaths[routed.linkPaths.length - 1];
      context.section.setRoutedPath(
        routed.path,
        [firstLink[0], firstLink[1], lastLink[lastLink.length - 2], lastLink[lastLink.length - 1]],
        mainSegments[index],
      );
      this.trainrunDisplayPaths.set(context.section.getId(), [
        ...routed.linkPaths.map((points, index) => ({
          key: `link-${index}`,
          kind: "link" as const,
          points,
        })),
        ...routed.transitionPaths.map((points, index) => ({
          key: `transition-${index}`,
          kind: "transition" as const,
          points,
        })),
      ]);
    });
    if (
      this.editorView.nodesView.nodeGroup &&
      nodes.some((node) => {
        const [width, height] = previousSizes.get(node);
        return width !== node.getNodeWidth() || height !== node.getNodeHeight();
      })
    ) {
      this.editorView.nodesView.displayNodes(nodes);
    }
  }

  private createEndpointPortAssignments(
    routes: CorridorSectionRouteContext[],
  ): Map<CorridorSectionRouteContext, CorridorEndpointRoutingPorts> {
    const requestsByNodeAndAlignment = new Map<
      string,
      {node: Node; alignment: PortAlignment; requests: CorridorEndpointPortRequest[]}
    >();
    const overriddenPortIdsByNode = new Map<number, Set<number>>();

    routes.forEach((route) => {
      const {section, waypoints} = route;
      const sourceNode = section.getSourceNode();
      const targetNode = section.getTargetNode();
      const sourcePortId = section.getSourcePortId();
      const targetPortId = section.getTargetPortId();
      const sourceAlignment = CorridorRouter.getPortAlignment(
        this.nodeCenter(sourceNode),
        waypoints[0].waypoint.position,
      );
      const targetAlignment = CorridorRouter.getPortAlignment(
        this.nodeCenter(targetNode),
        waypoints[waypoints.length - 1].waypoint.position,
      );
      const addRequest = (
        node: Node,
        portId: number,
        endpoint: "source" | "target",
        alignment: PortAlignment,
      ) => {
        const key = `${node.getId()}:${alignment}`;
        const group = requestsByNodeAndAlignment.get(key) ?? {
          node,
          alignment,
          requests: [],
        };
        group.requests.push({route, endpoint});
        requestsByNodeAndAlignment.set(key, group);
        const overriddenPorts = overriddenPortIdsByNode.get(node.getId()) ?? new Set<number>();
        overriddenPorts.add(portId);
        overriddenPortIdsByNode.set(node.getId(), overriddenPorts);
      };

      addRequest(sourceNode, sourcePortId, "source", sourceAlignment);
      addRequest(targetNode, targetPortId, "target", targetAlignment);
    });

    const assignments = new Map<
      CorridorSectionRouteContext,
      Partial<CorridorEndpointRoutingPorts>
    >();
    requestsByNodeAndAlignment.forEach(({node, alignment, requests}) => {
      const overriddenPorts = overriddenPortIdsByNode.get(node.getId()) ?? new Set<number>();
      const reservedPositionIndices = new Set(
        node
          .getPorts()
          .filter(
            (port) =>
              port.getPositionAlignment() === alignment && !overriddenPorts.has(port.getId()),
          )
          .map((port) => port.getPositionIndex()),
      );
      const neighbor = (request: CorridorEndpointPortRequest) => {
        const waypoints = request.route.waypoints;
        const waypoint =
          request.endpoint === "source"
            ? waypoints[0].waypoint
            : waypoints[waypoints.length - 1].waypoint;
        return {
          position:
            alignment === PortAlignment.Top || alignment === PortAlignment.Bottom
              ? waypoint.position.getX()
              : waypoint.position.getY(),
          index:
            request.endpoint === "source" ? waypoint.incomingPortIndex : waypoint.outgoingPortIndex,
        };
      };
      requests.sort((first, second) => {
        const firstNeighbor = neighbor(first);
        const secondNeighbor = neighbor(second);
        return (
          firstNeighbor.position - secondNeighbor.position ||
          firstNeighbor.index - secondNeighbor.index ||
          first.route.section.getTrainrunId() - second.route.section.getTrainrunId() ||
          first.route.section.getId() - second.route.section.getId() ||
          (first.endpoint === "source" ? 0 : 1) - (second.endpoint === "source" ? 0 : 1)
        );
      });
      let nextPositionIndex = 0;
      requests.forEach((request) => {
        while (reservedPositionIndices.has(nextPositionIndex)) {
          nextPositionIndex++;
        }
        const endpointPort: CorridorEndpointRoutingPort = {
          alignment,
          positionIndex: nextPositionIndex,
        };
        const routeAssignment = assignments.get(request.route) ?? {};
        routeAssignment[request.endpoint] = endpointPort;
        assignments.set(request.route, routeAssignment);
        reservedPositionIndices.add(nextPositionIndex);
        nextPositionIndex++;
      });
    });

    const completeAssignments = new Map<
      CorridorSectionRouteContext,
      CorridorEndpointRoutingPorts
    >();
    assignments.forEach((assignment, route) => {
      if (!assignment.source || !assignment.target) {
        throw new Error(
          `Incomplete corridor endpoint ports for trainrun section ${route.section.getId()}`,
        );
      }
      completeAssignments.set(route, {
        source: assignment.source,
        target: assignment.target,
      });
    });
    return completeAssignments;
  }

  private createDrawNodeLayouts(
    corridor: Corridor,
    nodePointIndices: Map<number, number>,
  ): Map<number, VirtualNodeLayout> {
    const passagesByPointIndex = new Map<number, VirtualNodePassage[]>();
    corridor.pathNodeIds.forEach((nodeId, index) => {
      if (nodeId === null) {
        passagesByPointIndex.set(index + 1, []);
      }
    });

    corridor.sections.forEach((section) => {
      const sourceIndex = nodePointIndices.get(section.getSourceNodeId());
      const targetIndex = nodePointIndices.get(section.getTargetNodeId());
      if (sourceIndex === undefined || targetIndex === undefined || sourceIndex === targetIndex) {
        return;
      }

      const pointIndices = this.sectionPointIndices(corridor, section);
      for (let index = 1; index < pointIndices.length - 1; index++) {
        const pointIndex = pointIndices[index];
        const passages = passagesByPointIndex.get(pointIndex);
        const previousPosition = corridor.points[pointIndices[index - 1]];
        const nextPosition = corridor.points[pointIndices[index + 1]];
        if (!passages || !previousPosition || !nextPosition) {
          throw new Error(`Missing corridor geometry around DrawNode at point ${pointIndex}`);
        }
        passages.push({
          sectionId: section.getId(),
          trainrunId: section.getTrainrunId(),
          previousPosition,
          nextPosition,
        });
      }
    });

    const layouts = new Map<number, VirtualNodeLayout>();
    const pointIndicesByPosition = new Map(
      corridor.points.map((position, index) => [position, index]),
    );
    passagesByPointIndex.forEach((passages, pointIndex) => {
      let previousLayout: VirtualNodeLayout | undefined;
      let previousPassages: VirtualNodePassage[] | undefined;
      let previousPortIndices = new Map<number, number>();
      const currentSectionIds = new Set(passages.map((passage) => passage.sectionId));
      const previousIndices = [
        ...new Set(
          passages
            .flatMap((passage) => [passage.previousPosition, passage.nextPosition])
            .map((position) => pointIndicesByPosition.get(position))
            .filter((index): index is number => index !== undefined && index < pointIndex),
        ),
      ].sort((a, b) => b - a);
      for (const previousIndex of previousIndices) {
        const candidateLayout = layouts.get(previousIndex);
        const candidatePassages = passagesByPointIndex.get(previousIndex);
        if (!candidateLayout || !candidatePassages) continue;
        const candidateIndices = new Map<number, number>();
        candidatePassages.forEach((passage) => {
          if (!currentSectionIds.has(passage.sectionId)) return;
          const ports = candidateLayout.portIndicesBySectionId.get(passage.sectionId);
          if (!ports) {
            throw new Error(`Missing virtual-node ports for trainrun section ${passage.sectionId}`);
          }
          if (passage.nextPosition === corridor.points[pointIndex]) {
            candidateIndices.set(passage.sectionId, ports.outgoingPortIndex);
          } else if (passage.previousPosition === corridor.points[pointIndex]) {
            candidateIndices.set(passage.sectionId, ports.incomingPortIndex);
          }
        });
        if (candidateIndices.size) {
          previousLayout = candidateLayout;
          previousPassages = candidatePassages;
          previousPortIndices = candidateIndices;
          break;
        }
      }
      const layout = CorridorRouter.layoutVirtualNode(
        corridor.points[pointIndex],
        passages,
        previousLayout && previousPortIndices.size > 0
          ? {
              position: previousLayout.position,
              portIndicesBySectionId: previousPortIndices,
            }
          : undefined,
      );
      if (previousLayout && previousPassages) {
        CorridorRouter.alignAdjacentVirtualNodePorts(
          previousLayout,
          layout,
          previousPassages,
          passages,
        );
      }
      layouts.set(pointIndex, layout);
    });
    return layouts;
  }

  private getSectionVirtualWaypoints(
    corridor: Corridor,
    section: TrainrunSection,
    nodePointIndices: Map<number, number>,
    layouts: Map<number, VirtualNodeLayout>,
  ): Array<{pointIndex: number; waypoint: VirtualRoutingWaypoint}> {
    const sourceIndex = nodePointIndices.get(section.getSourceNodeId());
    const targetIndex = nodePointIndices.get(section.getTargetNodeId());
    if (sourceIndex === undefined || targetIndex === undefined || sourceIndex === targetIndex) {
      return [];
    }

    const waypoints: Array<{pointIndex: number; waypoint: VirtualRoutingWaypoint}> = [];
    for (const pointIndex of this.sectionPointIndices(corridor, section).slice(1, -1)) {
      const layout = layouts.get(pointIndex);
      const ports = layout?.portIndicesBySectionId.get(section.getId());
      if (!layout || !ports) {
        throw new Error(
          `Missing DrawNode ports for trainrun section ${section.getId()} at point ${pointIndex}`,
        );
      }
      waypoints.push({
        pointIndex,
        waypoint: {
          position: layout.position,
          width: layout.width,
          height: layout.height,
          incomingAlignment: ports.incomingAlignment,
          outgoingAlignment: ports.outgoingAlignment,
          incomingPortIndex: ports.incomingPortIndex,
          outgoingPortIndex: ports.outgoingPortIndex,
        },
      });
    }
    return waypoints;
  }

  private getTrainrunRoutePath(section: TrainrunSection): Vec2D[] {
    const routedPath = section.getRoutedPath();
    if (routedPath) {
      return routedPath;
    }
    const route = section.getPath();
    if (this.editorView.getActiveSectionRenderingStyle() !== "orthogonal") {
      return route;
    }

    return [
      ...route.slice(0, 2),
      ...OrthogonalTrainrunSectionRouter.getCorners(section),
      ...route.slice(2),
    ];
  }

  private getCorridorPath(corridor: Corridor, segments?: CorridorBandSegment[]): string {
    return this.getVisibleCorridorBandSegments(corridor, segments)
      .map((segment) => createCorridorBundlePath(segment.routes, NODE_PIN_SPAN))
      .join("");
  }

  private getVisibleCorridorBandSegments(
    corridor: Corridor,
    segments = this.getCorridorBandSegments(corridor),
  ): CorridorBandSegment[] {
    return segments.filter((segment) =>
      this.editorView.doCullCheckPositionsInViewport(segment.routes.flat(), NODE_PIN_SPAN),
    );
  }

  private getCorridorBandSegments(
    corridor: Corridor,
    includeDrawNodeTransitions = false,
  ): CorridorBandSegment[] {
    const nodeIds = this.getCorridorNodeIds(corridor);
    const nodePointIndices = new Map<number, number>([
      [corridor.sourceNodeId, 0],
      [corridor.targetNodeId, corridor.points.length - 1],
    ]);
    corridor.pathNodeIds.forEach((nodeId, index) => {
      if (nodeId !== null) {
        nodePointIndices.set(nodeId, index + 1);
      }
    });

    return nodeIds.slice(1).flatMap((toNodeId, edgeIndex) => {
      const fromNodeId = nodeIds[edgeIndex];
      const sections = this.getCorridorSectionsForEdge(corridor, fromNodeId, toNodeId);
      const centerlineSection = this.getCenterlineSection(corridor, sections);
      const fromIndex = nodePointIndices.get(fromNodeId);
      const toIndex = nodePointIndices.get(toNodeId);
      if (fromIndex === undefined || toIndex === undefined) {
        return [];
      }
      const getSectionPaths = (section: TrainrunSection): Vec2D[][] => {
        const displayPaths = this.trainrunDisplayPaths.get(section.getId());
        let paths = displayPaths
          ?.filter((path) => path.kind === "link")
          .map((path) => path.points) ?? [this.getTrainrunRoutePath(section)];
        if (section.getSourceNodeId() !== fromNodeId) {
          paths = paths.reverse().map((points) => [...points].reverse());
        }
        return paths;
      };
      let segmentPaths: Vec2D[][];
      let sectionPaths: Vec2D[][][];
      if (centerlineSection) {
        const orientedIndices = (section: TrainrunSection) => {
          const indices = this.sectionPointIndices(corridor, section);
          return section.getSourceNodeId() === fromNodeId ? indices : indices.reverse();
        };
        const centerlineIndices = orientedIndices(centerlineSection);
        const hasIndividualRoutes = sections.some((section) => {
          const indices = orientedIndices(section);
          return (
            indices.length !== centerlineIndices.length ||
            indices.some((index, i) => index !== centerlineIndices[i])
          );
        });
        if (hasIndividualRoutes || includeDrawNodeTransitions) {
          const getRoute = (section: TrainrunSection) => {
            const route = this.getTrainrunRoutePath(section);
            return section.getSourceNodeId() === fromNodeId ? route : [...route].reverse();
          };
          const routes = sections.map(getRoute);
          const sharedRoutes = new Map<string, Vec2D[][]>();
          if (includeDrawNodeTransitions) {
            sections.forEach((section, index) => {
              const key = orientedIndices(section).join(":");
              const group = sharedRoutes.get(key) ?? [];
              group.push(routes[index]);
              sharedRoutes.set(key, group);
            });
          }
          return [
            {
              key: `${this.corridorKey(fromNodeId, toNodeId)}:0`,
              corridorKey: corridor.key,
              points: getRoute(centerlineSection),
              routes,
              ...(includeDrawNodeTransitions ? {sharedRoutes: [...sharedRoutes.values()]} : {}),
            },
          ];
        }
        segmentPaths = getSectionPaths(centerlineSection);
        sectionPaths = sections.map(getSectionPaths);
      } else {
        const waypoints = corridor.points.slice(fromIndex + 1, toIndex).map((position, index) => {
          const layout = this.drawNodeLayouts.get(`${corridor.key}:${fromIndex + index + 1}`);
          return {
            position,
            width: layout?.width ?? DRAW_NODE_MIN_SIZE,
            height: layout?.height ?? DRAW_NODE_MIN_SIZE,
          };
        });
        const route = CorridorRouter.routeFreeCorridor(
          this.getCorridorRoutingNode(corridor, fromIndex),
          this.getCorridorRoutingNode(corridor, toIndex),
          waypoints,
          this.editorView.getActiveSectionRenderingStyle() === "orthogonal",
        );
        segmentPaths = includeDrawNodeTransitions ? [route.path] : route.linkPaths;
        sectionPaths = [];
      }

      return segmentPaths.map((points, pathIndex) => {
        if (centerlineSection) {
          const routes = sectionPaths.map((paths) => {
            const path = paths[pathIndex];
            if (!path) {
              throw new Error(
                `Missing corridor link ${pathIndex} for edge ${fromNodeId}:${toNodeId}`,
              );
            }
            return path;
          });
          return {
            key: `${this.corridorKey(fromNodeId, toNodeId)}:${pathIndex}`,
            corridorKey: corridor.key,
            points,
            routes,
          };
        }
        return {
          key: `${this.corridorKey(fromNodeId, toNodeId)}:${pathIndex}`,
          corridorKey: corridor.key,
          points,
          routes: [points],
        };
      });
    });
  }

  private getCorridorRoutingNode(
    corridor: Corridor,
    pointIndex: number,
  ): TrainrunSectionRoutingNode {
    const nodeId = this.getNodeIdAtPathIndex(corridor, pointIndex);
    if (nodeId !== null && this.hasNode(nodeId)) {
      return this.editorView.getNodeFromId(nodeId);
    }
    const position = corridor.points[pointIndex];
    const width = DRAW_NODE_MIN_SIZE;
    const height = DRAW_NODE_MIN_SIZE;
    return {
      getPositionX: () => position.getX() - width / 2,
      getPositionY: () => position.getY() - height / 2,
      getNodeWidth: () => width,
      getNodeHeight: () => height,
      getNodeTextAreaHeight: () => 0,
    };
  }

  private getCorridorPointSide(
    corridor: Corridor,
    pointIndex: number,
    direction: Vec2D,
  ): {position: Vec2D; width: number} {
    const nodeId = this.getNodeIdAtPathIndex(corridor, pointIndex);
    const node =
      nodeId !== null && this.hasNode(nodeId) ? this.editorView.getNodeFromId(nodeId) : null;
    const layout =
      nodeId === null ? this.drawNodeLayouts.get(`${corridor.key}:${pointIndex}`) : null;
    const width = node?.getNodeWidth() ?? layout?.width ?? DRAW_NODE_MIN_SIZE;
    const height = node
      ? node.getNodeHeight() - node.getNodeTextAreaHeight()
      : (layout?.height ?? DRAW_NODE_MIN_SIZE);
    const center = node
      ? new Vec2D(node.getPositionX() + width / 2, node.getPositionY() + height / 2)
      : corridor.points[pointIndex];
    const alignment = CorridorRouter.getPortAlignment(new Vec2D(0, 0), direction);
    if (alignment === PortAlignment.Left || alignment === PortAlignment.Right) {
      return {
        position: new Vec2D(
          center.getX() + (alignment === PortAlignment.Right ? width / 2 : -width / 2),
          center.getY(),
        ),
        width: height,
      };
    }
    const y = node
      ? node.getPositionY() + (alignment === PortAlignment.Bottom ? node.getNodeHeight() : 0)
      : center.getY() + (alignment === PortAlignment.Bottom ? height / 2 : -height / 2);
    return {position: new Vec2D(center.getX(), y), width};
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

  private linePath(points: Vec2D[]): string {
    return points
      .map((point, index) => `${index === 0 ? "M" : "L"}${point.getX()},${point.getY()}`)
      .join("");
  }
}
