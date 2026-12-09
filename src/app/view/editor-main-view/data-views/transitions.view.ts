import * as d3 from "d3";
import {Node} from "../../../models/node.model";
import {EditorView} from "./editor.view";
import {StaticDomTags} from "./static.dom.tags";
import {Transition} from "../../../models/transition.model";
import {Trainrun} from "../../../models/trainrun.model";
import {D3Utils} from "./d3.utils";
import {DragTransitionInfo, PreviewLineMode} from "./trainrunsection.previewline.view";
import {Vec2D} from "../../../utils/vec2D";
import {TransitionViewObject} from "./transitionViewObject";
import {LinePatternRefs} from "../../../data-structures/business.data.structures";
import {NODE_PIN_SPAN} from "../../rastering/definitions";

export class TransitionsView {
  transitionsGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  selectedTransitionsGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  editorView: EditorView;
  private corridorMode = false;

  constructor(editorView: EditorView) {
    this.editorView = editorView;
  }

  static isMuted(
    trainrun: Trainrun,
    selectedTrainrun: Trainrun,
    connectedTrainrunIds: number[],
  ): boolean {
    if (
      connectedTrainrunIds !== undefined &&
      connectedTrainrunIds.indexOf(trainrun.getId()) !== -1
    ) {
      return false;
    }

    if (selectedTrainrun !== null) {
      if (trainrun.getId() !== selectedTrainrun.getId()) {
        return true;
      }
    }
    return false;
  }

  static createTrainrunClassAttribute(
    trainrun: Trainrun,
    selectedTrainrun: Trainrun,
    connectedTrainrunIds: number[],
  ): string {
    let classAttribute =
      StaticDomTags.TRANSITION_LINE_CLASS +
      StaticDomTags.makeClassTag(
        StaticDomTags.FREQ_LINE_PATTERN,
        trainrun.getFrequencyLinePatternRef(),
      ) +
      StaticDomTags.makeClassTag(StaticDomTags.TAG_COLOR_REF, trainrun.getCategoryColorRef()) +
      StaticDomTags.makeClassTag(
        StaticDomTags.TAG_LINEPATTERN_REF,
        trainrun.getTimeCategoryLinePatternRef(),
      );

    if (TransitionsView.isMuted(trainrun, selectedTrainrun, connectedTrainrunIds) === true) {
      classAttribute = classAttribute + " " + StaticDomTags.TAG_MUTED;
    }
    return classAttribute;
  }

  static createTransitionViewObjects(
    editorView: EditorView,
    inputTransitions: Transition[],
    selectedTrainrun: Trainrun,
    connectedTrainrunIds: number[],
  ): TransitionViewObject[] {
    const viewTransitionViewObjects: TransitionViewObject[] = [];
    inputTransitions.forEach((transition: Transition) => {
      viewTransitionViewObjects.push(
        new TransitionViewObject(
          editorView,
          transition,
          TransitionsView.isMuted(transition.getTrainrun(), selectedTrainrun, connectedTrainrunIds),
        ),
      );
    });
    return viewTransitionViewObjects;
  }

