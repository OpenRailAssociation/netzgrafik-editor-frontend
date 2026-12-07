import {
  DEFAULT_PIN_RADIUS,
  DEFAULT_STOP_ICON,
  NODE_EDGE_WIDTH,
  NODE_ROUND_EDGE_SIZE,
  PIN_RADIUS_HOVER,
  RASTERING_BASIC_GRID_SIZE,
  SHOW_MAX_SINGLE_TRAINRUN_SECTIONS_STOPS,
  TRAINRUN_SECTION_STOP_RADIUS,
  TRAINRUN_SECTION_TEXT_AREA_HEIGHT,
  TRAINRUN_SECTION_TEXT_AREA_WIDTH,
} from "../../rastering/definitions";
import * as d3 from "d3";
import {Vec2D} from "../../../utils/vec2D";
import {
  ColorRefType,
  DEFAULT_SECTION_RENDERING_STYLE,
  PortAlignment,
  SectionRenderingStyle,
  TrainrunSectionText,
  WarningDto,
} from "../../../data-structures/technical.data.structures";
import {StaticDomTags} from "./static.dom.tags";
import {TrainrunSection} from "../../../models/trainrunsection.model";
import {EditorView} from "./editor.view";
import {D3Utils} from "./d3.utils";
import {DragIntermediateStopInfo, PreviewLineMode} from "./trainrunsection.previewline.view";
import {MathUtils} from "../../../utils/math";
import {Trainrun} from "../../../models/trainrun.model";
import {
  TrainrunSectionLabelLayout,
  TrainrunSectionLabelLayoutMap,
  TrainrunSectionViewObject,
} from "./trainrunSectionViewObject";
import {Node} from "../../../models/node.model";
import {EditorMode} from "../../editor-menu/editor-mode";
import {InformSelectedTrainrunClick} from "../../../services/data/trainrunsection.service";
import {LevelOfDetail} from "../../../services/ui/level.of.detail.service";
import {LinePatternRefs} from "../../../data-structures/business.data.structures";
import {TrainrunsectionHelper} from "src/app/services/util/trainrunsection.helper";
import {TransitionViewObject} from "./transitionViewObject";
import {OrthogonalTrainrunSectionRouter} from "src/app/services/util/trainrunsection.orthogonal";
import {SimpleTrainrunSectionRouter} from "src/app/services/util/trainrunsection.routing";
import {
  CORRIDOR_LAYOUT_DEPENDENT_LABEL_ELEMENTS,
  TrainrunSectionCorridorLayout,
} from "./trainrunsection-corridor-layout";
import type {CorridorSection} from "./trainrunsection-corridor-layout";

const DEFAULT_TRAINRUN_SECTION_LABEL_FONT_SIZE = 16;
const DEFAULT_TRAINRUN_SECTION_STOP_LABEL_FONT_SIZE = 12;

export class TrainrunSectionsView {
  trainrunSectionGroup: d3.Selection<SVGGElement, undefined, Element, undefined>;
  private readonly corridorLayout = new TrainrunSectionCorridorLayout(
    (label, element) => this.getLabelWidth(label, element),
    TrainrunSectionsView.getPositionX,
  );

  constructor(private editorView: EditorView) {}

  private static getMainSegmentPointsForStyle(
    section: TrainrunSection,
    style: SectionRenderingStyle,
  ): [Vec2D, Vec2D] {
    // returns the trainrun section router dependant main segment points
    if (style === "orthogonal") {
      return OrthogonalTrainrunSectionRouter.getMainSegmentPoints(section);
    }
    return SimpleTrainrunSectionRouter.getMainSegmentPoints(section);
  }

  static translateAndRotateText(
    trainrunSection: TrainrunSection,
    trainrunSectionText: TrainrunSectionText,
    style: SectionRenderingStyle = DEFAULT_SECTION_RENDERING_STYLE,
  ) {
    const orthogonal = style === "orthogonal";
    const textPosition = orthogonal
      ? OrthogonalTrainrunSectionRouter.getTextPositions(trainrunSection)[trainrunSectionText]
      : undefined;
    const x = textPosition?.x ?? trainrunSection.getTextPositionX(trainrunSectionText);
    const y = textPosition?.y ?? trainrunSection.getTextPositionY(trainrunSectionText);

    const [s1, t1] = TrainrunSectionsView.getMainSegmentPointsForStyle(trainrunSection, style);
    const diff: Vec2D = Vec2D.sub(t1, s1);

    let a: number = (Math.atan2(diff.getY(), diff.getX()) / Math.PI) * 180.0;
    if (Math.abs(a) > 90) {
      a = a + 180;
    }
    // Math.atan2 -> edge cases -> correct manually
    if (Math.abs(diff.getX()) < 1) {
      a = -90;
    }
    if (Math.abs(diff.getY()) < 1) {
      a = 0;
    }
    return "translate(" + x + "," + y + ") rotate(" + a + ", 0,0) ";
  }

  static isSectionSelected(trainrunSection: TrainrunSection): boolean {
    return trainrunSection.getTrainrun().selected() || trainrunSection.selected();
  }

  static isMuted(
    trainrunSection: TrainrunSection,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ): boolean {
    if (
      connectedTrainIds !== undefined &&
      connectedTrainIds.indexOf(trainrunSection.getTrainrunId()) !== -1
    ) {
      return false;
    }
    if (selectedTrainrun !== null) {
      if (trainrunSection.getTrainrunId() !== selectedTrainrun.getId()) {
        return true;
      }
    }
    return false;
  }

  static createTrainrunSectionFrequencyClassAttribute(
    trainrunSection: TrainrunSection,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ): string {
    let classAttribute =
      StaticDomTags.makeClassTag(
        StaticDomTags.FREQ_LINE_PATTERN,
        trainrunSection.getFrequencyLinePatternRef(),
      ) +
      StaticDomTags.makeClassTag(
        StaticDomTags.TAG_COLOR_REF,
        trainrunSection.getTrainrun().getCategoryColorRef(),
      ) +
      StaticDomTags.makeClassTag(
        StaticDomTags.TAG_LINEPATTERN_REF,
        trainrunSection.getTrainrun().getTimeCategoryLinePatternRef(),
      );

    if (
      TrainrunSectionsView.isMuted(trainrunSection, selectedTrainrun, connectedTrainIds) === true
    ) {
      classAttribute = classAttribute + " " + StaticDomTags.TAG_MUTED;
    }
    return classAttribute;
  }

  static createSemicircle(trainrunSection: TrainrunSection, position: Vec2D): string {
    const path = trainrunSection.getPath();
    let delta: Vec2D = Vec2D.sub(path[1], path[0]);
    if (Vec2D.equal(path[3], position)) {
      delta = Vec2D.sub(path[2], path[3]);
    }
    let rotate: number;
    if (delta.getX() !== 0.0) {
      if (delta.getX() < 0.0) {
        rotate = -Math.PI / 2;
      } else {
        rotate = Math.PI / 2;
      }
    } else {
      if (delta.getY() < 0.0) {
        rotate = 0;
      } else {
        rotate = Math.PI;
      }
    }
    const arcGenerator = d3
      .arc()
      .outerRadius(DEFAULT_STOP_ICON)
      .innerRadius(0)
      .startAngle(-Math.PI / 2 + rotate)
      .endAngle(Math.PI / 2 + rotate);
    return arcGenerator(undefined);
  }

  static getPosition(trainrunSection: TrainrunSection, atSource: boolean): Vec2D {
    return atSource
      ? trainrunSection.getPositionAtSourceNode()
      : trainrunSection.getPositionAtTargetNode();
  }

  static getNode(trainrunSection: TrainrunSection, atSource: boolean): Node {
    return atSource ? trainrunSection.getSourceNode() : trainrunSection.getTargetNode();
  }

