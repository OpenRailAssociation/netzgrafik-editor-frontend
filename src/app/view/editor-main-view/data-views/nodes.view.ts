import * as d3 from "d3";

import {
  NODE_ANALYTICS_AREA_HEIGHT,
  NODE_POSITION_BASIC_RASTER,
  RASTERING_BASIC_GRID_SIZE,
  NODE_TEXT_AREA_HEIGHT,
  NODE_TEXT_LEFT_SPACING,
  TEXT_SIZE,
  NODE_ROUND_EDGE_SIZE,
} from "../../rastering/definitions";
import {Node} from "../../../models/node.model";
import {StaticDomTags} from "./static.dom.tags";
import {TrainrunSection} from "../../../models/trainrunsection.model";
import {EditorView} from "./editor.view";
import {
  DragIntermediateStopInfo,
  DragTransitionInfo,
  PreviewLineMode,
} from "./trainrunsection.previewline.view";
import {Vec2D} from "../../../utils/vec2D";
import {D3Utils} from "./d3.utils";
import {NodeViewObject} from "./nodeViewObject";
import {NodeService} from "../../../services/data/node.service";
import {ConnectionsView} from "./connections.view";
import {EditorMode} from "../../editor-menu/editor-mode";
import {LevelOfDetail} from "../../../services/ui/level.of.detail.service";

type NodeDragEvent = d3.D3DragEvent<SVGElement, NodeViewObject, unknown>;

export class NodesView {
  dragPreviousMousePosition: Vec2D;
  nodeGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  draggable: d3.DragBehavior<SVGElement, NodeViewObject, unknown>;
  dragDomObj: SVGElement | null = null;
  private blockedMultiDrag = false;

  // Cache to prevent re-mesuring words that have been already computed.
  private textWidthCache = new Map<string, number>();
  // Measurement text element used to compute the length of text in the DOM.
  private readonly measurementText = d3
    .select("body")
    .append("svg")
    .style("position", "absolute")
    .style("visibility", "hidden")
    .append("text")
    .attr("class", "node_text");

  constructor(private editorView: EditorView) {
    this.draggable = d3
      .drag<SVGElement, NodeViewObject>()
      .on("start", (event: NodeDragEvent, n: NodeViewObject) => this.onNodeDragStart(event, n.node))
      .on("drag", (event: NodeDragEvent, n: NodeViewObject) => this.onNodeDragged(event, n.node))
      .on("end", (event: NodeDragEvent, n: NodeViewObject) => this.onNodeDragEnd(event, n.node));
    this.dragPreviousMousePosition = new Vec2D();
  }

  setGroup(nodeGroup: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    this.nodeGroup = nodeGroup;
    this.nodeGroup.attr("class", "NodesView");
  }

  onNodeDragStart(event: NodeDragEvent, _node: Node) {
    this.blockedMultiDrag =
      this.editorView.editorMode === EditorMode.MultiNodeMoving &&
      !this.editorView.corridorView.canMoveSelectedDrawNodes();
    if (this.blockedMultiDrag) return;
    D3Utils.enableFastRenderingUpdate();
    this.editorView.setDragGridVisible(true);
    this.editorView.corridorView.startNodeDrag();

    const domObj = D3Utils.getMouseEventCurrentTarget(event.sourceEvent);
    this.dragDomObj = domObj;
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, true);
    d3.select(domObj).classed(StaticDomTags.TAG_DRAGGING, true);

    // add the delta mouse position to node's current location/position
    if (this.editorView.editorMode !== EditorMode.MultiNodeMoving) {
      this.editorView.unselectAllNodes();
      this.editorView.unselectAllNotes();
    }