  static createTransitionLineLayer(
    grpEnter: d3.Selection<SVGGElement, TransitionViewObject, Element, undefined>,
    classRef: string,
    levelFreqFilter: LinePatternRefs[],
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    editorView: EditorView,
  ) {
    grpEnter
      .filter((d: TransitionViewObject) =>
        levelFreqFilter.includes(d.transition.getTrainrun().getFrequencyLinePatternRef()),
      )
      .append(StaticDomTags.TRANSITION_LINE_SVG)
      .attr(
        "class",
        (t: TransitionViewObject) =>
          StaticDomTags.TRANSITION_LINE_CLASS +
          " " +
          classRef +
          " " +
          TransitionsView.createTrainrunClassAttribute(
            t.transition.getTrainrun(),
            selectedTrainrun,
            connectedTrainIds,
          ),
      )
      .attr(StaticDomTags.TRANSITION_TRAINRUNSECTION_ID1, (t: TransitionViewObject) => {
        const n: Node = editorView.getNodeFromTransition(t.transition);
        return "" + n.getPort(t.transition.getPortId1()).getTrainrunSection().getId();
      })
      .attr(StaticDomTags.TRANSITION_TRAINRUNSECTION_ID2, (t: TransitionViewObject) => {
        const n: Node = editorView.getNodeFromTransition(t.transition);
        return "" + n.getPort(t.transition.getPortId2()).getTrainrunSection().getId();
      })
      .classed(StaticDomTags.TAG_SELECTED, (t: TransitionViewObject) =>
        t.transition.getTrainrun().selected(),
      )
      .attr("d", (t: TransitionViewObject) => D3Utils.getPathAsSVGString(t.path));
  }

  createNonStopToggle(
    grpEnter: d3.Selection<SVGGElement, TransitionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ) {
    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
    grpEnter
      .append(StaticDomTags.TRANSITION_BUTTON_SVG)
      .attr(
        "class",
        (t: TransitionViewObject) =>
          `${StaticDomTags.TRANSITION_BUTTON_CLASS} ${StaticDomTags.REMOVE_ON_EXPORT} ${TransitionsView.createTrainrunClassAttribute(
            t.transition.getTrainrun(),
            selectedTrainrun,
            connectedTrainIds,
          )}`,
      )
      .classed(StaticDomTags.TAG_SELECTED, (t: TransitionViewObject) =>
        t.transition.getTrainrun().selected(),
      )
      .attr("points", (t: TransitionViewObject) =>
        D3Utils.makeHexagonSVGPoints(
          Vec2D.scale(Vec2D.add(t.path[1], t.path[2]), 0.5),
          StaticDomTags.TRANSITION_BUTTON_SIZE,
        ),
      )
      .classed(StaticDomTags.TRANSITION_IS_NONSTOP, (t: TransitionViewObject) =>
        t.transition.getIsNonStopTransit(),
      )
      .on("mousemove", (event: MouseEvent) => event.preventDefault())
      .on("mouseover", (event: MouseEvent, t: TransitionViewObject) =>
        this.onTransitionMouseover(event, t.transition),
      )
      .on("mouseup", (event: MouseEvent, t: TransitionViewObject) =>
        this.onTransitionMouseup(event, t.transition),
      )
      .on("mouseout", (event: MouseEvent, t: TransitionViewObject) =>
        this.onTransitionButtonOut(event, t.transition),
      )
      .style("pointer-events", this.corridorMode ? "none" : null);
  }

  setGroup(transitionsGroup: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    transitionsGroup.attr("class", "TransitionsView");
    this.transitionsGroup = transitionsGroup.append(StaticDomTags.GROUP_SVG);
    this.transitionsGroup.attr("class", "transitions");
    this.selectedTransitionsGroup = transitionsGroup.append(StaticDomTags.GROUP_SVG);
    this.selectedTransitionsGroup.attr("class", "selectedTransitions");
  }

  setCorridorMode(enabled: boolean) {
    this.corridorMode = enabled;
    this.transitionsGroup.attr("display", null);
    this.selectedTransitionsGroup.attr("display", null);
    const transitionLines = enabled ? "none" : null;
    this.transitionsGroup
      .selectAll(`.${StaticDomTags.TRANSITION_LINE_CLASS}:not(.corridor-transition-band)`)
      .attr("display", transitionLines);
    this.selectedTransitionsGroup
      .selectAll(`.${StaticDomTags.TRANSITION_LINE_CLASS}:not(.corridor-transition-band)`)
      .attr("display", transitionLines);
    const corridorTransitionLines = enabled ? null : "none";
    this.transitionsGroup
      .selectAll(".corridor-transition-band")
      .attr("display", corridorTransitionLines);
    this.selectedTransitionsGroup
      .selectAll(".corridor-transition-band")
      .attr("display", corridorTransitionLines);
    const buttonPointerEvents = enabled ? "none" : null;
    this.transitionsGroup
      .selectAll(StaticDomTags.TRANSITION_BUTTON_DOM_REF)
      .style("pointer-events", buttonPointerEvents);
    this.selectedTransitionsGroup
      .selectAll(StaticDomTags.TRANSITION_BUTTON_DOM_REF)
      .style("pointer-events", buttonPointerEvents);
  }

