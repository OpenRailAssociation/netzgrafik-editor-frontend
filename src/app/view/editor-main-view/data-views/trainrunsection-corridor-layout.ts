import type {TrafficSide} from "../../../data-structures/business.data.structures";
import {TrainrunSectionText} from "../../../data-structures/technical.data.structures";
import type {TrainrunSection} from "../../../models/trainrunsection.model";
import * as d3 from "d3";
import {Vec2D} from "../../../utils/vec2D";
import {
  RASTERING_BASIC_GRID_SIZE,
  SHOW_MAX_SINGLE_TRAINRUN_SECTIONS_STOPS,
} from "../../rastering/definitions";
import type {
  TrainrunSectionCorridorLayoutData,
  TrainrunSectionLabelLayoutMap,
  TrainrunSectionLabelLayout,
  TrainrunSectionViewObject,
} from "./trainrunSectionViewObject";

export const CORRIDOR_LAYOUT_DEPENDENT_LABEL_ELEMENTS = [
  TrainrunSectionText.TrainrunSectionName,
  TrainrunSectionText.TrainrunSectionTravelTime,
  TrainrunSectionText.TrainrunSectionBackwardTravelTime,
  TrainrunSectionText.TrainrunSectionNumberOfStops,
] as const;

type CorridorLabelElement = (typeof CORRIDOR_LAYOUT_DEPENDENT_LABEL_ELEMENTS)[number];

export interface CorridorSection {
  viewObject: TrainrunSectionViewObject;
  labels: TrainrunSectionLabelLayoutMap;
  points: Vec2D[];
  direction: Vec2D;
  normal: Vec2D;
  rotation: number;
  midpoint: Vec2D;
  hasVisibleTime: boolean;
  reversed: boolean;
  leftTime?: TrainrunSectionText;
}

export interface CorridorSectionLayoutResult {
  viewObject: TrainrunSectionViewObject;
  corridorLayout: TrainrunSectionCorridorLayoutData;
}

interface CorridorColumns {
  axis: Vec2D;
  center: number;
  leftWidth: number;
  stopGap: number;
  hasTwoColumns: boolean;
  sharedColumns: boolean;
}

interface LabelPosition {
  column: number;
  distance: number;
  textAnchor: TrainrunSectionLabelLayout["textAnchor"];
  parentOffset?: Vec2D;
}

const LABEL_DISTANCE = 12;
const TIME_COLUMN_GAP = 9;
const STOP_COLUMN_PADDING = 2;
const MIN_STOP_GAP = RASTERING_BASIC_GRID_SIZE / 2;
const MIN_CORRIDOR_PROJECTION = 0.000001;
const CORRIDOR_COLUMN_GAP = RASTERING_BASIC_GRID_SIZE / 4;

export class TrainrunSectionCorridorLayout {
  constructor(
    private readonly measureLabelWidth: (
      label: TrainrunSectionLabelLayout,
      element: TrainrunSectionText,
    ) => number,
    private readonly getPositionX: (
      section: TrainrunSection,
      element: TrainrunSectionText,
    ) => number,
  ) {}

  apply(members: CorridorSection[], trafficSide: TrafficSide): CorridorSectionLayoutResult[] {
    const results: CorridorSectionLayoutResult[] = [];
    d3.group(members, (member) => this.getCorridorKey(member)).forEach((corridor) => {
      results.push(...this.layoutCorridor(corridor, trafficSide));
    });
    return results;
  }

  private getCorridorKey(member: CorridorSection): string {
    const section = member.viewObject.trainrunSection;
    if (!member.hasVisibleTime) return `hidden:${section.getId()}`;
    return [section.getSourceNode(), section.getTargetNode()]
      .map((node) => {
        const port = node.getPortOfTrainrunSection(section.getId());
        return `${node.getId()}:${port.getPositionAlignment()}`;
      })
      .sort()
      .join("|");
  }

  private layoutCorridor(
    corridor: CorridorSection[],
    trafficSide: TrafficSide,
  ): CorridorSectionLayoutResult[] {
    const columns = this.calculateColumns(corridor);
    return corridor.map((member) => ({
      viewObject: member.viewObject,
      corridorLayout: {
        labels: member.labels,
        intermediateStopsOffset: this.layoutSection(member, columns, trafficSide),
      },
    }));
  }