  static hasWarning(trainrunSection: TrainrunSection, textElement: TrainrunSectionText): boolean {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.hasSourceDepartureWarning();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.hasSourceArrivalWarning();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.hasTargetDepartureWarning();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.hasTargetArrivalWarning();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.hasTravelTimeWarning();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.hasBackwardTravelTimeWarning();
      case TrainrunSectionText.TrainrunSectionName:
      default:
        return false;
    }
  }

  static getWarning(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): WarningDto | undefined {
    if (!TrainrunSectionsView.hasWarning(trainrunSection, textElement)) {
      return undefined;
    }
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDepartureWarning();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrivalWarning();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDepartureWarning();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrivalWarning();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTimeWarning();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTimeWarning();
      case TrainrunSectionText.TrainrunSectionName:
      default:
        return undefined;
    }
  }

  static getTime(trainrunSection: TrainrunSection, textElement: TrainrunSectionText): number {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDeparture();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrival();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDeparture();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrival();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTime();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTime();
      default:
        return 0;
    }
  }

  static getFormattedDisplayText(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): string {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDepartureFormattedDisplayText();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrivalFormattedDisplayText();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDepartureFormattedDisplayText();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrivalFormattedDisplayText();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTimeFormattedDisplayText();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTimeFormattedDisplayText();
      default:
        return undefined;
    }
  }

  static getFormattedDisplayTextWidth(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): number {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDepartureFormattedDisplayTextWidth();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrivalFormattedDisplayTextWidth();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDepartureFormattedDisplayTextWidth();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrivalFormattedDisplayTextWidth();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTimeFormattedDisplayTextWidth();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTimeFormattedDisplayTextWidth();
      default:
        return undefined;
    }
  }

  static enforceStartTextAnchor(trainrunSection: TrainrunSection, atSource: boolean): boolean {
    const path = trainrunSection.getPath();
    if (atSource) {
      if (Math.floor(path[1].getX() - path[0].getX()) > 0) {
        return true;
      }
      if (Math.floor(path[1].getY() - path[0].getY()) < 0) {
        return true;
      }
      return false;
    }
    if (Math.floor(path[2].getX() - path[3].getX()) > 0) {
      return true;
    }
    if (Math.floor(path[2].getY() - path[3].getY()) < 0) {
      return true;
    }
    return false;
  }

  static getAdditionTextCloseToNodePositioningValue(
    trainrunSection: TrainrunSection,
    atSource: boolean,
  ): string {
    const path = trainrunSection.getPath();
    let pos: Vec2D;
    if (atSource) {
      pos = Vec2D.add(path[1], Vec2D.scale(Vec2D.normalize(Vec2D.sub(path[1], path[0])), 16));
    } else {
      pos = Vec2D.add(path[2], Vec2D.scale(Vec2D.normalize(Vec2D.sub(path[2], path[3])), 16));
    }

    const retPos = "translate(" + pos.getX() + "," + pos.getY() + ") ";
    if (atSource) {
      if (Math.abs(path[0].getX() - path[1].getX()) > 1) {
        return retPos + "rotate(0)";
      }
      return retPos + "rotate(-90)";
    }
    if (Math.abs(path[3].getX() - path[2].getX()) > 1) {
      return retPos + "rotate(0)";
    }
    return retPos + "rotate(-90)";
  }

  static getPositionX(trainrunSection: TrainrunSection, textElement: TrainrunSectionText): number {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTextPositionX(textElement);
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return RASTERING_BASIC_GRID_SIZE / 4;
      case TrainrunSectionText.TrainrunSectionName:
        return -RASTERING_BASIC_GRID_SIZE / 4;
      default:
        return 0;
    }
  }

  static getPositionY(trainrunSection: TrainrunSection, textElement: TrainrunSectionText): number {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTextPositionY(textElement);
      default:
        return 0;
    }
  }

  static getAdditionPositioningAttr(textElement: TrainrunSectionText): string {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
        return "dy";
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
      case TrainrunSectionText.TrainrunSectionName:
        return "transform";
      default:
        return "";
    }
  }

  static getAdditionPositioningValue(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
    style: SectionRenderingStyle = DEFAULT_SECTION_RENDERING_STYLE,
  ) {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
        return 1.5;
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
      case TrainrunSectionText.TrainrunSectionName:
        return TrainrunSectionsView.translateAndRotateText(trainrunSection, textElement, style);
      default:
        return 0;
    }
  }

  static getTrainrunSectionTimeElementOddOffsetTag(time: number, trainrun: Trainrun): string {
    if (trainrun.getFrequency() > 60) {
      if (Math.floor(time / 60) % 2 === 1) {
        return " " + StaticDomTags.EDGE_LINE_TEXT_ODD_FREQUENCY;
      }
    }
    return "";
  }

  static getTrainrunSectionTimeElementClass(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ): string | undefined {
    const colorRef = TrainrunSectionsView.mapFormatterColorRefToColorRefClassTag(
      TrainrunSectionsView.getFormattedDisplayTextColorRef(trainrunSection, textElement),
    );

    const timeTag =
      StaticDomTags.EDGE_LINE_TEXT_CLASS +
      " " +
      TrainrunSectionText[textElement] +
      " " +
      (colorRef === undefined
        ? StaticDomTags.makeClassTag(
            StaticDomTags.TAG_COLOR_REF,
            trainrunSection.getTrainrun().getCategoryColorRef(),
          )
        : colorRef);
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return (
          timeTag +
          TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(
            trainrunSection.getSourceDepartureConsecutiveTime(),
            trainrunSection.getTrainrun(),
          )
        );
      case TrainrunSectionText.SourceArrival:
        return (
          timeTag +
          TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(
            trainrunSection.getSourceArrivalConsecutiveTime(),
            trainrunSection.getTrainrun(),
          )
        );
      case TrainrunSectionText.TargetDeparture:
        return (
          timeTag +
          TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(
            trainrunSection.getTargetDepartureConsecutiveTime(),
            trainrunSection.getTrainrun(),
          )
        );
      case TrainrunSectionText.TargetArrival:
        return (
          timeTag +
          TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(
            trainrunSection.getTargetArrivalConsecutiveTime(),
            trainrunSection.getTrainrun(),
          )
        );
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return timeTag;
      case TrainrunSectionText.TrainrunSectionName:
        return (
          StaticDomTags.EDGE_LINE_TEXT_CLASS +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ) +
          " " +
          TrainrunSectionText[TrainrunSectionText.TrainrunSectionName] +
          StaticDomTags.makeClassTag(
            StaticDomTags.TAG_COLOR_REF,
            trainrunSection.getTrainrun().getCategoryColorRef(),
          )
        );
    }
    return undefined;
  }

  static formatTime(value: number, precision: number): number {
    return MathUtils.round(value, precision);
  }

  static isBothSideNonStop(trainrunSection: TrainrunSection): boolean {
    return (
      TrainrunSectionsView.getNode(trainrunSection, true).isNonStop(trainrunSection) &&
      TrainrunSectionsView.getNode(trainrunSection, false).isNonStop(trainrunSection)
    );
  }

  static extractTrainrunName(trainrunSection: TrainrunSection): string {
    return (
      trainrunSection.getTrainrun().getCategoryShortName() +
      trainrunSection.getTrainrun().getTitle()
    );
  }

  static extractTravelTime(
    trainrunSection: TrainrunSection,
    editorView: EditorView,
    direction: "sourceToTarget" | "targetToSource",
  ): string {
    const travelTime =
      direction === "targetToSource"
        ? trainrunSection.getBackwardTravelTime()
        : trainrunSection.getTravelTime();
    const cumTravelTimeData = editorView.getCumulativeTravelTimeAndNodePath(
      trainrunSection,
      direction,
    );
    const cumulativeTravelTime = cumTravelTimeData[cumTravelTimeData.length - 1].sumTravelTime;
    if (
      trainrunSection.getTrainrun().selected() === true ||
      editorView.isFilterShowNonStopTimeEnabled() ||
      editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()
    ) {
      if (cumulativeTravelTime === travelTime) {
        // default case
        return (
          TrainrunSectionsView.formatTime(travelTime, editorView.getTimeDisplayPrecision()) + "'"
        );
      } else {
        // special case - with non stops
        if (!editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
          // might is filtering active
          const srcNonStopNode = editorView.checkFilterNonStopNode(trainrunSection.getSourceNode());
          const trgNonStopNode = editorView.checkFilterNonStopNode(trainrunSection.getTargetNode());
          const srcJunction = editorView.isJunctionNode(trainrunSection.getSourceNode());
          const trgJunction = editorView.isJunctionNode(trainrunSection.getTargetNode());
          const srcNode = TrainrunSectionsView.getNode(trainrunSection, true);
          const trgNode = TrainrunSectionsView.getNode(trainrunSection, false);

          if (TrainrunSectionsView.isBothSideNonStop(trainrunSection)) {
            // trainrun section has on both side a non stop (transition)
            if (!srcNonStopNode && !srcJunction && !trgNonStopNode && !trgJunction) {
              return "";
            }
            if (!srcNonStopNode && !srcJunction) {
              const info = TrainrunSectionsView.calcVirtualSectionTimeForHiddenJunctions(
                cumTravelTimeData,
                trgNode,
                srcNode,
                editorView,
              );
              if (info.isBreak) {
                if (
                  TrainrunSectionsView.filterVirtualTravelTime(trgNode, info).virtualTravelTime ===
                  undefined
                ) {
                  return "";
                }
                return (
                  "" +
                  TrainrunSectionsView.formatTime(
                    cumulativeTravelTime,
                    editorView.getTimeDisplayPrecision(),
                  ) +
                  "' (" +
                  TrainrunSectionsView.formatTime(info.virtualTravelTime, 1) +
                  "')"
                );
              }
            }
            if (!trgNonStopNode && !trgJunction) {
              const info = TrainrunSectionsView.calcVirtualSectionTimeForHiddenJunctions(
                cumTravelTimeData,
                srcNode,
                trgNode,
                editorView,
              );
              if (info.isBreak) {
                if (
                  TrainrunSectionsView.filterVirtualTravelTime(srcNode, info).virtualTravelTime ===
                  undefined
                ) {
                  return "";
                }
                return (
                  "" +
                  TrainrunSectionsView.formatTime(
                    cumulativeTravelTime,
                    editorView.getTimeDisplayPrecision(),
                  ) +
                  "' (" +
                  TrainrunSectionsView.formatTime(info.virtualTravelTime, 1) +
                  "')"
                );
              }
            }
            if ((!srcNonStopNode && !srcJunction) || (!trgNonStopNode && !trgJunction)) {
              return "";
            }
          } else {
            // trainrun section has on non stop (transition) only on one side
            // is non-stop at source ?
            if (srcNode.isNonStop(trainrunSection)) {
              if (!srcNonStopNode && !srcJunction) {
                const info = TrainrunSectionsView.calcVirtualSectionTimeForHiddenJunctions(
                  cumTravelTimeData,
                  trgNode,
                  srcNode,
                  editorView,
                );
                if (info.virtualTravelTime === undefined) {
                  return "";
                }
                if (cumulativeTravelTime === info.virtualTravelTime) {
                  return (
                    TrainrunSectionsView.formatTime(
                      cumulativeTravelTime,
                      editorView.getTimeDisplayPrecision(),
                    ) + "'"
                  );
                }
                return (
                  TrainrunSectionsView.formatTime(
                    cumulativeTravelTime,
                    editorView.getTimeDisplayPrecision(),
                  ) +
                  "' (" +
                  TrainrunSectionsView.formatTime(info.virtualTravelTime, 1) +
                  "')"
                );
              }
            }
            // is non-stop at target ?
            if (trgNode.isNonStop(trainrunSection)) {
              if (!trgNonStopNode && !trgJunction) {
                const info = TrainrunSectionsView.calcVirtualSectionTimeForHiddenJunctions(
                  cumTravelTimeData,
                  srcNode,
                  trgNode,
                  editorView,
                );
                if (info.virtualTravelTime === undefined) {
                  return "";
                }
                if (cumulativeTravelTime === info.virtualTravelTime) {
                  return (
                    TrainrunSectionsView.formatTime(
                      cumulativeTravelTime,
                      editorView.getTimeDisplayPrecision(),
                    ) + "'"
                  );
                }
                return (
                  TrainrunSectionsView.formatTime(
                    cumulativeTravelTime,
                    editorView.getTimeDisplayPrecision(),
                  ) +
                  "' (" +
                  TrainrunSectionsView.formatTime(info.virtualTravelTime, 1) +
                  "')"
                );
              }
            }
          }
        }

        if (TrainrunSectionsView.isBothSideNonStop(trainrunSection)) {
          return "(" + TrainrunSectionsView.formatTime(travelTime, 1) + "')";
        }
        // default case for non stops
        return (
          TrainrunSectionsView.formatTime(
            cumulativeTravelTime,
            editorView.getTimeDisplayPrecision(),
          ) +
          "' (" +
          TrainrunSectionsView.formatTime(travelTime, 1) +
          "')"
        );
      }
    }

    return (
      TrainrunSectionsView.formatTime(cumulativeTravelTime, editorView.getTimeDisplayPrecision()) +
      "'"
    );
  }

  static calcInternalVirtualSectionTimeForHiddenJunctions(
    cumulativeTravelTimeData: {
      node: Node;
      sumTravelTime: number;
      trainrunSection: TrainrunSection;
    }[],
    startNode: Node,
    nextNode: Node,
    editorView: EditorView,
  ) {
    let idx = cumulativeTravelTimeData.findIndex((d) => d.node.getId() === startNode.getId());
    const nextIdx = cumulativeTravelTimeData.findIndex((d) => d.node.getId() === nextNode.getId());
    if (idx > nextIdx) {
      return {
        virtualTravelTime: 0,
        endNode: startNode,
        isBreak: false,
      };
    }
    const time0 = cumulativeTravelTimeData[idx].sumTravelTime;
    let time1 = time0;
    let breakAtNode = startNode;
    while (idx < cumulativeTravelTimeData.length - 1) {
      idx++;
      time1 = cumulativeTravelTimeData[idx].sumTravelTime;
      breakAtNode = cumulativeTravelTimeData[idx].node;
      if (editorView.checkFilterNode(breakAtNode)) {
        if (
          editorView.checkFilterNonStopNode(breakAtNode) ||
          editorView.isJunctionNode(breakAtNode)
        ) {
          break;
        }
      }
    }
    return {
      virtualTravelTime: Math.abs(time1 - time0),
      endNode: breakAtNode,
      isBreak: idx < cumulativeTravelTimeData.length - 1,
    };
  }

  static calcVirtualSectionTimeForHiddenJunctions(
    cumulativeTravelTimeData: {
      node: Node;
      sumTravelTime: number;
      trainrunSection: TrainrunSection;
    }[],
    startNode: Node,
    nextNode: Node,
    editorView: EditorView,
  ) {
    let info = TrainrunSectionsView.calcInternalVirtualSectionTimeForHiddenJunctions(
      cumulativeTravelTimeData,
      startNode,
      nextNode,
      editorView,
    );
    if (info.virtualTravelTime === 0) {
      info = TrainrunSectionsView.calcInternalVirtualSectionTimeForHiddenJunctions(
        cumulativeTravelTimeData.reverse(),
        startNode,
        nextNode,
        editorView,
      );
    }
    if (!info.isBreak) {
      return TrainrunSectionsView.filterVirtualTravelTime(startNode, info);
    }
    return info;
  }

  static filterVirtualTravelTime(
    startNode: Node,
    info: {
      virtualTravelTime: number | undefined;
      endNode: Node;
      isBreak: boolean;
    },
  ) {
    if (startNode.getPositionX() > info.endNode.getPositionX()) {
      info.virtualTravelTime = undefined;
      return info;
    }
    if (startNode.getPositionX() === info.endNode.getPositionX()) {
      if (startNode.getPositionY() < info.endNode.getPositionY()) {
        info.virtualTravelTime = undefined;
        return info;
      }
    }
    return info;
  }

  static getTrainrunSectionValueToShow(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
    editorView: EditorView,
  ) {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival: {
        const data = TrainrunSectionsView.getFormattedDisplayText(trainrunSection, textElement);
        if (data !== undefined) {
          return data;
        }
        return TrainrunSectionsView.formatTime(
          TrainrunSectionsView.getTime(trainrunSection, textElement),
          editorView.getTimeDisplayPrecision(),
        );
      }
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime: {
        const data = TrainrunSectionsView.getFormattedDisplayText(trainrunSection, textElement);
        if (data !== undefined) {
          return data;
        }
        return TrainrunSectionsView.extractTravelTime(
          trainrunSection,
          editorView,
          textElement === TrainrunSectionText.TrainrunSectionTravelTime
            ? "sourceToTarget"
            : "targetToSource",
        );
      }
      case TrainrunSectionText.TrainrunSectionName:
        return TrainrunSectionsView.extractTrainrunName(trainrunSection);
    }
    return undefined;
  }

  static getTrainrunSectionValueTextWidth(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): number {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime: {
        const data = TrainrunSectionsView.getFormattedDisplayTextWidth(
          trainrunSection,
          textElement,
        );
        if (data !== undefined) {
          return data;
        }
        return TRAINRUN_SECTION_TEXT_AREA_WIDTH;
      }
    }
    return TRAINRUN_SECTION_TEXT_AREA_WIDTH;
  }

  static getTrainrunSectionValueHtmlStyle(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): string {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDepartureFormattedDisplayHtmlStyle();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrivalFormattedDisplayHtmlStyle();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDepartureFormattedDisplayHtmlStyle();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrivalFormattedDisplayHtmlStyle();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTimeFormattedDisplayHtmlStyle();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTimeFormattedDisplayHtmlStyle();
    }
    return undefined;
  }

  static getTrainrunSectionNextAndDestinationNodeToShow(
    trainrunSection: TrainrunSection,
    editorView: EditorView,
    atSource: boolean,
  ): string {
    let startNode: Node;
    if (atSource) {
      startNode = trainrunSection.getSourceNode();
    } else {
      startNode = trainrunSection.getTargetNode();
    }
    const nodePath = editorView.getNodePathToEnd(startNode, trainrunSection);
    const node = nodePath.slice(-1)[0];
    return editorView.displayNodesFullName() ? node.getFullName() : node.getBetriebspunktName();
  }

  private static mapFormatterColorRefToColorRefClassTag(colorRef: ColorRefType) {
    if (colorRef === undefined) {
      return undefined;
    }
    return StaticDomTags.makeClassTag(StaticDomTags.TAG_COLOR_REF, colorRef);
  }

  private static getFormattedDisplayTextColorRef(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): string {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        return trainrunSection.getSourceDepartureFormatterColorRef();
      case TrainrunSectionText.SourceArrival:
        return trainrunSection.getSourceArrivalFormatterColorRef();
      case TrainrunSectionText.TargetDeparture:
        return trainrunSection.getTargetDepartureFormatterColorRef();
      case TrainrunSectionText.TargetArrival:
        return trainrunSection.getTargetArrivalFormatterColorRef();
      case TrainrunSectionText.TrainrunSectionTravelTime:
        return trainrunSection.getTravelTimeFormatterColorRef();
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return trainrunSection.getBackwardTravelTimeFormatterColorRef();
      default:
        return undefined;
    }
  }

  static getHiddenTagForTime(
    editorView: EditorView,
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ): boolean {
    if (
      editorView.isTemporaryDisableFilteringOfItemsInViewEnabled() &&
      textElement !== TrainrunSectionText.TrainrunSectionBackwardTravelTime
    ) {
      // disable filtering in view (render all objects, except backward travel time)
      return false;
    }
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
        if (!editorView.isFilterArrivalDepartureTimeEnabled()) {
          return true;
        }
        if (
          !editorView.checkFilterNonStopNode(TrainrunSectionsView.getNode(trainrunSection, true))
        ) {
          return true;
        }
        if (editorView.isFilterShowNonStopTimeEnabled()) {
          return false;
        }
        return TrainrunSectionsView.getNode(trainrunSection, true).isNonStop(trainrunSection);
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
        if (!editorView.isFilterArrivalDepartureTimeEnabled()) {
          return true;
        }
        if (
          !editorView.checkFilterNonStopNode(TrainrunSectionsView.getNode(trainrunSection, false))
        ) {
          return true;
        }
        if (editorView.isFilterShowNonStopTimeEnabled()) {
          return false;
        }
        return TrainrunSectionsView.getNode(trainrunSection, false).isNonStop(trainrunSection);
      case TrainrunSectionText.TrainrunSectionTravelTime:
        if (!editorView.isFilterTravelTimeEnabled()) {
          return true;
        }
        if (editorView.isFilterShowNonStopTimeEnabled()) {
          return false;
        }
        return (
          !trainrunSection.getTrainrun().selected() &&
          TrainrunSectionsView.isBothSideNonStop(trainrunSection)
        );
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        if (
          !editorView.isFilterBackwardTravelTimeEnabled() ||
          !trainrunSection.getTrainrun().isRoundTrip() ||
          trainrunSection.areTravelTimesEqual()
        ) {
          return true;
        }
        if (editorView.isFilterShowNonStopTimeEnabled()) {
          return false;
        }
        return (
          !trainrunSection.getTrainrun().selected() &&
          TrainrunSectionsView.isBothSideNonStop(trainrunSection)
        );
      case TrainrunSectionText.TrainrunSectionName:
        {
          if (!editorView.isFilterTrainrunNameEnabled()) {
            return true;
          }
          const srcNode = TrainrunSectionsView.getNode(trainrunSection, true);
          const trgNode = TrainrunSectionsView.getNode(trainrunSection, false);
          if (
            !editorView.checkFilterNonStopNode(srcNode) ||
            !editorView.checkFilterNonStopNode(trgNode)
          ) {
            const transSrc = srcNode.getTransition(trainrunSection.getId());
            const transTrg = trgNode.getTransition(trainrunSection.getId());
            if (transSrc !== undefined && transTrg !== undefined) {
              if (transSrc.getIsNonStopTransit() && transTrg.getIsNonStopTransit()) {
                return true;
              }
            }
          }
        }
        return false;
      default:
        return false;
    }
  }

  setGroup(trainrunSectionGroup: d3.Selection<SVGGElement, undefined, Element, undefined>) {
    trainrunSectionGroup.attr("class", "TrainrunSectionsView");
    this.trainrunSectionGroup = trainrunSectionGroup
      .append(StaticDomTags.GROUP_SVG)
      .attr("class", "TrainrunSectionsEdgeGroup");
  }

  createTrainrunSectionTextBackgrounds(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    lineTextElement: TrainrunSectionText,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ) {
    const atSource =
      lineTextElement === TrainrunSectionText.SourceArrival ||
      lineTextElement === TrainrunSectionText.SourceDeparture;
    const isArrival =
      lineTextElement === TrainrunSectionText.SourceArrival ||
      lineTextElement === TrainrunSectionText.TargetArrival;

    const isOneWayText =
      lineTextElement === TrainrunSectionText.SourceDeparture ||
      lineTextElement === TrainrunSectionText.TargetArrival;

    groupEnter
      .filter((d: TrainrunSectionViewObject) => {
        const displayTextBackground = d.trainrunSection.getTrainrun().isRoundTrip() || isOneWayText;
        return (
          this.filterTrainrunsectionAtNode(d.trainrunSection, atSource) &&
          this.filterTimeTrainrunsectionNonStop(d.trainrunSection, atSource, isArrival) &&
          displayTextBackground
        );
      })
      .append(StaticDomTags.EDGE_LINE_TEXT_BACKGROUND_SVG)
      .attr(
        "class",
        (d: TrainrunSectionViewObject) =>
          StaticDomTags.EDGE_LINE_TEXT_BACKGROUND_CLASS +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            d.trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrun().getId(),
      )
      .attr(StaticDomTags.EDGE_LINE_TEXT_INDEX, lineTextElement)
      .attr(
        "x",
        (d: TrainrunSectionViewObject) =>
          d.trainrunSection.getTextPositionX(lineTextElement) -
          TrainrunSectionsView.getTrainrunSectionValueTextWidth(
            d.trainrunSection,
            lineTextElement,
          ) /
            2,
      )
      .attr(
        "y",
        (d: TrainrunSectionViewObject) =>
          d.trainrunSection.getTextPositionY(lineTextElement) -
          TRAINRUN_SECTION_TEXT_AREA_HEIGHT / 2,
      )
      .attr("width", (d: TrainrunSectionViewObject) => {
        return TrainrunSectionsView.getTrainrunSectionValueTextWidth(
          d.trainrunSection,
          lineTextElement,
        );
      })
      .attr("height", TRAINRUN_SECTION_TEXT_AREA_HEIGHT)
      .attr("ry", NODE_ROUND_EDGE_SIZE)
      .classed(TrainrunSectionText[lineTextElement], true)
      .classed(StaticDomTags.TAG_HIDDEN, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getHiddenTagForTime(
          this.editorView,
          d.trainrunSection,
          lineTextElement,
        ),
      );
  }

  translateAndRotateArrow(
    trainrunSection: TrainrunSection,
    arrowLocation: "BEGINNING" | "ENDING",
    arrowType: "DIRECTION" | "SYMMETRY",
  ) {
    const positions = trainrunSection.getPath();
    const isTargetRightOrBottom = TrainrunsectionHelper.isTargetRightOrBottom(trainrunSection);

    // Use the first segment of the section to determine the direction
    const xDiff = positions[1].getX() - positions[0].getX();
    const yDiff = positions[1].getY() - positions[0].getY();

    // Compute angle
    let angle: number;
    if (xDiff === 0) {
      angle = yDiff > 0 && isTargetRightOrBottom ? 90 : -90;
    } else {
      angle = xDiff > 0 && isTargetRightOrBottom ? 0 : 180;
    }

    // Set arrow offset values : positions[1] and positions[2] are
    // the 2 intermediate points where the sections change direction
    let arrowOffset: [number, number];
    if (isTargetRightOrBottom) {
      arrowOffset = arrowType === "DIRECTION" ? [-44, 20] : [-32, 32];
    } else {
      arrowOffset = arrowType === "DIRECTION" ? [44, -20] : [32, -32];
    }
    let x, y: number;
    if (arrowLocation === "BEGINNING") {
      x = positions[1].getX() + (xDiff === 0 ? 0 : arrowOffset[0]);
      y = positions[1].getY() + (xDiff === 0 ? arrowOffset[0] : 0);
    } else {
      x = positions[2].getX() + (xDiff === 0 ? 0 : arrowOffset[1]);
      y = positions[2].getY() + (xDiff === 0 ? arrowOffset[1] : 0);
    }

    return `translate(${x},${y}) rotate(${angle})`;
  }

  /**
   * Creates direction arrow SVG elements for train run sections within the provided D3 selection.
   * Appends arrows for both the beginning and ending of each train run section, applying appropriate
   * attributes, classes, and event handlers based on the train run's state and configuration.
   *
   * @param groupLinesEnter - The D3 selection to which the arrow SVG elements will be appended.
   * @param selectedTrainrun - The currently selected train run, used for styling and event logic.
   * @param connectedTrainIds - An object or collection representing train runs connected to the current section.
   * @param enableEvents - Optional flag to enable or disable mouse event handlers on the arrows. Defaults to true.
   */
  createDirectionArrows(
    groupLinesEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    enableEvents = true,
  ) {
    (["BEGINNING", "ENDING"] as const).forEach((arrowLocation) => {
      groupLinesEnter
        .filter((d: TrainrunSectionViewObject) => !d.trainrunSection.getTrainrun().isRoundTrip())
        .append(StaticDomTags.EDGE_LINE_ARROW_SVG)
        .attr("d", "M-4,-5L2,0L-4,5Z")
        .attr("transform", (d: TrainrunSectionViewObject) =>
          this.translateAndRotateArrow(d.trainrunSection, arrowLocation, "DIRECTION"),
        )
        .attr(
          "class",
          (d: TrainrunSectionViewObject) =>
            StaticDomTags.EDGE_LINE_ARROW_CLASS +
            TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
              d.trainrunSection,
              selectedTrainrun,
              connectedTrainIds,
            ),
        )
        .classed(
          StaticDomTags.TAG_HIDDEN,
          (d: TrainrunSectionViewObject) =>
            (!this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled() &&
              (!this.editorView.isFilterDirectionArrowsEnabled() ||
                !this.filterTrainrunsectionAtNode(
                  d.trainrunSection,
                  arrowLocation === "BEGINNING",
                ))) ||
            !this.editorView.isNodeVisible(
              TrainrunSectionsView.getNode(d.trainrunSection, arrowLocation === "BEGINNING"),
            ),
        )
        .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
        .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
          d.trainrunSection.getTrainrun().getId(),
        )
        .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
          TrainrunSectionsView.isSectionSelected(d.trainrunSection),
        )
        .classed(StaticDomTags.TAG_LINE_ARROW_EDITOR, true)
        .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
          TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
        )
        .classed(StaticDomTags.TAG_EVENT_DISABLED, !enableEvents)
        .on("mouseup", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          this.onTrainrunDirectionArrowMouseUp(event, d.trainrunSection);
        })
        .on("mouseover", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          this.onTrainrunSectionMouseoverPath(event, d.trainrunSection);
        })
        .on("mouseout", (_, d: TrainrunSectionViewObject) => {
          this.onTrainrunSectionMouseoutPath(d.trainrunSection);
        });
    });
  }

  createAsymmetryArrows(
    groupLinesEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    enableEvents = true,
  ) {
    (["BEGINNING", "ENDING"] as const).forEach((arrowLocation) => {
      groupLinesEnter
        .filter((d: TrainrunSectionViewObject) => {
          if (!d.trainrunSection.getTrainrun().isRoundTrip()) {
            return false;
          }
          return arrowLocation === "BEGINNING"
            ? !d.trainrunSection.isSourceSymmetricOrTimesSymmetric()
            : !d.trainrunSection.isTargetSymmetricOrTimesSymmetric();
        })
        .append(StaticDomTags.EDGE_LINE_ARROW_SVG)
        .attr("d", "M-1,-6 V0 H-8 L1,6 V0 H8 Z")
        .attr("transform", (d: TrainrunSectionViewObject) =>
          this.translateAndRotateArrow(d.trainrunSection, arrowLocation, "SYMMETRY"),
        )
        .attr(
          "class",
          (d: TrainrunSectionViewObject) =>
            StaticDomTags.EDGE_LINE_ARROW_CLASS +
            TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
              d.trainrunSection,
              selectedTrainrun,
              connectedTrainIds,
            ),
        )
        .classed(
          StaticDomTags.TAG_HIDDEN,
          (d: TrainrunSectionViewObject) =>
            // Hide arrow
            // - if asymmetry arrows are filtered out or
            // - if the node on this side is filtered out
            // - if the node on this side is non-stop
            !this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled() &&
            (!this.editorView.isFilterAsymmetryArrowsEnabled() ||
              !this.filterTrainrunsectionAtNode(d.trainrunSection, arrowLocation === "BEGINNING") ||
              TrainrunSectionsView.getNode(
                d.trainrunSection,
                arrowLocation === "BEGINNING",
              ).isNonStop(d.trainrunSection)),
        )
        .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
        .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
          d.trainrunSection.getTrainrun().getId(),
        )
        .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
          d.trainrunSection.getTrainrun().selected(),
        )
        .classed(StaticDomTags.TAG_LINE_ARROW_EDITOR, true)
        .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
          TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
        )
        .classed(StaticDomTags.TAG_EVENT_DISABLED, !enableEvents)
        .on("mouseup", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          this.onTrainrunAsymmetryArrowMouseUp(event, d.trainrunSection);
        })
        .on("mouseover", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          this.onTrainrunSectionMouseoverPath(event, d.trainrunSection);
        })
        .on("mouseout", (_, d: TrainrunSectionViewObject) => {
          this.onTrainrunSectionMouseoutPath(d.trainrunSection);
        });
    });
  }

  createTrainrunSection(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    classRef: string,
    levelFreqFilter: LinePatternRefs[],
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    enableEvents = true,
  ) {
    const trainrunSectionElements = groupEnter
      .filter((d: TrainrunSectionViewObject) =>
        levelFreqFilter.includes(d.trainrunSection.getFrequencyLinePatternRef()),
      )
      .append(StaticDomTags.EDGE_LINE_SVG)
      .attr(
        "class",
        (d: TrainrunSectionViewObject) =>
          StaticDomTags.EDGE_LINE_CLASS +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            d.trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrun().getId(),
      )
      .attr("d", (d: TrainrunSectionViewObject) =>
        D3Utils.getPathAsSVGString(this.transformPath(d.trainrunSection)),
      )
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .classed(StaticDomTags.TAG_EVENT_DISABLED, !enableEvents)
      .classed(classRef, true);

    if (!this.editorView.isElementDragging()) {
      trainrunSectionElements
        .on("mouseup", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          if (enableEvents) {
            this.onTrainrunSectionMouseUp(event, d.trainrunSection);
          }
        })
        .on("mouseover", (event: MouseEvent, d: TrainrunSectionViewObject) => {
          if (enableEvents) {
            this.onTrainrunSectionMouseoverPath(event, d.trainrunSection);
          }
        })
        .on("mouseout", (_, d: TrainrunSectionViewObject) => {
          if (enableEvents) {
            this.onTrainrunSectionMouseoutPath(d.trainrunSection);
          }
        });
    }
  }

  createTrainrunsectionSemicircleAtNode(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    atSource: boolean,
  ) {
    groupEnter
      .filter((d: TrainrunSectionViewObject) =>
        this.filterTrainrunsectionAtNode(d.trainrunSection, atSource),
      )
      .filter((d: TrainrunSectionViewObject) => {
        const trans = TrainrunSectionsView.getNode(d.trainrunSection, atSource).getTransition(
          d.trainrunSection.getId(),
        );
        if (trans === undefined) {
          return true;
        }
        return !trans.getIsNonStopTransit();
      })
      .append(StaticDomTags.EDGE_LINE_STOP_ICON_SVG)
      .attr(
        "class",
        (d: TrainrunSectionViewObject) =>
          StaticDomTags.EDGE_LINE_STOP_ICON_CLASS +
          " " +
          StaticDomTags.TAG_FILL +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            d.trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrunId(),
      )
      .attr("d", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.createSemicircle(
          d.trainrunSection,
          TrainrunSectionsView.getPosition(d.trainrunSection, atSource),
        ),
      )
      .attr(
        "transform",
        (d: TrainrunSectionViewObject) =>
          "translate(" +
          TrainrunSectionsView.getPosition(d.trainrunSection, atSource).getX() +
          "," +
          TrainrunSectionsView.getPosition(d.trainrunSection, atSource).getY() +
          ")",
      )
      .attr(StaticDomTags.EDGE_NODE_ID, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getNode(d.trainrunSection, atSource).getId(),
      )
      .classed(StaticDomTags.EDGE_IS_TARGET, !atSource)
      .classed(StaticDomTags.TAG_HIDDEN, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getNode(d.trainrunSection, atSource).isNonStop(d.trainrunSection),
      )
      .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      );
  }

  createTrainrunsectionSemicircles(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ) {
    if (this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      return;
    }
    if (this.editorView.isFilterArrivalDepartureTimeEnabled()) {
      return;
    }
    this.createTrainrunsectionSemicircleAtNode(
      groupEnter,
      selectedTrainrun,
      connectedTrainIds,
      false,
    );
    this.createTrainrunsectionSemicircleAtNode(
      groupEnter,
      selectedTrainrun,
      connectedTrainIds,
      true,
    );
  }

  createPinOnTrainrunsection(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    atSource: boolean,
  ) {
    if (!this.editorView.trainrunSectionPreviewLineView.getVariantIsWritable()) {
      return;
    }
    groupEnter
      .append(StaticDomTags.EDGE_LINE_PIN_SVG)
      .attr("class", StaticDomTags.EDGE_LINE_PIN_CLASS)
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrunId(),
      )
      .attr("cx", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getPosition(d.trainrunSection, atSource).getX(),
      )
      .attr("cy", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getPosition(d.trainrunSection, atSource).getY(),
      )
      .attr("r", DEFAULT_PIN_RADIUS)
      .attr(StaticDomTags.EDGE_NODE_ID, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getNode(d.trainrunSection, atSource).getId(),
      )
      .classed(
        StaticDomTags.TAG_HIDDEN,
        (d: TrainrunSectionViewObject) =>
          !this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled() &&
          !this.editorView.checkFilterNonStopNode(
            TrainrunSectionsView.getNode(d.trainrunSection, atSource),
          ),
      )
      .classed(
        StaticDomTags.TAG_EVENT_DISABLED,
        (d: TrainrunSectionViewObject) =>
          !this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled() &&
          !this.editorView.checkFilterNonStopNode(
            TrainrunSectionsView.getNode(d.trainrunSection, atSource),
          ),
      )
      .classed(atSource ? StaticDomTags.EDGE_IS_SOURCE : StaticDomTags.EDGE_IS_TARGET, true)
      .classed(StaticDomTags.EDGE_IS_END_NODE, (d: TrainrunSectionViewObject) => {
        let node = d.trainrunSection.getTargetNode();
        if (atSource) {
          node = d.trainrunSection.getSourceNode();
        }
        const port = node.getPortOfTrainrunSection(d.trainrunSection.getId());
        const trans = node.getTransitionFromPortId(port.getId());
        return trans === undefined;
      })
      .classed(StaticDomTags.EDGE_IS_NOT_END_NODE, (d: TrainrunSectionViewObject) => {
        let node = d.trainrunSection.getTargetNode();
        if (atSource) {
          node = d.trainrunSection.getSourceNode();
        }
        const port = node.getPortOfTrainrunSection(d.trainrunSection.getId());
        const trans = node.getTransitionFromPortId(port.getId());
        return trans !== undefined;
      })

      .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrun().selected(),
      )
      .on("mouseover", (event: MouseEvent, d: TrainrunSectionViewObject) => {
        d3.select(D3Utils.getMouseEventCurrentTarget(event)).attr("r", 11);
        this.onTrainrunSectionMouseoverPin(
          event,
          TrainrunSectionsView.getNode(d.trainrunSection, atSource),
        );
      })
      .on("mouseout", (event: MouseEvent, d: TrainrunSectionViewObject) => {
        d3.select(D3Utils.getMouseEventCurrentTarget(event)).attr("r", DEFAULT_PIN_RADIUS);
        this.onTrainrunSectionMouseoutPin(event, d.trainrunSection, atSource);
      })
      .on("mousedown", (event: MouseEvent) => event.stopPropagation())
      .on("mousemove", (event: MouseEvent) => event.stopPropagation())
      .on("mouseup", (event: MouseEvent, d: TrainrunSectionViewObject) =>
        this.onTrainrunSectionMouseupPin(event, d.trainrunSection, atSource),
      );
  }

  private createInternTrainrunSectionElementFilteringWarningElements(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    textElement: TrainrunSectionText,
    enableEvents = true,
    hasWarning = true,
  ) {
    const isDefaultText =
      textElement === TrainrunSectionText.TrainrunSectionName ||
      textElement === TrainrunSectionText.TrainrunSectionTravelTime ||
      textElement === TrainrunSectionText.TrainrunSectionBackwardTravelTime;
    const atSource =
      textElement === TrainrunSectionText.SourceArrival ||
      textElement === TrainrunSectionText.SourceDeparture;
    const isArrival =
      textElement === TrainrunSectionText.SourceArrival ||
      textElement === TrainrunSectionText.TargetArrival;

    const isOneWayText =
      textElement === TrainrunSectionText.SourceDeparture ||
      textElement === TrainrunSectionText.TargetArrival;

    const renderingObjects = groupEnter
      .filter((d: TrainrunSectionViewObject) => {
        const displayTextElement =
          d.trainrunSection.getTrainrun().isRoundTrip() || isDefaultText || isOneWayText;

        return (
          this.filterTrainrunsectionAtNode(d.trainrunSection, atSource) &&
          this.filterTimeTrainrunsectionNonStop(d.trainrunSection, atSource, isArrival) &&
          TrainrunSectionsView.hasWarning(d.trainrunSection, textElement) === hasWarning &&
          displayTextElement
        );
      })
      .append(StaticDomTags.EDGE_LINE_TEXT_SVG)
      .attr("class", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getTrainrunSectionTimeElementClass(
          d.trainrunSection,
          textElement,
          selectedTrainrun,
          connectedTrainIds,
        ),
      )
      .attr("data-testid", StaticDomTags.EDGE_LINE_TEXT_CLASS)
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrunId(),
      )
      .attr(StaticDomTags.EDGE_LINE_TEXT_INDEX, textElement)
      .attr("x", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getPositionX(d.trainrunSection, textElement),
      )
      .attr("y", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getPositionY(d.trainrunSection, textElement),
      )
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_WARNING, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.hasWarning(d.trainrunSection, textElement),
      )
      .classed(StaticDomTags.TAG_HIDDEN, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getHiddenTagForTime(this.editorView, d.trainrunSection, textElement),
      )
      .classed(StaticDomTags.TAG_EVENT_DISABLED, !enableEvents)
      .each((d, index, elements) =>
        this.renderTrainrunSectionLabel(elements[index], d, textElement),
      )
      .on("mouseover", (event: MouseEvent) => {
        if (enableEvents) {
          this.onTrainrunSectionTextMouseover(event);
        }
      })
      .on("mouseout", (event: MouseEvent) => {
        if (enableEvents) {
          this.onTrainrunSectionTextMouseout(event);
        }
      })
      .on("mouseup", (event: MouseEvent, d: TrainrunSectionViewObject) => {
        if (enableEvents) {
          this.onTrainrunSectionElementClicked(event, d.trainrunSection, textElement);
        }
      });

    if (hasWarning) {
      renderingObjects.append("svg:title").text((d: TrainrunSectionViewObject) => {
        const warning = TrainrunSectionsView.getWarning(d.trainrunSection, textElement);
        if (!warning) {
          return "";
        }
        return warning.title + ": " + warning.description;
      });
    }
  }

  createTrainrunSectionElement(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    textElement: TrainrunSectionText,
    enableEvents = true,
  ) {
    // pass(1) : render all elements without warnings
    this.createInternTrainrunSectionElementFilteringWarningElements(
      groupEnter,
      selectedTrainrun,
      connectedTrainIds,
      textElement,
      enableEvents,
      false,
    );
    // pass(2) : render all elements with warnings
    //           especially <svg:title>warning_msg</svg:title>
    this.createInternTrainrunSectionElementFilteringWarningElements(
      groupEnter,
      selectedTrainrun,
      connectedTrainIds,
      textElement,
      enableEvents,
      true,
    );
  }

  createTrainrunSectionGotoInfoElement(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    atSource: boolean,
  ) {
    const textElement = TrainrunSectionText.TrainrunSectionName;
    groupEnter
      .filter((d: TrainrunSectionViewObject) =>
        this.filterTrainrunsectionAtNode(d.trainrunSection, atSource),
      )
      .append(StaticDomTags.EDGE_LINE_TEXT_SVG)
      .attr("class", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getTrainrunSectionTimeElementClass(
          d.trainrunSection,
          textElement,
          selectedTrainrun,
          connectedTrainIds,
        ),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (d: TrainrunSectionViewObject) =>
        d.trainrunSection.getTrainrunId(),
      )
      .attr(StaticDomTags.EDGE_LINE_TEXT_INDEX, textElement)
      .attr("x", 0)
      .attr("y", 0)
      .attr("transform", (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue(
          d.trainrunSection,
          atSource,
        ),
      )
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_WARNING, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.hasWarning(d.trainrunSection, textElement),
      )
      .classed(StaticDomTags.TAG_EVENT_DISABLED, true)
      .classed(StaticDomTags.TAG_START_TEXT_ANCHOR, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.enforceStartTextAnchor(d.trainrunSection, atSource),
      )
      .text((d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.getTrainrunSectionNextAndDestinationNodeToShow(
          d.trainrunSection,
          this.editorView,
          atSource,
        ),
      );
  }

  createNumberOfStopsTextElement(
    groupEnter: d3.Selection<SVGGElement, undefined, Element, undefined>,
    trainrunSection: TrainrunSection,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    numberOfStops: number,
    labelLayout?: TrainrunSectionLabelLayout,
  ) {
    groupEnter
      .append(StaticDomTags.EDGE_LINE_TEXT_SVG)
      .attr(
        "class",
        StaticDomTags.EDGE_LINE_TEXT_CLASS +
          " " +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ) +
          " " +
          TrainrunSectionText[TrainrunSectionText.TrainrunSectionNumberOfStops],
      )
      .attr(StaticDomTags.EDGE_ID, trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, trainrunSection.getTrainrunId())
      .attr(StaticDomTags.EDGE_LINE_TEXT_INDEX, TrainrunSectionText.TrainrunSectionNumberOfStops)
      .attr("numberOfStops", numberOfStops)
      .attr("x", 0.0)
      .attr("y", 0.0)
      .attr(
        "transform",
        labelLayout?.transform ??
          TrainrunSectionsView.translateAndRotateText(
            trainrunSection,
            TrainrunSectionText.TrainrunSectionNumberOfStops,
            this.editorView.getActiveSectionRenderingStyle(),
          ),
      )
      .style("text-anchor", labelLayout?.textAnchor ?? null)
      .text(numberOfStops)
      .classed(
        StaticDomTags.TAG_MUTED,
        TrainrunSectionsView.isMuted(trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_SELECTED, TrainrunSectionsView.isSectionSelected(trainrunSection))
      .on("mouseup", (event: MouseEvent, t: TrainrunSectionViewObject) =>
        this.onIntermediateStopMouseUp(event, t.trainrunSection),
      );
  }

  createIntermediateStops(
    groupEnter: d3.Selection<SVGGElement, undefined, Element, undefined>,
    trainrunSection: TrainrunSection,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    style: SectionRenderingStyle = DEFAULT_SECTION_RENDERING_STYLE,
    stopLabelLayout?: TrainrunSectionLabelLayout,
  ) {
    const numberOfStops = trainrunSection.getNumberOfStops();
    const [s1, t1] = TrainrunSectionsView.getMainSegmentPointsForStyle(trainrunSection, style);

    const segment = Vec2D.sub(t1, s1);
    const segmentLength = Vec2D.norm(segment);
    const direction = segmentLength === 0 ? Vec2D.getEastVec2D() : Vec2D.normalize(segment);
    const maxNumberOfStops = Math.min(SHOW_MAX_SINGLE_TRAINRUN_SECTIONS_STOPS, segmentLength / 20);
    const maxWidth = 16 * (2.5 * SHOW_MAX_SINGLE_TRAINRUN_SECTIONS_STOPS);
    // Single markers must remain distinct, including on short main segments.
    const minWidth = TRAINRUN_SECTION_STOP_RADIUS * 3 * (numberOfStops + 1);
    const width = Math.min(maxWidth, Math.max(segmentLength, minWidth));
    const lineOrientationVector = Vec2D.scale(direction, width);
    const midpoint = Vec2D.scale(Vec2D.add(s1, t1), 0.5);
    const startPosition = Vec2D.sub(midpoint, Vec2D.scale(lineOrientationVector, 0.5));

    if (numberOfStops <= maxNumberOfStops) {
      for (let stopIndex = 0; stopIndex < numberOfStops; stopIndex++) {
        this.createSingleStopElement(
          startPosition,
          lineOrientationVector,
          stopIndex,
          numberOfStops,
          groupEnter,
          selectedTrainrun,
          connectedTrainIds,
          numberOfStops,
          false,
        );
      }
    } else {
      // collapsed view
      this.createSingleStopElement(
        startPosition,
        lineOrientationVector,
        0,
        1,
        groupEnter,
        selectedTrainrun,
        connectedTrainIds,
        numberOfStops,
        true,
      );
      this.createNumberOfStopsTextElement(
        groupEnter,
        trainrunSection,
        selectedTrainrun,
        connectedTrainIds,
        numberOfStops,
        stopLabelLayout,
      );
    }
  }

  createAllIntermediateStops(
    groupEnter: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
  ) {
    groupEnter.each((t: TrainrunSectionViewObject, i, a) => {
      const grp = d3
        .select<SVGGElement, undefined>(a[i])
        .append(StaticDomTags.EDGE_LINE_STOPS_GROUP_SVG)
        .attr("class", StaticDomTags.EDGE_LINE_STOPS_GROUP_CLASS)
        .attr(
          "transform",
          TrainrunSectionsView.getIntermediateStopsTransform(
            t.corridorLayout?.intermediateStopsOffset,
          ),
        );
      this.createIntermediateStops(
        grp,
        t.trainrunSection,
        selectedTrainrun,
        connectedTrainIds,
        this.editorView.getActiveSectionRenderingStyle(),
        t.corridorLayout?.labels[TrainrunSectionText.TrainrunSectionNumberOfStops],
      );
    });
  }

  filterTrainrunSectionToDisplay(trainrunSection: TrainrunSection) {
    return this.editorView.filterTrainrunsection(trainrunSection);
  }

  createViewTrainrunSectionDataObjects(
    editorView: EditorView,
    inputTrainrunSections: TrainrunSection[],
  ): TrainrunSectionViewObject[] {
    return inputTrainrunSections.map(
      (section) => new TrainrunSectionViewObject(editorView, section),
    );
  }

  private createCorridorSection(viewObject: TrainrunSectionViewObject): CorridorSection {
    const section = viewObject.trainrunSection;
    const {points, direction, reversed} = this.getCorridorGeometry(section);
    const {labels, visibleForward, visibleBackward} = this.createCorridorLabels(viewObject);
    const leftTime = this.getLeftCorridorTime(
      viewObject,
      labels,
      reversed,
      visibleForward,
      visibleBackward,
    );
    return {
      viewObject,
      labels,
      points,
      direction,
      normal: Vec2D.rot90(direction),
      rotation: (Math.atan2(direction.getY(), direction.getX()) * 180) / Math.PI,
      midpoint: Vec2D.scale(Vec2D.add(points[0], points[1]), 0.5),
      hasVisibleTime: visibleForward || visibleBackward,
      reversed,
      leftTime,
    };
  }

  private getCorridorGeometry(section: TrainrunSection): {
    points: Vec2D[];
    direction: Vec2D;
    reversed: boolean;
  } {
    // The main segment is the reference line for corridor label placement.
    const points = TrainrunSectionsView.getMainSegmentPointsForStyle(
      section,
      this.editorView.getActiveSectionRenderingStyle(),
    );
    const segment = Vec2D.sub(points[1], points[0]);
    let direction = Vec2D.norm(segment) === 0 ? Vec2D.getEastVec2D() : Vec2D.normalize(segment);
    if (direction.getX() < 0 || (direction.getX() === 0 && direction.getY() > 0)) {
      direction = Vec2D.scale(direction, -1);
    }
    return {
      points,
      direction,
      reversed: direction.getX() * segment.getX() + direction.getY() * segment.getY() < 0,
    };
  }

  private createCorridorLabels(viewObject: TrainrunSectionViewObject): {
    labels: TrainrunSectionLabelLayoutMap;
    visibleForward: boolean;
    visibleBackward: boolean;
  } {
    const section = viewObject.trainrunSection;
    const forward = TrainrunSectionText.TrainrunSectionTravelTime;
    const backward = TrainrunSectionText.TrainrunSectionBackwardTravelTime;
    const visibleForward = !TrainrunSectionsView.getHiddenTagForTime(
      this.editorView,
      section,
      forward,
    );
    const visibleBackward = !TrainrunSectionsView.getHiddenTagForTime(
      this.editorView,
      section,
      backward,
    );
    const labels = this.createCorridorLabelLayouts(section);
    return {labels, visibleForward, visibleBackward};
  }

  private createCorridorLabelLayouts(section: TrainrunSection): TrainrunSectionLabelLayoutMap {
    // The layout follows the discussion in the linked issue comment:
    // https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1384#issuecomment-7391655359
    const labels: TrainrunSectionLabelLayoutMap = {};
    CORRIDOR_LAYOUT_DEPENDENT_LABEL_ELEMENTS.forEach((element) => {
      labels[element] = {
        transform: "",
        textAnchor: "start",
        text:
          element === TrainrunSectionText.TrainrunSectionNumberOfStops
            ? String(section.getNumberOfStops())
            : this.getTrainrunSectionLabelText(section, element),
        htmlStyle: TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(section, element),
      };
    });
    return labels;
  }

  private getTrainrunSectionLabelText(
    section: TrainrunSection,
    element: TrainrunSectionText,
  ): string {
    return String(
      TrainrunSectionsView.getTrainrunSectionValueToShow(section, element, this.editorView) ?? "",
    );
  }

  private getLeftCorridorTime(
    viewObject: TrainrunSectionViewObject,
    labels: TrainrunSectionLabelLayoutMap,
    reversed: boolean,
    visibleForward: boolean,
    visibleBackward: boolean,
  ): TrainrunSectionText | undefined {
    const forward = TrainrunSectionText.TrainrunSectionTravelTime;
    const backward = TrainrunSectionText.TrainrunSectionBackwardTravelTime;
    if (!visibleForward || !visibleBackward || !labels[forward]!.text || !labels[backward]!.text) {
      return undefined;
    }
    const leftTime = reversed ? forward : backward;
    this.reorderNonStopTimeIfNeeded(viewObject, labels, leftTime);
    return leftTime;
  }

  private reorderNonStopTimeIfNeeded(
    viewObject: TrainrunSectionViewObject,
    labels: TrainrunSectionLabelLayoutMap,
    leftTime: TrainrunSectionText,
  ): void {
    const formattedText = TrainrunSectionsView.getFormattedDisplayText(
      viewObject.trainrunSection,
      leftTime,
    );
    if (formattedText !== undefined) return;
    const label = labels[leftTime]!;
    label.text = label.text.replace(/^(.+?) (\(.+\))$/, "$2 $1");
  }

  private prepareCorridorLayout(viewObjects: TrainrunSectionViewObject[]) {
    const members = viewObjects
      .filter((d) => this.filterOutAllTrainrunSectionWithHiddenNodeConnection(d.trainrunSection))
      .map((d) => this.createCorridorSection(d));
    const results = this.corridorLayout.apply(members, this.editorView.getActiveTrafficSideType());
    results.forEach(({viewObject, corridorLayout}) => {
      viewObject.corridorLayout = corridorLayout;
    });
  }

  private getLabelWidth(label: TrainrunSectionLabelLayout, element: TrainrunSectionText): number {
    // Estimate widths from characters to avoid synchronous SVG geometry measurements during layout.
    const defaultFontSize =
      element === TrainrunSectionText.TrainrunSectionNumberOfStops
        ? DEFAULT_TRAINRUN_SECTION_STOP_LABEL_FONT_SIZE
        : DEFAULT_TRAINRUN_SECTION_LABEL_FONT_SIZE;
    const estimatedEmWidth = Array.from(label.text).reduce(
      (width, character) => width + TrainrunSectionsView.getGlyphWidthFactor(character),
      0,
    );
    return estimatedEmWidth * defaultFontSize * 1.08;
  }

  private static getGlyphWidthFactor(character: string): number {
    if (/\d/.test(character)) return 0.58;
    if (/\s/.test(character)) return 0.32;
    if (/[()[\]{}]/.test(character)) return 0.36;
    if (/[:.,;'"′’]/.test(character)) return 0.3;
    if (/[ilI|]/.test(character)) return 0.3;
    if (/[mwMW]/.test(character)) return 0.78;
    if (/[A-Z]/.test(character)) return 0.65;
    return 0.52;
  }

  private renderTrainrunSectionLabel(
    element: SVGTextElement,
    viewObject: TrainrunSectionViewObject,
    textElement: TrainrunSectionText,
  ) {
    this.applyTrainrunSectionLabelAttributes(element, viewObject, textElement);
    this.updateTrainrunSectionLabelText(element, viewObject, textElement);
  }

  private applyTrainrunSectionLabelAttributes(
    element: SVGTextElement,
    viewObject: TrainrunSectionViewObject,
    textElement: TrainrunSectionText,
  ): void {
    const section = viewObject.trainrunSection;
    const layout = viewObject.corridorLayout?.labels[textElement];
    const text = d3
      .select(element)
      .datum(viewObject)
      .attr(
        layout === undefined
          ? TrainrunSectionsView.getAdditionPositioningAttr(textElement)
          : "transform",
        layout?.transform ??
          TrainrunSectionsView.getAdditionPositioningValue(
            section,
            textElement,
            this.editorView.getActiveSectionRenderingStyle(),
          ),
      )
      .attr(
        "style",
        layout?.htmlStyle ??
          TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(section, textElement) ??
          null,
      );
    if (layout !== undefined) text.style("text-anchor", layout.textAnchor);
  }

  private updateTrainrunSectionLabelText(
    element: SVGTextElement,
    viewObject: TrainrunSectionViewObject,
    textElement: TrainrunSectionText,
  ): void {
    const layoutText = viewObject.corridorLayout?.labels[textElement]?.text;
    // Preserve warning titles when updating the text.
    const content =
      element.firstChild?.nodeType === 3
        ? element.firstChild
        : element.insertBefore(document.createTextNode(""), element.firstChild);
    content.nodeValue =
      layoutText ?? this.getTrainrunSectionLabelText(viewObject.trainrunSection, textElement);
  }

  private updateTrainrunSectionLabels(
    group: d3.Selection<SVGElement, TrainrunSectionViewObject, SVGGElement, undefined>,
  ) {
    group.each((current, index, roots) => {
      const root = d3.select(roots[index]);
      this.updateCorridorLabelElements(root, current);
      this.updateIntermediateStopsTransform(root, current);
    });
  }

  private updateCorridorLabelElements(
    root: d3.Selection<SVGElement, unknown, null, undefined>,
    current: TrainrunSectionViewObject,
  ): void {
    CORRIDOR_LAYOUT_DEPENDENT_LABEL_ELEMENTS.forEach((element) => {
      const layout = current.corridorLayout?.labels[element];
      if (layout === undefined) return;
      root
        .selectAll<SVGTextElement, TrainrunSectionViewObject>(
          `text.${TrainrunSectionText[element]}`,
        )
        .each((previous, index, elements) => {
          if (this.hasUnchangedCorridorLabel(previous, layout, element)) return;
          this.renderTrainrunSectionLabel(elements[index], current, element);
        });
    });
  }

  private hasUnchangedCorridorLabel(
    previous: TrainrunSectionViewObject,
    layout: TrainrunSectionLabelLayout,
    element: TrainrunSectionText,
  ): boolean {
    const old = previous.corridorLayout?.labels[element];
    return (
      old?.transform === layout.transform &&
      old.textAnchor === layout.textAnchor &&
      old.text === layout.text &&
      old.htmlStyle === layout.htmlStyle
    );
  }

  private updateIntermediateStopsTransform(
    root: d3.Selection<SVGElement, unknown, null, undefined>,
    current: TrainrunSectionViewObject,
  ): void {
    root
      .selectAll<SVGGElement, TrainrunSectionViewObject>(
        StaticDomTags.EDGE_LINE_STOPS_GROUP_DOM_REF,
      )
      .filter((previous) => {
        const previousOffset = previous.corridorLayout?.intermediateStopsOffset;
        const currentOffset = current.corridorLayout?.intermediateStopsOffset;
        if (previousOffset === undefined || currentOffset === undefined) {
          return previousOffset !== currentOffset;
        }
        return !Vec2D.equal(previousOffset, currentOffset);
      })
      .datum(current)
      .attr(
        "transform",
        TrainrunSectionsView.getIntermediateStopsTransform(
          current.corridorLayout?.intermediateStopsOffset,
        ),
      );
  }

  private static getIntermediateStopsTransform(offset?: Vec2D): string | null {
    return offset === undefined ? null : `translate(${offset.getX()},${offset.getY()})`;
  }

  displayTrainrunSection(trainrunSections: TrainrunSection[]) {
    const selectedTrainrun: Trainrun = this.editorView.getSelectedTrainrun();
    let connectedTrainIds: number[] = [];
    if (selectedTrainrun !== null) {
      connectedTrainIds = this.editorView.getConnectedTrainrunIds(selectedTrainrun);
    }
    // Node sizes depend on the displayed node names
    trainrunSections.forEach((trainrunSection) => trainrunSection.routeEdgeAndPlaceText());

    const viewObjects = this.createViewTrainrunSectionDataObjects(
      this.editorView,
      trainrunSections.filter(this.filterTrainrunSectionToDisplay, this),
    );
    this.prepareCorridorLayout(viewObjects);
    const visibleViewObjects = viewObjects.filter(({trainrunSection}) =>
      this.editorView.doCullCheckPositionsInViewport(trainrunSection.getPath()),
    );

    const group = this.trainrunSectionGroup
      .selectAll<SVGElement, TrainrunSectionViewObject>(StaticDomTags.EDGE_ROOT_CONTAINER_DOM_REF)
      .data(visibleViewObjects, (d: TrainrunSectionViewObject) => d.key);
    this.updateTrainrunSectionLabels(group);

    const edgeRootContainerEnter = group
      .enter()
      .append(StaticDomTags.EDGE_SVG)
      .attr("class", StaticDomTags.EDGE_ROOT_CONTAINER)
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .classed(StaticDomTags.TAG_MUTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(d.trainrunSection, selectedTrainrun, connectedTrainIds),
      );

    const groupLines = edgeRootContainerEnter
      .append(StaticDomTags.EDGE_SVG)
      .attr("class", StaticDomTags.EDGE_CLASS + " Lines")
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr("data-testid", `${StaticDomTags.EDGE_CLASS}-lines`);

    const groupLabels = edgeRootContainerEnter
      .append(StaticDomTags.EDGE_SVG)
      .attr("class", StaticDomTags.EDGE_CLASS + " Labels")
      .classed(StaticDomTags.TAG_SELECTED, (d: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(d.trainrunSection),
      )
      .attr(StaticDomTags.EDGE_ID, (d: TrainrunSectionViewObject) => d.trainrunSection.getId())
      .attr("data-testid", `${StaticDomTags.EDGE_CLASS}-labels`);

    // Default case: Render default trainrunSection
    this.defaultTrainrunSectionsRendering(
      groupLines,
      selectedTrainrun,
      connectedTrainIds,
      groupLabels,
    );

    // Special case : render all trainrunsection which have one node filtered (hidden)
    this.oneNodeHiddenTrainrunSectionsRendering(
      groupLines,
      selectedTrainrun,
      connectedTrainIds,
      groupLabels,
    );

    group.exit().remove();

    D3Utils.bringTrainrunSectionToFront();
  }

  onTrainrunSectionTextMouseover(event: MouseEvent) {
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      const domObj = D3Utils.getMouseEventCurrentTarget(event);
      d3.select(domObj).classed(StaticDomTags.TAG_HOVER, true);
    }
  }

  onIntermediateStopMouseOut(event: MouseEvent) {
    event.stopPropagation();
    if (event.buttons === 0) {
      const domObj = D3Utils.getMouseEventCurrentTarget(event);
      d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
    }
  }

  onIntermediateStopMouseOver(event: MouseEvent) {
    event.stopPropagation();
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, true);
  }

  onIntermediateStopMouseDown(
    event: MouseEvent,
    trainrunSection: TrainrunSection,
    stopIndex: number,
  ) {
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      event.stopPropagation();
      return;
    }

    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    if (!d3.select(domObj).classed(StaticDomTags.TAG_SELECTED)) {
      d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
      return;
    }
    this.editorView.trainrunSectionPreviewLineView.startDragIntermediateStop(
      new DragIntermediateStopInfo(trainrunSection, stopIndex, domObj),
    );

    this.editorView.trainrunSectionPreviewLineView.updatePreviewLine(event);
  }

  onIntermediateStopMouseUp(event: MouseEvent, trainrunSection: TrainrunSection) {
    event.stopPropagation();
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      this.handleMultiNodeMovingTrainrunSectionMouseUp(event, trainrunSection);
      return;
    }
    D3Utils.removeGrayout(trainrunSection);
    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
    this.editorView.setTrainrunAsSelected(trainrunSection.getTrainrun());
  }

  onTrainrunSectionTextMouseout(event: MouseEvent) {
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
  }

  onTrainrunSectionElementClicked(
    event: MouseEvent,
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ) {
    event.stopPropagation();

    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      this.handleMultiNodeMovingTrainrunSectionMouseUp(event, trainrunSection);
      return;
    }

    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    const rect: DOMRect = d3.select(domObj).node().getBoundingClientRect();
    const clickPosition = new Vec2D(rect.x + rect.width / 2, rect.y + rect.height / 2);

    if (this.editorView.editorMode === EditorMode.Analytics) {
      this.onTrainrunSectionElementClickedAnalytics(trainrunSection, textElement);
      return;
    }
    this.onTrainrunSectionElementClickedNetzgrafikEditing(
      trainrunSection,
      textElement,
      clickPosition,
    );
  }

  onTrainrunDirectionArrowMouseUp(event: MouseEvent, trainrunSection: TrainrunSection) {
    event.stopPropagation();
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      this.handleMultiNodeMovingTrainrunSectionMouseUp(event, trainrunSection);
      return;
    }
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    const rect: DOMRect = d3.select(domObj).node().getBoundingClientRect();
    const clickPosition = new Vec2D(rect.x + rect.width / 2, rect.y + rect.height / 2);

    if (this.editorView.editorMode === EditorMode.Analytics) {
      return;
    }
    this.editorView.showTrainrunOneWayInformation(trainrunSection, clickPosition);
  }

  onTrainrunAsymmetryArrowMouseUp(event: MouseEvent, trainrunSection: TrainrunSection) {
    event.stopPropagation();
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    const rect: DOMRect = d3.select(domObj).node().getBoundingClientRect();
    const clickPosition = new Vec2D(rect.x + rect.width / 2, rect.y + rect.height / 2);

    if (this.editorView.editorMode === EditorMode.Analytics) {
      return;
    }
    this.editorView.showTrainrunSectionInformation(trainrunSection, clickPosition);
  }

  handleMultiNodeMovingTrainrunSectionMouseUp(event: MouseEvent, trainrunSection: TrainrunSection) {
    if (event.button === 2 || (event.shiftKey && event.button === 0)) {
      // Right mouse button released → do not deselect,
      // otherwise multi‑selection will not work correctly.
      this.editorView.onEndMultiSelect();
      return;
    }
    this.editorView.unselectTrainrunSection(trainrunSection.getId());
    D3Utils.unhoverTrainrunSection(trainrunSection);
  }

  handleDefaultTrainrunSectionMouseUp(trainrunSection: TrainrunSection) {
    const ts = this.editorView.getSelectedTrainrun();
    if (ts === null) {
      D3Utils.enableFastRenderingUpdate();
      this.editorView.setTrainrunAsSelected(trainrunSection.getTrainrun());
      D3Utils.disableFastRenderingUpdate();
      return;
    }
    if (ts.getId() !== trainrunSection.getTrainrunId()) {
      D3Utils.enableFastRenderingUpdate();
      this.editorView.setTrainrunAsSelected(trainrunSection.getTrainrun());
      D3Utils.disableFastRenderingUpdate();
      const param: InformSelectedTrainrunClick = {
        trainrunSectionId: trainrunSection.getId(),
        open: false,
      };
      this.editorView.clickSelectedTrainrunSection(param);
      return;
    }
    const param: InformSelectedTrainrunClick = {
      trainrunSectionId: trainrunSection.getId(),
      open: true,
    };
    this.editorView.clickSelectedTrainrunSection(param);
  }

  onTrainrunSectionMouseUp(event: MouseEvent, trainrunSection: TrainrunSection) {
    event.stopPropagation();
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      this.handleMultiNodeMovingTrainrunSectionMouseUp(event, trainrunSection);
      return;
    }
    this.handleDefaultTrainrunSectionMouseUp(trainrunSection);
  }

  onTrainrunSectionMouseoverPath(event: MouseEvent, trainrunSection: TrainrunSection) {
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      D3Utils.hoverTrainrunSection(
        trainrunSection,
        this.editorView.getSelectedTrainrun() !== null,
        D3Utils.getMouseEventCurrentTarget(event),
      );
    }
  }

  onTrainrunSectionMouseoutPath(trainrunSection: TrainrunSection) {
    D3Utils.unhoverTrainrunSection(trainrunSection);
  }

  onTrainrunSectionMouseoverPin(event: MouseEvent, node: Node) {
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      this.editorView.nodesView.unhoverNode(event, node);
    } else {
      this.editorView.nodesView.hoverNode(event, node);
    }
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, true);
  }

  onTrainrunSectionMouseoutPin(
    event: MouseEvent,
    trainrunSection: TrainrunSection,
    atSource: boolean,
  ) {
    const domObj = D3Utils.getMouseEventCurrentTarget(event);
    d3.select(domObj).classed(StaticDomTags.TAG_HOVER, false);
    if (this.editorView.trainrunSectionPreviewLineView.getMode() !== PreviewLineMode.NotDragging) {
      return;
    }
    if (event.buttons === 0) {
      return;
    }
    const obj = d3
      .selectAll<SVGElement, TrainrunSectionViewObject>(
        StaticDomTags.EDGE_LINE_PIN_DOM_REF +
          "." +
          (atSource ? StaticDomTags.EDGE_IS_TARGET : StaticDomTags.EDGE_IS_SOURCE),
      )
      .filter(
        (d: TrainrunSectionViewObject) => d.trainrunSection.getId() === trainrunSection.getId(),
      );
    const startAT: Vec2D = new Vec2D(+obj.attr("cx"), +obj.attr("cy"));
    this.editorView.trainrunSectionPreviewLineView.setExistingTrainrunSection(trainrunSection);
    D3Utils.doGrayout(trainrunSection);
    this.editorView.trainrunSectionPreviewLineView.startPreviewLineAtPosition(
      TrainrunSectionsView.getNode(trainrunSection, !atSource),
      startAT,
    );

    const hasTrans =
      TrainrunSectionsView.getNode(trainrunSection, atSource).getTransition(
        trainrunSection.getId(),
      ) !== undefined;

    this.editorView.trainrunSectionPreviewLineView.updatePreviewLineCombineTrainruns(
      event,
      hasTrans,
    );

    d3.selectAll(StaticDomTags.CONNECTION_LINE_PIN_DOM_REF).classed(
      StaticDomTags.CONNECTION_TAG_ONGOING_DRAGGING,
      true,
    );
  }

  onTrainrunSectionMouseupPin(
    event: MouseEvent,
    trainrunSection: TrainrunSection,
    atSource: boolean,
  ) {
    if (this.editorView.editorMode === EditorMode.MultiNodeMoving) {
      this.handleMultiNodeMovingTrainrunSectionMouseUp(event, trainrunSection);
      return;
    }
    d3.selectAll(StaticDomTags.CONNECTION_LINE_PIN_DOM_REF).classed(
      StaticDomTags.CONNECTION_TAG_ONGOING_DRAGGING,
      false,
    );
    this.createNewTrainrunSectionAfterPinDropped(
      event,
      TrainrunSectionsView.getNode(trainrunSection, atSource),
      trainrunSection,
    );
    this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
  }

  private onTrainrunSectionElementClickedAnalytics(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
  ) {
    let node: Node;
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
        node = trainrunSection.getSourceNode();
        break;
      case TrainrunSectionText.TargetDeparture:
        node = trainrunSection.getTargetNode();
        break;
    }
    this.editorView.unselectAllNodes();
    this.editorView.calculateShortestDistanceNodesFromStartingTrainrunSection(
      trainrunSection.getId(),
      node.getId(),
    );
  }

  private onTrainrunSectionElementClickedNetzgrafikEditing(
    trainrunSection: TrainrunSection,
    textElement: TrainrunSectionText,
    clickPos: Vec2D,
  ) {
    switch (textElement) {
      case TrainrunSectionText.SourceDeparture:
      case TrainrunSectionText.SourceArrival:
      case TrainrunSectionText.TargetDeparture:
      case TrainrunSectionText.TargetArrival:
      case TrainrunSectionText.TrainrunSectionTravelTime:
      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
      case TrainrunSectionText.TrainrunSectionNumberOfStops:
        this.editorView.showTrainrunSectionInformation(trainrunSection, clickPos, textElement);
        break;
      case TrainrunSectionText.TrainrunSectionName:
        this.editorView.showTrainrunInformation(trainrunSection, clickPos);
        break;
    }
  }

  private filterTimeTrainrunsectionNonStop(
    trainrunSection: TrainrunSection,
    atSource: boolean,
    isArrival: boolean,
  ): boolean {
    if (!isArrival) {
      return true;
    }
    if (atSource) {
      return !trainrunSection.getSourceNode().isNonStop(trainrunSection);
    }
    return !trainrunSection.getTargetNode().isNonStop(trainrunSection);
  }

  private filterTrainrunsectionAtNode(
    trainrunSection: TrainrunSection,
    atSource: boolean,
  ): boolean {
    if (this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      return true;
    }
    return this.editorView.checkFilterNode(TrainrunSectionsView.getNode(trainrunSection, atSource));
  }

  private transformPathAddExtraElementForPortAlignmentBottom(
    node: Node,
    ts: TrainrunSection,
    element: Vec2D,
    transformedPath: Vec2D[],
  ): Vec2D[] {
    const port = node.getPortOfTrainrunSection(ts.getId());
    if (port === undefined) {
      return transformedPath;
    }
    if (port.getPositionAlignment() === PortAlignment.Bottom) {
      const v = element.copy();
      v.setY(v.getY() - node.getNodeTextAreaHeight() - NODE_EDGE_WIDTH);
      transformedPath.push(v);
    }
    return transformedPath;
  }

  private transformPathIfSourceNodeFilteredDueNonStopNodesFiltering(
    ts: TrainrunSection,
    transformedPath: Vec2D[],
  ): Vec2D[] {
    const srcNode = ts.getSourceNode();
    const path: Vec2D[] = Object.assign([], ts.getPath());

    if (!this.editorView.checkFilterNonStopNode(srcNode)) {
      const element = path[0].copy();
      transformedPath = transformedPath.reverse();
      transformedPath = this.transformPathAddExtraElementForPortAlignmentBottom(
        srcNode,
        ts,
        element,
        transformedPath,
      );
      transformedPath = transformedPath.reverse();

      const transitionObject = new TransitionViewObject(
        this.editorView,
        srcNode.getTransition(ts.getId()),
      );
      if (transitionObject !== undefined) {
        const tPath = Object.assign([], transitionObject.path);
        const n0 = Vec2D.norm(Vec2D.sub(element, tPath[0]));
        const n1 = Vec2D.norm(Vec2D.sub(element, tPath[3]));
        if (n0 <= n1) {
          transformedPath = transformedPath.reverse();
          // tPath.forEach(v => transformedPath.push(v));
          transformedPath.push(tPath[0]);
          transformedPath.push(tPath[1]);
          transformedPath.push(Vec2D.scale(Vec2D.add(tPath[1], tPath[2]), 0.5));
          transformedPath = transformedPath.reverse();
        } else {
          transformedPath = transformedPath.reverse();
          //tPath.reverse().forEach(v => transformedPath.push(v));
          transformedPath.push(tPath[3]);
          transformedPath.push(tPath[2]);
          transformedPath.push(Vec2D.scale(Vec2D.add(tPath[2], tPath[1]), 0.5));
          transformedPath = transformedPath.reverse();
        }
      }
    }
    return transformedPath;
  }

  private transformPathIfTargetNodeFilteredDueNonStopNodesFiltering(
    ts: TrainrunSection,
    transformedPath: Vec2D[],
  ): Vec2D[] {
    const trgNode = ts.getTargetNode();
    const path: Vec2D[] = Object.assign([], ts.getPath());

    if (!this.editorView.checkFilterNonStopNode(trgNode)) {
      const element = path[3].copy();
      transformedPath = this.transformPathAddExtraElementForPortAlignmentBottom(
        trgNode,
        ts,
        element,
        transformedPath,
      );

      const transitionObject = new TransitionViewObject(
        this.editorView,
        trgNode.getTransition(ts.getId()),
      );
      if (transitionObject !== undefined) {
        const tPath = Object.assign([], transitionObject.path);
        const n0 = Vec2D.norm(Vec2D.sub(element, tPath[0]));
        const n1 = Vec2D.norm(Vec2D.sub(element, tPath[3]));
        if (n0 <= n1) {
          // tPath.forEach(v => transformedPath.push(v));
          transformedPath.push(tPath[0]);
          transformedPath.push(tPath[1]);
          transformedPath.push(Vec2D.scale(Vec2D.add(tPath[1], tPath[2]), 0.5));
        } else {
          // tPath.reverse().forEach(v => transformedPath.push(v));
          transformedPath.push(tPath[3]);
          transformedPath.push(tPath[2]);
          transformedPath.push(Vec2D.scale(Vec2D.add(tPath[2], tPath[1]), 0.5));
        }
      }
    }
    return transformedPath;
  }

  private transformPath(ts: TrainrunSection): Vec2D[] {
    const srcNode = ts.getSourceNode();
    const trgNode = ts.getTargetNode();
    let notFilteringSourceNode = this.editorView.checkFilterNode(srcNode);
    let notFilteringTargetNode = this.editorView.checkFilterNode(trgNode);
    if (this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      notFilteringSourceNode = true;
      notFilteringTargetNode = true;
    }

    const path = ts.getPath();
    const useOrthogonal =
      this.editorView.getActiveSectionRenderingStyle() === "orthogonal" &&
      notFilteringSourceNode &&
      notFilteringTargetNode;

    let retPath: Vec2D[] = [];
    if (notFilteringSourceNode) {
      retPath.push(path[0].copy());
      retPath.push(path[1].copy());
    }
    if (useOrthogonal) {
      retPath.push(...OrthogonalTrainrunSectionRouter.getCorners(ts));
    }
    if (notFilteringTargetNode) {
      retPath.push(path[2].copy());
      retPath.push(path[3].copy());
    }

    if (!this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      if (ts.getSourceNode().isNonStopNode()) {
        retPath = this.transformPathIfSourceNodeFilteredDueNonStopNodesFiltering(ts, retPath);
      }
      if (ts.getTargetNode().isNonStopNode()) {
        retPath = this.transformPathIfTargetNodeFilteredDueNonStopNodesFiltering(ts, retPath);
      }
    }

    return retPath;
  }

  private filterOutAllTrainrunSectionWithHiddenNodeConnection(
    trainrunSection: TrainrunSection,
  ): boolean {
    if (this.editorView.isTemporaryDisableFilteringOfItemsInViewEnabled()) {
      return true;
    }
    const filterSourceNode = this.editorView.checkFilterNode(trainrunSection.getSourceNode());
    const filterTargetNode = this.editorView.checkFilterNode(trainrunSection.getTargetNode());
    return filterSourceNode && filterTargetNode;
  }

  private oneNodeHiddenTrainrunSectionsRendering(
    inGroupLines: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    inGroupLabels: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
  ) {
    const groupLines = inGroupLines.filter(
      (d: TrainrunSectionViewObject) =>
        !this.filterOutAllTrainrunSectionWithHiddenNodeConnection(d.trainrunSection),
    );

    this.make4LayerTrainrunSectionLines(groupLines, selectedTrainrun, connectedTrainIds, false);

    if (!this.editorView.isElementDragging()) {
      this.createDirectionArrows(groupLines, selectedTrainrun, connectedTrainIds, false);
      this.createAsymmetryArrows(groupLines, selectedTrainrun, connectedTrainIds, false);

      const groupLabels = inGroupLabels.filter(
        (d: TrainrunSectionViewObject) =>
          !this.filterOutAllTrainrunSectionWithHiddenNodeConnection(d.trainrunSection),
      );

      if (this.editorView.getLevelOfDetail() === LevelOfDetail.FULL) {
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.SourceArrival,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.SourceDeparture,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.TargetArrival,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.TargetDeparture,
          selectedTrainrun,
          connectedTrainIds,
        );
      }

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3
      ) {
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.SourceArrival,
          false,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.SourceDeparture,
          false,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TargetArrival,
          false,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TargetDeparture,
          false,
        );
      }

      this.createTrainrunSectionGotoInfoElement(
        groupLabels,
        selectedTrainrun,
        connectedTrainIds,
        true,
      );
      this.createTrainrunSectionGotoInfoElement(
        groupLabels,
        selectedTrainrun,
        connectedTrainIds,
        false,
      );

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3 ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL2
      ) {
        this.createTrainrunsectionSemicircles(
          // LevelOfDetail.LEVEL2
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
        );
      }
    }
  }

  private defaultTrainrunSectionsRendering(
    inGroupLines: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    inGroupLabels: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
  ) {
    const groupLines = inGroupLines.filter((d: TrainrunSectionViewObject) =>
      this.filterOutAllTrainrunSectionWithHiddenNodeConnection(d.trainrunSection),
    );

    this.make4LayerTrainrunSectionLines(groupLines, selectedTrainrun, connectedTrainIds, true);

    if (!this.editorView.isElementDragging()) {
      this.createDirectionArrows(groupLines, selectedTrainrun, connectedTrainIds, true);
      this.createAsymmetryArrows(groupLines, selectedTrainrun, connectedTrainIds, true);

      const groupLabels = inGroupLabels.filter((d: TrainrunSectionViewObject) =>
        this.filterOutAllTrainrunSectionWithHiddenNodeConnection(d.trainrunSection),
      );

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3 ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL2
      ) {
        this.createPinOnTrainrunsection(
          // LevelOfDetail.LEVEL2
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          true,
        );
        this.createPinOnTrainrunsection(
          // LevelOfDetail.LEVEL2
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          false,
        );
      }

      if (this.editorView.getLevelOfDetail() === LevelOfDetail.FULL) {
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.SourceArrival,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.SourceDeparture,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.TargetArrival,
          selectedTrainrun,
          connectedTrainIds,
        );
        this.createTrainrunSectionTextBackgrounds(
          // LevelOfDetail.FULL
          groupLabels,
          TrainrunSectionText.TargetDeparture,
          selectedTrainrun,
          connectedTrainIds,
        );
      }

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3
      ) {
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.SourceArrival,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.SourceDeparture,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TargetArrival,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TargetDeparture,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TrainrunSectionTravelTime,
        );
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TrainrunSectionBackwardTravelTime,
        );
      }

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3 ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL2
      ) {
        this.createTrainrunSectionElement(
          // LevelOfDetail.LEVEL2
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
          TrainrunSectionText.TrainrunSectionName,
          true,
        );

        this.createTrainrunsectionSemicircles(
          // LevelOfDetail.LEVEL2
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
        );
      }

      if (
        this.editorView.getLevelOfDetail() === LevelOfDetail.FULL ||
        this.editorView.getLevelOfDetail() === LevelOfDetail.LEVEL3
      ) {
        this.createAllIntermediateStops(
          // LevelOfDetail.LEVEL3
          groupLabels,
          selectedTrainrun,
          connectedTrainIds,
        );
      }
    }
  }

  make4LayerTrainrunSectionLines(
    groupLines: d3.Selection<SVGGElement, TrainrunSectionViewObject, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    enableEvents: boolean,
  ) {
    this.createTrainrunSection(
      groupLines,
      StaticDomTags.EDGE_LINE_LAYER_0,
      Object.values(LinePatternRefs), // used for selection snapping
      selectedTrainrun,
      connectedTrainIds,
      enableEvents,
    );
    this.createTrainrunSection(
      groupLines,
      StaticDomTags.EDGE_LINE_LAYER_1,
      [
        LinePatternRefs.Freq120,
        LinePatternRefs.Freq60,
        LinePatternRefs.Freq20,
        LinePatternRefs.Freq15,
      ],
      selectedTrainrun,
      connectedTrainIds,
      enableEvents,
    );
    this.createTrainrunSection(
      groupLines,
      StaticDomTags.EDGE_LINE_LAYER_2,
      [LinePatternRefs.Freq30, LinePatternRefs.Freq20, LinePatternRefs.Freq15],
      selectedTrainrun,
      connectedTrainIds,
      enableEvents,
    );
    this.createTrainrunSection(
      groupLines,
      StaticDomTags.EDGE_LINE_LAYER_3,
      [LinePatternRefs.Freq30, LinePatternRefs.Freq20, LinePatternRefs.Freq15],
      selectedTrainrun,
      connectedTrainIds,
      enableEvents,
    );
  }

  private createSingleStopElement(
    startPosition: Vec2D,
    lineOrientationVector: Vec2D,
    stopIndex: number,
    drawNumberOfStops: number,
    groupEnter: d3.Selection<SVGGElement, undefined, Element, undefined>,
    selectedTrainrun: Trainrun,
    connectedTrainIds: number[],
    numberOfStops: number,
    collapsedStops: boolean,
  ) {
    const position = Vec2D.add(
      startPosition,
      Vec2D.scale(lineOrientationVector, (stopIndex + 1.0) / (drawNumberOfStops + 1.0)),
    );
    groupEnter
      .append(StaticDomTags.EDGE_LINE_STOPS_SVG)
      .attr(
        "class",
        (t: TrainrunSectionViewObject) =>
          StaticDomTags.EDGE_LINE_STOPS_CLASS +
          TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
            t.trainrunSection,
            selectedTrainrun,
            connectedTrainIds,
          ),
      )
      .attr(StaticDomTags.EDGE_ID, (t: TrainrunSectionViewObject) => t.trainrunSection.getId())
      .attr(StaticDomTags.EDGE_LINE_LINE_ID, (t: TrainrunSectionViewObject) =>
        t.trainrunSection.getTrainrun().getId(),
      )
      .attr("cx", position.getX())
      .attr("cy", position.getY())
      .attr("r", TRAINRUN_SECTION_STOP_RADIUS)
      .attr(StaticDomTags.EDGE_LINE_STOPS_INDEX, stopIndex)
      .attr("numberOfStops", numberOfStops)
      .classed(StaticDomTags.TAG_MUTED, (t: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isMuted(t.trainrunSection, selectedTrainrun, connectedTrainIds),
      )
      .classed(StaticDomTags.TAG_SELECTED, (t: TrainrunSectionViewObject) =>
        TrainrunSectionsView.isSectionSelected(t.trainrunSection),
      )
      .classed(StaticDomTags.EDGE_LINE_STOPS_FILL, !collapsedStops)
      .on("mouseover", (event: MouseEvent, t: TrainrunSectionViewObject) => {
        if (TrainrunSectionsView.isSectionSelected(t.trainrunSection)) {
          d3.select(D3Utils.getMouseEventCurrentTarget(event)).attr("r", PIN_RADIUS_HOVER);
        }
        this.onIntermediateStopMouseOver(event);
      })
      .on("mouseout", (event: MouseEvent) => {
        d3.select(D3Utils.getMouseEventCurrentTarget(event)).attr(
          "r",
          TRAINRUN_SECTION_STOP_RADIUS,
        );
        this.onIntermediateStopMouseOut(event);
      })
      .on("mousedown", (event: MouseEvent, t: TrainrunSectionViewObject) =>
        this.onIntermediateStopMouseDown(event, t.trainrunSection, stopIndex),
      )
      .on("mouseup", (event: MouseEvent, t: TrainrunSectionViewObject) =>
        this.onIntermediateStopMouseUp(event, t.trainrunSection),
      );
  }

  private createNewTrainrunSectionAfterPinDropped(
    event: MouseEvent,
    endNode: Node,
    trainrunSection: TrainrunSection,
  ) {
    if (this.editorView.trainrunSectionPreviewLineView.getMode() === PreviewLineMode.NotDragging) {
      return;
    }

    if (endNode === null) {
      this.editorView.deleteTrainrunSection(trainrunSection);
      this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
      return;
    }

    const startNode = this.editorView.trainrunSectionPreviewLineView.getStartNode();
    if (startNode === endNode) {
      this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
      return;
    }

    event.stopPropagation();
    const trainrunSectionFrom =
      this.editorView.trainrunSectionPreviewLineView.getExistingTrainrunSection();
    if (trainrunSectionFrom !== null) {
      if (trainrunSectionFrom.getTrainrunId() !== trainrunSection.getTrainrunId()) {
        const canCombine = this.editorView.trainrunSectionPreviewLineView.canCombineTwoTrainruns();
        this.editorView.trainrunSectionPreviewLineView.stopPreviewLine();
        if (event.ctrlKey && canCombine) {
          const n: Node = endNode;
          this.editorView.combineTwoTrainruns(
            endNode,
            n.getPortOfTrainrunSection(trainrunSectionFrom.getId()),
            n.getPortOfTrainrunSection(trainrunSection.getId()),
          );
          return;
        }
        this.editorView.addConnectionToNode(endNode, trainrunSectionFrom, trainrunSection);
        this.editorView.setTrainrunSectionAsSelected(trainrunSectionFrom);
        return;
      }
    }
    this.editorView.nodesView.createNewTrainrunSection(startNode, endNode);
    this.editorView.setTrainrunSectionAsSelected(trainrunSectionFrom);
  }
}