  filtertransitionToDisplay(transition: Transition, trainrun: Trainrun) {
    if (this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      // disable filtering in view (render all objects)
      return true;
    }

    const node = this.editorView.getNodeFromTransition(transition);
    if (!this.editorView.checkFilterNonStopNode(node)) {
      return false;
    }
    return this.editorView.filterTrainrun(trainrun) && this.editorView.checkFilterNode(node);
  }

  displayTransitions(inputTransitions: Transition[]) {
    const selectedTrainrun: Trainrun = this.editorView.getSelectedTrainrun();
    let connectedTrainIds: number[] = [];
    if (selectedTrainrun !== null) {
      connectedTrainIds = this.editorView.getConnectedTrainrunIds(selectedTrainrun);
    }

    const transitions = inputTransitions.filter(
      (t) =>
        this.editorView.doCullCheckPositionsInViewport(
          new TransitionViewObject(this.editorView, t).path,
        ) && this.filtertransitionToDisplay(t, t.getTrainrun()),
    );

    this.createTransitions(transitions, selectedTrainrun, connectedTrainIds, true);

    this.createTransitions(transitions, selectedTrainrun, connectedTrainIds, false);
  }

  createTransitions(
    inputTransitions: Transition[],
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    selectedFlagFilter: boolean,
  ) {
    const transitions = inputTransitions.filter(
      (t) => t.getTrainrun().selected() === selectedFlagFilter,
    );
    let rootGroup = this.transitionsGroup;
    if (selectedFlagFilter === true) {
      rootGroup = this.selectedTransitionsGroup;
    }

    const transitionsGroup = rootGroup
      .selectAll<SVGElement, TransitionViewObject>(StaticDomTags.TRANSITION_ROOT_CONTAINER_DOM_REF)
      .data(
        TransitionsView.createTransitionViewObjects(
          this.editorView,
          transitions,
          selectedTrainrun,
          connectedTrainIds,
        ),
        (t: TransitionViewObject) => t.key,
      );

    const grpEnter = transitionsGroup
      .enter()
      .append(StaticDomTags.GROUP_SVG)
      .attr("class", StaticDomTags.TRANSITION_ROOT_CONTAINER);

    grpEnter
      .filter((t: TransitionViewObject) => t.transition.getIsNonStopTransit())
      .append("path")
      .attr(
        "class",
        (t: TransitionViewObject) =>
          `corridor-transition-band ${StaticDomTags.TRANSITION_LINE_CLASS}${StaticDomTags.makeClassTag(
            StaticDomTags.TAG_COLOR_REF,
            t.transition.getTrainrun().getCategoryColorRef(),
          )}`,
      )
      .attr("d", (t: TransitionViewObject) => D3Utils.getPathAsSVGString(t.path))
      .attr("fill", "none")
      .attr("stroke", "#d3e1ec")
      .style("stroke-width", `${NODE_PIN_SPAN * 0.9}px`)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("pointer-events", "none")
      .attr("display", this.corridorMode ? null : "none");

    TransitionsView.createTransitionLineLayer(
      grpEnter,
      StaticDomTags.TRANSITION_LINE_CLASS_0,
      Object.values(LinePatternRefs), // used for selection snapping
      selectedTrainrun,
      connectedTrainIds,
      this.editorView,
    );
    TransitionsView.createTransitionLineLayer(
      grpEnter,
      StaticDomTags.TRANSITION_LINE_CLASS_1,
      [
        LinePatternRefs.Freq120,
        LinePatternRefs.Freq60,
        LinePatternRefs.Freq20,
        LinePatternRefs.Freq15,
      ],
      selectedTrainrun,
      connectedTrainIds,
      this.editorView,
    );
    TransitionsView.createTransitionLineLayer(
      grpEnter,
      StaticDomTags.TRANSITION_LINE_CLASS_2,
      [LinePatternRefs.Freq30, LinePatternRefs.Freq20, LinePatternRefs.Freq15],
      selectedTrainrun,
      connectedTrainIds,
      this.editorView,
    );
    TransitionsView.createTransitionLineLayer(
      grpEnter,
      StaticDomTags.TRANSITION_LINE_CLASS_3,
      [LinePatternRefs.Freq30, LinePatternRefs.Freq20, LinePatternRefs.Freq15],
      selectedTrainrun,
      connectedTrainIds,
      this.editorView,
    );

    grpEnter
      .selectAll(`.${StaticDomTags.TRANSITION_LINE_CLASS}:not(.corridor-transition-band)`)
      .attr("display", this.corridorMode ? "none" : null);

    if (!this.editorView.isElementDragging()) {
      this.createNonStopToggle(grpEnter, selectedTrainrun, connectedTrainIds);
    }
    transitionsGroup.exit().remove();
  }