  private calculateColumns(corridor: CorridorSection[]): CorridorColumns {
    const hasTwoColumns = corridor.some(({leftTime}) => leftTime !== undefined);
    const sharedColumns = this.shouldShareColumns(corridor, hasTwoColumns);
    const axis = this.calculateCorridorAxis(corridor);
    const center = this.calculateCorridorCenter(axis, corridor);
    const {leftWidth, stopWidth} = this.measureColumnWidths(corridor, axis, hasTwoColumns);
    return {
      axis,
      center,
      leftWidth,
      stopGap: Math.max(MIN_STOP_GAP, stopWidth + STOP_COLUMN_PADDING),
      hasTwoColumns,
      sharedColumns,
    };
  }

  private shouldShareColumns(corridor: CorridorSection[], hasTwoColumns: boolean): boolean {
    return (
      corridor[0].hasVisibleTime &&
      (hasTwoColumns ||
        !corridor.some(
          ({viewObject: {trainrunSection: section}}) =>
            section.getTrainrun().isRoundTrip() && !section.areTravelTimesEqual(),
        ))
    );
  }

  private calculateCorridorCenter(axis: Vec2D, corridor: CorridorSection[]): number {
    const points = corridor.flatMap(({points: sectionPoints}) => sectionPoints);
    const coordinates = points.map((point) => this.project(axis, point));
    return (Math.min(...coordinates) + Math.max(...coordinates)) / 2;
  }

  private calculateCorridorAxis(corridor: CorridorSection[]): Vec2D {
    const angles = corridor
      .map(({direction}) => (Math.atan2(direction.getY(), direction.getX()) + Math.PI) % Math.PI)
      .sort((a, b) => a - b);
    // Directions are unoriented, so find the angular gap modulo pi.
    const gaps = d3.pairs([...angles, angles[0] + Math.PI]);
    const [start, end] = gaps[d3.maxIndex(gaps, ([a, b]) => b - a)];
    const angle = (((start + end) / 2 + Math.PI) % Math.PI) - Math.PI / 2;
    return new Vec2D(Math.cos(angle), Math.sin(angle));
  }

  private measureColumnWidths(
    corridor: CorridorSection[],
    axis: Vec2D,
    hasTwoColumns: boolean,
  ): {leftWidth: number; stopWidth: number} {
    let leftWidth = 0;
    let stopWidth = 0;
    const stopElement = TrainrunSectionText.TrainrunSectionNumberOfStops;
    corridor.forEach(({viewObject, labels, leftTime, direction}) => {
      const projection = Math.abs(this.project(axis, direction));
      if (leftTime !== undefined) {
        // Measure the width of the left time label, taking into account the projection along the corridor axis.
        leftWidth = Math.max(
          leftWidth,
          this.measureLabelWidth(labels[leftTime]!, leftTime) * projection,
        );
      }
      if (
        hasTwoColumns &&
        viewObject.trainrunSection.getNumberOfStops() > SHOW_MAX_SINGLE_TRAINRUN_SECTIONS_STOPS
      ) {
        stopWidth = Math.max(
          stopWidth,
          this.measureLabelWidth(labels[stopElement]!, stopElement) * projection,
        );
      }
    });
    return {leftWidth, stopWidth};
  }

  private layoutSection(
    member: CorridorSection,
    columns: CorridorColumns,
    trafficSide: TrafficSide,
  ): Vec2D {
    const stopPosition = this.getStopPosition(member, columns);
    this.layoutName(member, columns);
    this.layoutTimes(member, columns, trafficSide);
    this.positionLabel(member, columns, TrainrunSectionText.TrainrunSectionNumberOfStops, {
      column: stopPosition.column,
      distance: LABEL_DISTANCE,
      textAnchor: "middle",
      parentOffset: stopPosition.offset,
    });
    return stopPosition.offset;
  }

  private getStopPosition(
    member: CorridorSection,
    columns: CorridorColumns,
  ): {column: number; offset: Vec2D} {
    const projection = this.project(columns.axis, member.direction);
    const orientation = Math.sign(projection);
    const column = columns.center - orientation * (columns.hasTwoColumns ? columns.stopGap / 2 : 0);
    const canAlign = columns.sharedColumns && Math.abs(projection) > MIN_CORRIDOR_PROJECTION;
    const shift = canAlign
      ? (column - this.project(columns.axis, member.midpoint)) / projection
      : 0;
    return {column, offset: Vec2D.scale(member.direction, shift)};
  }