    this.dragPreviousMousePosition = this.editorView.svgMouseController.getCurrentMousePosition(
      event.sourceEvent,
    );
    this.editorView.pauseUndoRecording();
  }

  onNodeDragged(event: NodeDragEvent, node: Node) {
    if (this.blockedMultiDrag) return;
    this.editorView.enableElementDragging();
    this.doDrag(event, node.getId());
    const position = NodeService.alginNodeToRaster(
      new Vec2D(node.getPositionX(), node.getPositionY()),
    );
    this.editorView.showDragSnapOutline(
      position.getX(),
      position.getY(),
      node.getNodeWidth(),
      node.getNodeHeight(),
    );
    this.editorView.disableElementDragging();
  }

  onNodeDragEnd(event: NodeDragEvent, node: Node) {
    if (this.blockedMultiDrag) {
      this.blockedMultiDrag = false;
      return;
    }
    D3Utils.disableFastRenderingUpdate();
    this.editorView.setDragGridVisible(false);

    this.editorView.startUndoRecording();

    // Unfortunately event.sourceEvent.currentTarget doesn't give us access to
    // the SVG element being dragged here unfortunately, so we need to save it
    const domObj = this.dragDomObj;
    this.dragDomObj = null;
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
    d3.select(domObj).classed(StaticDomTags.TAG_DRAGGING, false);

    this.doDrag(event, node.getId(), NODE_POSITION_BASIC_RASTER, true);
    this.editorView.corridorView.endNodeDrag();

    // add the delta mouse position to node's current location/position
    if (this.editorView.editorMode !== EditorMode.MultiNodeMoving) {
      this.editorView.unselectAllNodes();
      this.editorView.unselectAllNotes();
    }
  }

  createViewNodeDataObjects(nodes: Node[]): NodeViewObject[] {
    const viewNodeDataObjects: NodeViewObject[] = [];
    nodes.forEach((n: Node) => {
      viewNodeDataObjects.push(new NodeViewObject(this.editorView, n, n.isNonStopNode()));
    });
    return viewNodeDataObjects;
  }

  filterNodesToDisplay(node: Node): boolean {
    return this.editorView.isNodeVisible(node);
  }

  displayNodes(inputNodes: Node[]) {
    inputNodes.forEach((n) => this.updateNodeDisplayConstraints(n));
    const nodes = inputNodes.filter(
      (n) =>
        this.editorView.doCullCheckPositionsInViewport([
          new Vec2D(n.getPositionX(), n.getPositionY()),
          new Vec2D(n.getPositionX() + n.getNodeWidth(), n.getPositionY()),
          new Vec2D(n.getPositionX(), n.getPositionY() + n.getNodeHeight()),
          new Vec2D(n.getPositionX() + n.getNodeWidth(), n.getPositionY() + n.getNodeHeight()),
        ]) && this.filterNodesToDisplay(n),
    );

    const group = this.nodeGroup
      .selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_ROOT_CONTAINER_DOM_REF)
      .data(this.createViewNodeDataObjects(nodes), (n: NodeViewObject) => n.key);

    const groupEnter2 = group
      .enter()
      .append(StaticDomTags.NODE_SVG)
      .attr("class", StaticDomTags.NODE_ROOT_CONTAINER)
      .attr("data-testid", StaticDomTags.NODE_ROOT_CONTAINER);

    const groupEnter = groupEnter2
      .append(StaticDomTags.NODE_SVG)
      .attr("class", StaticDomTags.NODE_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr(
        "transform",
        (n: NodeViewObject) =>
          "translate(" + n.node.getPositionX() + "," + n.node.getPositionY() + ")",
      );

    this.renderNodeObject(groupEnter);

    group.exit().remove();
  }

  renderNodeObject(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    switch (this.editorView.getLevelOfDetail()) {
      case LevelOfDetail.LEVEL3: {
        //statements;
        this.makeNodeLODLevel3(groupEnter);
        break;
      }
      case LevelOfDetail.LEVEL2: {
        //statements;
        this.makeNodeLODLevel2(groupEnter);
        break;
      }
      case LevelOfDetail.LEVEL1: {
        //statements;
        this.makeNodeLODLevel1(groupEnter);
        break;
      }
      case LevelOfDetail.LEVEL0: {
        //statements;
        this.makeNodeLODLevel0(groupEnter);
        break;
      }
      default: {
        //statements;
        this.makeNodeLODFull(groupEnter);
      }
    }
  }

  // Renders text lines instead of a single line for the node label
  private renderLabelLines(
    text: d3.Selection<SVGTextElement, NodeViewObject, Element, unknown>,
  ): void {
    text.nodes().forEach((textElement) => {
      const element = d3.select<SVGTextElement, NodeViewObject>(textElement);
      element.text(null);
      this.getNodeLabelLines(element.datum().node).forEach((line, index) => {
        element
          .append("tspan")
          .attr("x", NODE_TEXT_LEFT_SPACING)
          .attr("dy", index === 0 ? 0 : TEXT_SIZE)
          .text(line);
      });
    });
  }

  makeNodeLODFull(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    this.makeNodeHoverRoot(groupEnter);
    this.makeNodeRoot(groupEnter);
    this.makeBackground(groupEnter);
    this.makeLabelArea(groupEnter);
    this.makeHoverDragBackground(groupEnter);
    this.makeHoverDragRoot(groupEnter);
    this.makeEditButtonBackground(groupEnter);
    this.makeEditButton(groupEnter);
    this.makeNodeDockable(groupEnter);
    this.makeAnalyticsArea(groupEnter);
    this.makeAnalyticsTextLeftArea(groupEnter);
    this.makeAnalyticsTextRightArea(groupEnter);
    this.makeLabelText(groupEnter);
    this.makeLabelConnectionText(groupEnter);
  }

  makeNodeLODLevel3(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    this.makeNodeHoverRoot(groupEnter);
    this.makeNodeRoot(groupEnter);
    this.makeBackground(groupEnter);
    this.makeLabelArea(groupEnter);
    this.makeHoverDragBackground(groupEnter);
    this.makeNodeDockable(groupEnter);
    this.makeAnalyticsArea(groupEnter);
    this.makeAnalyticsTextLeftArea(groupEnter);
    this.makeAnalyticsTextRightArea(groupEnter);
    this.makeLabelText(groupEnter);
    this.makeLabelConnectionText(groupEnter);
  }

  makeNodeLODLevel2(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    this.makeNodeHoverRoot(groupEnter);
    this.makeNodeRoot(groupEnter);
    this.makeBackground(groupEnter);
    this.makeLabelArea(groupEnter);
    this.makeHoverDragBackground(groupEnter);
    this.makeNodeDockable(groupEnter);
    this.makeAnalyticsArea(groupEnter);
    this.makeLabelText(groupEnter);
    this.makeLabelConnectionText(groupEnter);
  }

  makeNodeLODLevel1(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    this.makeNodeHoverRoot(groupEnter);
    this.makeBackground(groupEnter);
    this.makeHoverDragBackground(groupEnter);
    this.makeNodeDockable(groupEnter);
    this.makeAnalyticsArea(groupEnter);
    this.makeLabelText(groupEnter);
  }

  makeNodeLODLevel0(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    this.makeNodeHoverRoot(groupEnter);
    this.makeHoverDragBackground(groupEnter);
    this.makeNodeDockable(groupEnter);
    this.makeAnalyticsArea(groupEnter);
  }

  private makeNodeHoverRoot(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_HOVER_ROOT_SVG)
      .attr("class", `${StaticDomTags.NODE_HOVER_ROOT_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT}`)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth() + 24)
      .attr("height", (n: NodeViewObject) => n.node.getNodeHeight() + 24)
      .attr("x", -12)
      .attr("y", -12)
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseout(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      );
  }

  private makeNodeRoot(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    groupEnter
      .append(StaticDomTags.NODE_ROOT_SVG)
      .attr("class", StaticDomTags.NODE_ROOT_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth())
      .attr("height", (n: NodeViewObject) => n.node.getNodeHeight())
      .attr("x", 0)
      .attr("y", 0)
      .attr("rx", NODE_ROUND_EDGE_SIZE)
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseout(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      );
  }

  private makeBackground(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_BACKGROUND_SVG)
      .attr("class", StaticDomTags.NODE_BACKGROUND_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth())
      .attr("height", (n: NodeViewObject) => n.node.getNodeHeight())
      .attr("x", 0)
      .attr("y", 0)
      .attr("rx", NODE_ROUND_EDGE_SIZE)
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onHoverNodeMouseout(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      );
  }

  private makeLabelArea(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    groupEnter
      .append(StaticDomTags.NODE_LABELAREA_SVG)
      .attr("class", StaticDomTags.NODE_LABELAREA_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth())
      .attr("height", (n: NodeViewObject) => n.node.getNodeTextAreaHeight())
      .attr("x", 0)
      .attr("y", (n: NodeViewObject) => n.node.getNodeHeight() - n.node.getNodeTextAreaHeight())
      .attr("ry", NODE_ROUND_EDGE_SIZE)
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeLabelAreaMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseout(event, n.node))
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      );
  }

  private makeHoverDragBackground(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    const added = groupEnter.append<SVGElement>(StaticDomTags.NODE_HOVER_DRAG_AREA_BACKGROUND_SVG);
    added
      .attr(
        "class",
        `${StaticDomTags.NODE_HOVER_DRAG_AREA_BACKGROUND_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT}`,
      )
      .classed(StaticDomTags.TAG_SELECTED, (n: NodeViewObject) => n.node.selected())
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("transform", "translate(-32.5,1)")
      .attr("width", 28)
      .attr("height", 28)
      .attr("x", 2)
      .attr("y", (n: NodeViewObject) => n.node.getNodeHeight() - NODE_TEXT_AREA_HEIGHT)
      .classed(
        StaticDomTags.NODE_READONLY,
        !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable(),
      );

    if (this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      added.call(this.draggable);
    }

    added
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoverDragButton(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoutDragButton(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (_event: MouseEvent, n: NodeViewObject) => this.onNodeDblClick(n.node));
  }

  private makeHoverDragRoot(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
    groupEnter
      .append<SVGElement>(StaticDomTags.NODE_HOVER_DRAG_AREA_SVG)
      .attr(
        "class",
        `${StaticDomTags.NODE_HOVER_DRAG_AREA_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT}`,
      )
      .classed(StaticDomTags.TAG_SELECTED, (n: NodeViewObject) => n.node.selected())
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("d", StaticDomTags.NODE_MOVE_ICON_PATH)
      .attr(
        "transform",
        (n: NodeViewObject) =>
          "translate(-28," + (n.node.getNodeHeight() - NODE_TEXT_AREA_HEIGHT + 4) + "),scale(1.0)",
      )
      .call(this.draggable)
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoverDragButton(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoutDragButton(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (_event: MouseEvent, n: NodeViewObject) => this.onNodeDblClick(n.node));
  }

  private makeEditButtonBackground(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_EDIT_AREA_BACKGROUND_SVG)
      .attr(
        "class",
        `${StaticDomTags.NODE_EDIT_AREA_BACKGROUND_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT}`,
      )
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("transform", (n: NodeViewObject) => "translate(" + (n.node.getNodeWidth() + 1) + ",1)")
      .attr("width", 28)
      .attr("height", 28)
      .attr("x", 2)
      .attr("y", (n: NodeViewObject) => n.node.getNodeHeight() - NODE_TEXT_AREA_HEIGHT)
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoverEditButton(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoutEditButton(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node));
  }

  private makeEditButton(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_EDIT_AREA_SVG)
      .attr("class", `${StaticDomTags.NODE_EDIT_AREA_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT}`)
      .classed(StaticDomTags.TAG_SELECTED, (n: NodeViewObject) => n.node.selected())
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("d", StaticDomTags.NODE_EDIT_ICON_PATH)
      .attr(
        "transform",
        (n: NodeViewObject) =>
          "translate(" +
          (n.node.getNodeWidth() + 1) +
          "," +
          (n.node.getNodeHeight() - NODE_TEXT_AREA_HEIGHT + 2) +
          "),scale(0.7)",
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoverEditButton(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseoutEditButton(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node));
  }

  private makeNodeDockable(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_DOCKABLE_SVG)
      .attr("class", StaticDomTags.NODE_DOCKABLE_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth())
      .attr(
        "height",
        (n: NodeViewObject) => n.node.getNodeHeight() - n.node.getNodeTextAreaHeight(),
      )
      .attr("x", 0)
      .attr("y", 0)
      .attr("rx", NODE_ROUND_EDGE_SIZE)
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .classed(
        StaticDomTags.TAG_MULTI_SELECTED,
        (n: NodeViewObject) =>
          n.node.selected() && this.editorView.editorMode === EditorMode.MultiNodeMoving,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDockableMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDockableMouseout(event, n.node),
      )
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      );
  }

  private makeAnalyticsArea(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    if (this.editorView.editorMode !== EditorMode.Analytics) return;
    groupEnter
      .append(StaticDomTags.NODE_ANALYTICSAREA_SVG)
      .attr("class", StaticDomTags.NODE_ANALYTICSAREA_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("width", (n: NodeViewObject) => n.node.getNodeWidth())
      .attr("height", NODE_ANALYTICS_AREA_HEIGHT)
      .attr("x", 0)
      .attr(
        "y",
        (n: NodeViewObject) =>
          n.node.getNodeHeight() -
          n.node.getNodeTextAreaHeight() -
          0.75 * NODE_ANALYTICS_AREA_HEIGHT,
      )
      .attr("title", "test")
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseover(event, n.node),
      )
      .on("mousemove", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousemove(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseout(event, n.node))
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMousedown(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node));
  }

  private makeAnalyticsTextLeftArea(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    if (this.editorView.editorMode !== EditorMode.Analytics) return;
    groupEnter
      .append(StaticDomTags.NODE_ANALYTICSAREA_TEXT_LEFT_SVG)
      .attr("class", StaticDomTags.NODE_ANALYTICSAREA_TEXT_LEFT_CLASS)
      .attr("x", NODE_TEXT_LEFT_SPACING)
      .attr(
        "y",
        (n: NodeViewObject) =>
          n.node.getNodeHeight() -
          n.node.getNodeTextAreaHeight() -
          0.5 * NODE_ANALYTICS_AREA_HEIGHT -
          TEXT_SIZE / 2,
      )
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId());
  }

  private makeAnalyticsTextRightArea(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    if (this.editorView.editorMode !== EditorMode.Analytics) return;
    groupEnter
      .append(StaticDomTags.NODE_ANALYTICSAREA_TEXT_RIGHT_SVG)
      .attr("class", StaticDomTags.NODE_ANALYTICSAREA_TEXT_RIGHT_CLASS)
      .attr("x", (n: NodeViewObject) => n.node.getNodeWidth() - NODE_TEXT_LEFT_SPACING)
      .attr(
        "y",
        (n: NodeViewObject) =>
          n.node.getNodeHeight() -
          n.node.getNodeTextAreaHeight() -
          0.5 * NODE_ANALYTICS_AREA_HEIGHT -
          TEXT_SIZE / 2,
      )
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId());
  }

  private makeLabelText(groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>) {
    const added = groupEnter.append(StaticDomTags.NODE_LABELAREA_TEXT_SVG);
    added
      .attr("class", `${StaticDomTags.NODE_LABELAREA_TEXT_CLASS} node_name_text`)
      .attr("data-testid", StaticDomTags.NODE_LABELAREA_TEXT_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("x", NODE_TEXT_LEFT_SPACING)
      .attr("y", (n: NodeViewObject) => this.getNodeLabelFirstLineY(n.node))
      .attr("width", (n: NodeViewObject) => this.getNodeLabelMaxTextWidth(n.node))
      .call((text) => this.renderLabelLines(text))
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .classed(
        StaticDomTags.NODE_READONLY,
        !this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable(),
      );

    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }

    // Note, an awkward filter() call is required here to generalize the
    // selection type and make TypeScript happy
    added
      .filter<SVGElement>(() => true)
      .call(this.draggable)
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeLabelAreaMouseover(event, n.node, {raise: true}),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeMouseout(event, n.node, {raise: true}),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node))
      .on("dblclick", (_event: MouseEvent, n: NodeViewObject) => this.onNodeDblClick(n.node));
  }

  private makeLabelConnectionText(
    groupEnter: d3.Selection<SVGGElement, NodeViewObject, Element, undefined>,
  ) {
    groupEnter
      .append(StaticDomTags.NODE_CONNECTIONTIME_TEXT_SVG)
      .attr("class", StaticDomTags.NODE_CONNECTIONTIME_TEXT_CLASS)
      .attr(StaticDomTags.NODE_ID, (n: NodeViewObject) => n.node.getId())
      .attr("x", (n: NodeViewObject) => n.node.getNodeWidth() - NODE_TEXT_LEFT_SPACING)
      .attr("y", (n: NodeViewObject) => n.node.getNodeHeight() - TEXT_SIZE / 2)
      .text((n: NodeViewObject) => n.node.getConnectionTime())
      .classed(StaticDomTags.NODE_TAG_JUNCTION_ONLY, (n: NodeViewObject) => n.node.isNonStopNode())
      .classed(
        StaticDomTags.NODE_HAS_CONNECTIONS,
        (n: NodeViewObject) => n.node.getConnections().length > 0,
      )
      .on("mouseover", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeLabelAreaMouseover(event, n.node),
      )
      .on("mouseout", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseout(event, n.node))
      .on("mousedown", (event: MouseEvent, n: NodeViewObject) =>
        this.onNodeDetailsClicked(event, n.node),
      )
      .on("mouseup", (event: MouseEvent, n: NodeViewObject) => this.onNodeMouseup(event, n.node));
  }

  onNodeDetailsClicked(event: MouseEvent, node: Node) {
    event.stopPropagation();
    if (this.editorView.editorMode === EditorMode.CorridorEditing) {
      return;
    }
    this.editorView.showNodeInformation(node);
  }

  onNodeDockableMouseover(event: MouseEvent, node: Node) {
    this.hoverNodeDockable(event, node, {raise: true});
  }

  onNodeDockableMouseout(event: MouseEvent, node: Node) {
    this.unhoverNodeDockable(event, node, {raise: true});
  }

  hoverPinsAsConnectionDroppable(event: MouseEvent, node: Node) {
    this.highlightPinsAsConnectionDroppable(event, node, true);
  }

  unhoverPinsAsConnectionDroppable(event: MouseEvent, node: Node) {
    this.highlightPinsAsConnectionDroppable(event, node, false);
  }

  onNodeMouseover(event: MouseEvent, node: Node) {
    this.hoverNode(event, node);
  }

  onNodeMousemove(event: MouseEvent, node: Node) {
    this.hoverPinsAsConnectionDroppable(event, node);
  }

  onNodeLabelAreaMouseover(event: MouseEvent, node: Node, options?: {raise?: boolean}) {
    this.hoverNode(event, node, options);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_HOVER_DRAG_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_MUTED, true);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_EDIT_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_MUTED, true);
  }

  onNodeMouseout(event: MouseEvent, node: Node, options?: {raise?: boolean}) {
    this.unhoverNode(event, node, options);
  }

  onNodeMouseoverEditButton(event: MouseEvent, node: Node) {
    this.hoverNode(event, node);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_EDIT_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, true);
  }

  onNodeMouseoutEditButton(event: MouseEvent, node: Node) {
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_EDIT_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, false);
    this.unhoverNode(event, node);
  }

  onNodeMouseoverDragButton(event: MouseEvent, node: Node) {
    this.hoverNode(event, node);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_HOVER_DRAG_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, true);
  }

  onNodeMouseoutDragButton(event: MouseEvent, node: Node) {
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_HOVER_DRAG_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, false);
    this.unhoverNode(event, node);
  }

  onHoverNodeMouseover(event: MouseEvent, node: Node) {
    this.hoverNode(event, node);
  }

  onHoverNodeMouseout(event: MouseEvent, node: Node) {
    this.unhoverNode(event, node);
  }

  onNodeMousedown(event: MouseEvent, node: Node) {
    if (this.editorView.editorMode === EditorMode.NetzgrafikEditing) {
      this.editorView.trainrunSectionPreviewLineView.startPreviewLine(event, node.getId());
      return;
    }
    if (this.editorView.editorMode === EditorMode.CorridorEditing) {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(`.${StaticDomTags.NODE_HOVER_DRAG_AREA_BACKGROUND_CLASS}`)
      ) {
        return;
      }
      this.editorView.corridorView.startPreviewLine(event, node);
      return;
    }
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      const multiSelected = this.editorView.isNodeSelected(node.getId());
      if (multiSelected) {
        this.editorView.unselectNode(node.getId());
      } else {
        this.editorView.selectNode(node.getId());
      }
      return;
    }
    if (this.editorView.editorMode === EditorMode.Analytics) {
      this.editorView.calculateShortestDistanceNodesFromStartingNode(node.getId());
    }
  }

  onNodeMouseup(event: MouseEvent, endNode: Node) {
    event.stopPropagation();
    if (
      this.editorView.editorMode === EditorMode.CorridorEditing &&
      this.editorView.corridorView.finishPreviewLine(endNode)
    ) {
      return;
    }
    this.handleMouseUpEvent(event, endNode);
  }

  onNodeDblClick(node: Node) {
    if (
      this.editorView.editorMode === EditorMode.MultiNodeMoving ||
      this.editorView.editorMode === EditorMode.CorridorEditing
    ) {
      return;
    }
    this.editorView.showNodeInformation(node);
  }

  handleMouseUpEvent(event: MouseEvent, endNode: Node) {
    // user started in the empty area
    d3.selectAll(StaticDomTags.EDGE_LINE_PIN_DOM_REF).classed(
      StaticDomTags.EDGE_LINE_PIN_CONNECTION,
      false,
    );
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      return;
    }

    const dragIntermediateStopInfo =
      this.editorView.trainrunSectionPreviewLineView.getDragIntermediateStopInfo();
    if (dragIntermediateStopInfo !== null) {
      this.replaceIntermediateStopWithTrainrunSections(dragIntermediateStopInfo, endNode);
    } else {
      const dragTransitionInfo =
        this.editorView.trainrunSectionPreviewLineView.getDragTransitionInfo();
      if (dragTransitionInfo !== null) {
        this.reconnectTransition(dragTransitionInfo, endNode);
      } else {
        const startNode: Node = this.editorView.trainrunSectionPreviewLineView.getStartNode();
        this.createNewTrainrunSection(startNode, endNode);
      }
    }
    event.stopPropagation();
  }

  isNodeHovered(node: Node): boolean {
    return d3
      .selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_ROOT_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER);
  }

  hoverNode(event: MouseEvent, node: Node, {raise}: {raise?: boolean} = {}) {
    if (raise) {
      const domObj = D3Utils.getMouseEventCurrentTarget(event);
      d3.select(domObj).raise().classed(StaticDomTags.TAG_HOVER, true);
    }
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_ROOT_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, true);

    this.hoverPinsAsConnectionDroppable(event, node);
  }

  unhoverNode(event: MouseEvent, node: Node, {raise}: {raise?: boolean} = {}) {
    if (raise) {
      const domObj = D3Utils.getMouseEventCurrentTarget(event);
      d3.select(domObj).raise().classed(StaticDomTags.TAG_HOVER, false);
    }
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_ROOT_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, false);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_HOVER_DRAG_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_MUTED, false);
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_EDIT_AREA_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_MUTED, false);

    this.unhoverPinsAsConnectionDroppable(event, node);
  }

  hoverNodeDockable(event: MouseEvent, node: Node, options?: {raise?: boolean}) {
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_DOCKABLE_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, true);
    this.hoverNode(event, node, options);
  }

  unhoverNodeDockable(event: MouseEvent, node: Node, options?: {raise?: boolean}) {
    d3.selectAll<SVGElement, NodeViewObject>(StaticDomTags.NODE_DOCKABLE_DOM_REF)
      .filter((n: NodeViewObject) => n.node.getId() === node.getId())
      .classed(StaticDomTags.TAG_HOVER, false);
    this.unhoverNode(event, node, options);
  }

  createNewTrainrunSection(startNode: Node, endNode: Node) {
    let existingTrainrunSection: TrainrunSection = null;
    if (
      this.editorView.trainrunSectionPreviewLineView.getMode() ===
      PreviewLineMode.DragExistingTrainrunSection
    ) {
      existingTrainrunSection =
        this.editorView.trainrunSectionPreviewLineView.getExistingTrainrunSection();
    }
    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
    if (startNode === endNode) {
      return;
    }
    if (existingTrainrunSection !== null) {
      if (
        existingTrainrunSection.getSourceNode() === startNode &&
        existingTrainrunSection.getTargetNode() === endNode
      ) {
        return;
      }
      if (
        existingTrainrunSection.getSourceNode() === endNode &&
        existingTrainrunSection.getTargetNode() === startNode
      ) {
        return;
      }
    }

    if (existingTrainrunSection === null) {
      const sourceObj = d3.select<SVGRectElement, undefined>(
        StaticDomTags.NODE_DOCKABLE_DOM_REF + '[id="' + startNode.getId() + '"]',
      );
      const sourceRect: DOMRect = sourceObj.node().getBoundingClientRect();
      const sourcePos = new Vec2D(
        sourceRect.x + sourceRect.width / 2,
        sourceRect.y + sourceRect.height / 2,
      );

      let targetPos = new Vec2D(
        endNode.getPositionX() + endNode.getNodeWidth() / 2,
        endNode.getPositionY() + endNode.getNodeHeight() / 2,
      );
      const targetObj = d3.select<SVGRectElement, undefined>(
        StaticDomTags.NODE_DOCKABLE_DOM_REF + '[id="' + endNode.getId() + '"]',
      );
      if (targetObj.node() !== null) {
        const targetRect: DOMRect = targetObj.node().getBoundingClientRect();
        targetPos = new Vec2D(
          targetRect.x + targetRect.width / 2,
          targetRect.y + targetRect.height / 2,
        );
      }

      const position = Vec2D.scale(Vec2D.add(sourcePos, targetPos), 0.5);

      this.editorView.addTrainrunSectionWithSourceTarget(startNode, endNode, position);
    } else {
      this.editorView.reconnectTrainrunSection(startNode, endNode, existingTrainrunSection, true);
    }
  }

  replaceIntermediateStopWithTrainrunSections(
    dragIntermediateStopInfo: DragIntermediateStopInfo,
    endNode: Node,
  ) {
    this.editorView.replaceIntermediateStopWithNode(
      dragIntermediateStopInfo.trainrunSection.getId(),
      dragIntermediateStopInfo.intermediateStopIndex,
      endNode.getId(),
    );
    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
  }

  reconnectTransition(dragTransitionInfo: DragTransitionInfo, endNode: Node) {
    if (dragTransitionInfo.node.getId() === endNode.getId()) {
      this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
      return;
    }
    if (
      !(
        dragTransitionInfo.trainrunSection1.getSourceNodeId() !== endNode.getId() &&
        dragTransitionInfo.trainrunSection1.getTargetNodeId() !== endNode.getId() &&
        dragTransitionInfo.trainrunSection2.getSourceNodeId() !== endNode.getId() &&
        dragTransitionInfo.trainrunSection2.getTargetNodeId() !== endNode.getId()
      )
    ) {
      this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
      D3Utils.removeGrayout(dragTransitionInfo.trainrunSection1);
      D3Utils.removeGrayout(dragTransitionInfo.trainrunSection2);
      return;
    }

    // reconnect the transition
    const nodeId = dragTransitionInfo.node.getId();
    const isNonStop = dragTransitionInfo.transition.getIsNonStopTransit();
    const startNode1 =
      dragTransitionInfo.trainrunSection1.getSourceNodeId() !== nodeId
        ? dragTransitionInfo.trainrunSection1.getSourceNode()
        : dragTransitionInfo.trainrunSection1.getTargetNode();
    const startNode2 =
      dragTransitionInfo.trainrunSection2.getSourceNodeId() !== nodeId
        ? dragTransitionInfo.trainrunSection2.getSourceNode()
        : dragTransitionInfo.trainrunSection2.getTargetNode();
    this.editorView.reconnectTrainrunSection(
      startNode1,
      endNode,
      dragTransitionInfo.trainrunSection1,
      false,
    );
    this.editorView.reconnectTrainrunSection(
      startNode2,
      endNode,
      dragTransitionInfo.trainrunSection2,
      true,
    );

    // update the "transition" stop-state
    let trans = endNode.getTransition(dragTransitionInfo.trainrunSection2.getId());
    if (trans === undefined) {
      trans = endNode.getTransition(dragTransitionInfo.trainrunSection1.getId());
    }
    if (trans !== undefined) {
      if (trans.getIsNonStopTransit() !== isNonStop) {
        this.editorView.toggleNonStop(endNode, trans);
      }
    }

    // stop the preview line (updating progress stop)
    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
  }

  private doDrag(event: NodeDragEvent, nodeId: number, round = 1, dragEnd = false) {
    if (this.editorView.editorMode === EditorMode.Analytics) {
      return;
    }

    if (!dragEnd) {
      this.editorView.selectNode(nodeId, false);
    }
    const currentMousePosition = this.editorView.svgMouseController.getCurrentMousePosition(
      event.sourceEvent,
    );
    let newPosition: Vec2D = Vec2D.sub(currentMousePosition, this.dragPreviousMousePosition);
    newPosition.setData(newPosition.getX(), newPosition.getY());

    const rigid =
      this.editorView.editorMode === EditorMode.MultiNodeMoving &&
      this.editorView.corridorView.hasSelectedDrawNodes();
    if (rigid) {
      if (dragEnd) {
        const node = this.editorView.getNodeFromId(nodeId);
        const position = Vec2D.add(
          new Vec2D(node.getPositionX(), node.getPositionY()),
          newPosition,
        );
        if (this.editorView.corridorView.hasMovedSelectedDrawNodes(newPosition)) {
          newPosition = Vec2D.add(
            newPosition,
            Vec2D.sub(NodeService.alginNodeToRaster(position), position),
          );
        }
      }
      round = 1;
    }
    this.editorView.moveSelectedNodes(
      newPosition.getX(),
      newPosition.getY(),
      round,
      dragEnd,
      rigid || !dragEnd,
    );
    this.editorView.moveSelectedNotes(
      newPosition.getX(),
      newPosition.getY(),
      round,
      rigid || !dragEnd,
    );
    this.editorView.corridorView.updateMovedNodes(rigid ? newPosition : undefined);

    // update the drag mouse position (previous for next dragging step)
    this.dragPreviousMousePosition = currentMousePosition;
  }

  private highlightPinsAsConnectionDroppable(event: MouseEvent, node: Node, hover: boolean) {
    if (this.editorView.trainrunSectionPreviewLineView.getMode() !== PreviewLineMode.NotDragging) {
      const dragTransitionInfo: DragTransitionInfo =
        this.editorView.trainrunSectionPreviewLineView.getDragTransitionInfo();
      if (dragTransitionInfo !== null) {
        if (hover && dragTransitionInfo.node.getId() === node.getId()) {
          dragTransitionInfo.setInsideNode(true);
          D3Utils.removeGrayout(dragTransitionInfo.trainrunSection1, node);
          D3Utils.removeGrayout(dragTransitionInfo.trainrunSection2, node);
        } else {
          dragTransitionInfo.setInsideNode(false);
          D3Utils.doGrayout(dragTransitionInfo.trainrunSection1, node);
          D3Utils.doGrayout(dragTransitionInfo.trainrunSection2, node);
        }
        this.editorView.trainrunSectionPreviewLineView.updatePreviewLine(event);
        return;
      }

      const ts: TrainrunSection =
        this.editorView.trainrunSectionPreviewLineView.getExistingTrainrunSection();
      if (ts !== null) {
        let startNodeId = this.editorView.trainrunSectionPreviewLineView.getStartNode().getId();
        if (startNodeId === ts.getTargetNodeId()) {
          startNodeId = ts.getSourceNodeId();
        } else {
          startNodeId = ts.getTargetNodeId();
        }
        if (startNodeId === node.getId()) {
          const obj1 = d3.selectAll(StaticDomTags.EDGE_LINE_PIN_DOM_REF);
          obj1.each(function () {
            const obj = d3.select(this);
            if (obj.attr(StaticDomTags.EDGE_NODE_ID) === "" + node.getId()) {
              if (obj.attr(StaticDomTags.EDGE_ID) !== "" + ts.getId()) {
                if (obj.attr(StaticDomTags.EDGE_LINE_LINE_ID) !== "" + ts.getTrainrunId()) {
                  // special cases for one-way trainrun sections: only allow connections in the feasible direction
                  const portFrom = node.getPortOfTrainrunSection(ts.getId());
                  const trID = obj.attr(StaticDomTags.EDGE_ID);
                  const portTo = node
                    .getPorts()
                    .find((p) => "" + p.getTrainrunSectionId() === trID);

                  obj.classed(
                    StaticDomTags.EDGE_LINE_PIN_CONNECTION,
                    node.isConnectionFeasible(portFrom, portTo) && hover,
                  );
                }
              }
            } // the current element
          });

          if (hover) {
            D3Utils.removeGrayout(ts);
            this.editorView.trainrunSectionPreviewLineView.setStartConnectionPos(
              ConnectionsView.getConnectionPinPosition(ts, node),
            );
          } else {
            this.editorView.trainrunSectionPreviewLineView.resetStartConnectionPos();
            D3Utils.doGrayout(ts);
          }
        }
      }
    } else {
      d3.selectAll(StaticDomTags.EDGE_LINE_PIN_DOM_REF).classed(
        StaticDomTags.EDGE_LINE_PIN_CONNECTION,
        false,
      );
    }
  }

  private getDisplayedName(node: Node): string {
    return this.editorView.displayNodesFullName()
      ? node.getFullName()
      : node.getBetriebspunktName();
  }

  private getNodeLabelMaxTextWidth(node: Node): number {
    return node.getNodeWidth() - this.getConnectionTimeTextWidth(node) - NODE_TEXT_LEFT_SPACING;
  }

  private getNodeLabelLines(node: Node): string[] {
    return this.splitLabelIntoLines(
      this.getDisplayedName(node),
      this.getNodeLabelMaxTextWidth(node),
    );
  }

  private getNodeLabelFirstLineY(node: Node): number {
    return (
      node.getNodeHeight() - node.getNodeTextAreaHeight() + NODE_TEXT_AREA_HEIGHT - TEXT_SIZE / 2
    );
  }

  private getComputedTextLength(text: string): number {
    let width = this.textWidthCache.get(text);
    if (width === undefined) {
      width = this.measurementText.text(text).node()!.getComputedTextLength();
      this.textWidthCache.set(text, width);
    }
    return width;
  }

  // Words are separated by spaces or hyphens; a hyphen stays attached to the preceding word.
  private splitLabelIntoWords(name: string): string[] {
    return name.match(/[^\s-]+-?|-+/g) ?? [];
  }

  private splitLabelIntoLines(name: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let current = "";
    this.splitLabelIntoWords(name).forEach((word) => {
      if (current === "") {
        current = word;
      } else {
        const sep = current.endsWith("-") ? "" : " ";
        if (this.getComputedTextLength(current + sep + word) <= maxWidth) {
          current += sep + word;
        } else {
          lines.push(current);
          current = word;
        }
      }
    });
    if (current !== "" || lines.length === 0) {
      lines.push(current);
    }
    return lines;
  }

  private getConnectionTimeTextWidth(node: Node): number {
    const connectionTime = node.getConnectionTime();
    if (connectionTime === null) {
      return 0;
    }
    return (connectionTime === 0 ? 1 : Math.floor(Math.log10(connectionTime)) + 1) * TEXT_SIZE;
  }

  // Node's width is adapted to fit its longest word, then height to fit all text lines.
  private updateNodeDisplayConstraints(node: Node) {
    const name = this.getDisplayedName(node);
    const longestWordWidth = this.splitLabelIntoWords(name).reduce(
      (max, word) => Math.max(max, this.getComputedTextLength(word)),
      0,
    );
    const neededWidth =
      longestWordWidth + this.getConnectionTimeTextWidth(node) + 2 * NODE_TEXT_LEFT_SPACING;
    const minTextWidth =
      Math.ceil(neededWidth / RASTERING_BASIC_GRID_SIZE) * RASTERING_BASIC_GRID_SIZE;

    // The wrapped lines depend on the final node width, so the width is set first.
    node.setMinTextWidth(minTextWidth);
    const lines = this.getNodeLabelLines(node);
    node.setTextAreaHeight(NODE_TEXT_AREA_HEIGHT + (lines.length - 1) * TEXT_SIZE);
  }
}