  onTransitionMouseup(event: MouseEvent, transition: Transition) {
    event.stopPropagation();
    const node: Node = this.editorView.getNodeFromTransition(transition);
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      const port1 = node.getPort(transition.getPortId1());
      const port2 = node.getPort(transition.getPortId2());
      if (
        port1.getTrainrunSection().getTrainrun().selected() ||
        port2.getTrainrunSection().getTrainrun().selected()
      ) {
        if (event.ctrlKey) {
          this.editorView.splitTrainrunIntoTwoParts(transition);
          return;
        }
        this.editorView.toggleNonStop(node, transition);
      }
      return;
    }
    this.editorView.nodesView.handleMouseUpEvent(event, node);

    D3Utils.removeGrayoutTransition(transition);
    D3Utils.removeGrayoutTrainrunSectionPin();

    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
  }

  onTransitionButtonOut(event: MouseEvent, transition: Transition) {
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);

    const node: Node = this.editorView.getNodeFromTransition(transition);
    this.editorView.nodesView.unhoverNodeDockable(event, node);

    if (this.editorView.trainrunSectionPreviewLineView.getMode() !== PreviewLineMode.NotDragging) {
      return;
    }
    event.stopPropagation();

    if (event.buttons !== 1) {
      return;
    }
    if (!d3.select(domObj).classed(StaticDomTags.TAG_SELECTED)) {
      d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
      return;
    }

    const port1 = node.getPort(transition.getPortId1());
    const port2 = node.getPort(transition.getPortId2());
    const trainrunSection1 = port1.getTrainrunSection();
    const trainrunSection2 = port2.getTrainrunSection();

    this.editorView.trainrunSectionPreviewLineView.startDragTransition(
      new DragTransitionInfo(node, trainrunSection1, trainrunSection2, transition, true, domObj),
    );
    this.editorView.trainrunSectionPreviewLineView.updatePreviewLine(event);
  }

  onTransitionMouseover(event: MouseEvent, transition: Transition) {
    const node: Node = this.editorView.getNodeFromTransition(transition);
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      const port1 = node.getPort(transition.getPortId1());
      const port2 = node.getPort(transition.getPortId2());
      if (
        port1.getTrainrunSection().getTrainrun().selected() ||
        port2.getTrainrunSection().getTrainrun().selected()
      ) {
        const domObj = D3Utils.getMouseEventCurrentTarget(event);
        d3.select(domObj).classed(StaticDomTags.TAG_HOVER, true);
      }
    }
    this.editorView.nodesView.hoverNodeDockable(event, node);
  }
}