  private layoutName(member: CorridorSection, columns: CorridorColumns): void {
    const orientation = Math.sign(this.project(columns.axis, member.direction));
    this.positionLabel(member, columns, TrainrunSectionText.TrainrunSectionName, {
      column:
        columns.center -
        orientation * (columns.hasTwoColumns ? columns.stopGap : CORRIDOR_COLUMN_GAP),
      distance: this.getLabelDistance("leftHand"),
      textAnchor: "end",
    });
  }

  private layoutTimes(
    member: CorridorSection,
    columns: CorridorColumns,
    trafficSide: TrafficSide,
  ): void {
    const {leftTime, reversed, viewObject} = member;
    const section = viewObject.trainrunSection;
    const isAsymmetric = section.getTrainrun().isRoundTrip() && !section.areTravelTimesEqual();
    const timeElements = [
      TrainrunSectionText.TrainrunSectionTravelTime,
      TrainrunSectionText.TrainrunSectionBackwardTravelTime,
    ] as const;
    timeElements.forEach((element) => {
      const isLeftTime = element === leftTime;
      this.positionLabel(member, columns, element, {
        column: this.getTimeColumn(member, columns, isLeftTime),
        distance: this.getTimeDistance(
          element,
          isLeftTime,
          reversed,
          isAsymmetric,
          columns.hasTwoColumns,
          trafficSide,
        ),
        textAnchor: isLeftTime ? "end" : "start",
      });
    });
  }

  private getTimeColumn(
    member: CorridorSection,
    columns: CorridorColumns,
    isLeftTime: boolean,
  ): number {
    const orientation = Math.sign(this.project(columns.axis, member.direction));
    if (!columns.hasTwoColumns) {
      return columns.center + orientation * CORRIDOR_COLUMN_GAP;
    }
    return (
      columns.center +
      orientation * columns.leftWidth +
      (isLeftTime ? 0 : orientation * TIME_COLUMN_GAP)
    );
  }

  private getTimeDistance(
    element: TrainrunSectionText,
    isLeftTime: boolean,
    reversed: boolean,
    isAsymmetric: boolean,
    hasTwoColumns: boolean,
    trafficSide: TrafficSide,
  ): number {
    const positionTrafficSide = isAsymmetric ? trafficSide : "leftHand";
    if (hasTwoColumns) {
      return this.getLabelDistance(positionTrafficSide) * (isLeftTime ? -1 : 1);
    }
    let distance = this.getLabelDistance(positionTrafficSide);
    if (isAsymmetric && reversed) distance *= -1;
    if (element === TrainrunSectionText.TrainrunSectionBackwardTravelTime) distance *= -1;
    return distance;
  }

  private getLabelDistance(trafficSide: TrafficSide): number {
    return LABEL_DISTANCE * (trafficSide === "leftHand" ? -1 : 1);
  }

  private positionLabel(
    member: CorridorSection,
    columns: CorridorColumns,
    element: CorridorLabelElement,
    position: LabelPosition,
  ): void {
    const {viewObject, labels, midpoint, direction, normal, rotation} = member;
    const projection = this.project(columns.axis, direction);
    let point = Vec2D.add(midpoint, Vec2D.scale(normal, position.distance));
    if (columns.sharedColumns && Math.abs(projection) > MIN_CORRIDOR_PROJECTION) {
      const offset =
        (position.column - this.project(columns.axis, point)) / projection -
        this.getPositionX(viewObject.trainrunSection, element);
      point = Vec2D.add(point, Vec2D.scale(direction, offset));
    }
    if (position.parentOffset !== undefined) point = Vec2D.sub(point, position.parentOffset);
    const label = labels[element]!;
    label.transform = `translate(${point.getX()},${point.getY()}) rotate(${rotation}, 0,0) `;
    label.textAnchor = position.textAnchor;
  }

  private project(axis: Vec2D, point: Vec2D): number {
    return axis.getX() * point.getX() + axis.getY() * point.getY();
  }
}
