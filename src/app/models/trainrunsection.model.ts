import {LinePatternRefs, TrainrunSectionDto} from "../data-structures/business.data.structures";
import {TrainrunSectionTextPositions} from "../data-structures/technical.data.structures";
import {Node} from "./node.model";
import {Trainrun} from "./trainrun.model";
import {Vec2D} from "../utils/vec2D";
import {SimpleTrainrunSectionRouter} from "../services/util/trainrunsection.routing";
import {
  ColorRefType,
  PathDto,
  TimeLockDto,
  TrainrunSectionText,
  WarningDto,
} from "../data-structures/technical.data.structures";
import {TrainrunSectionValidator} from "../services/util/trainrunsection.validator";
import {formatDate} from "@angular/common";
import {TrainrunsectionHelper} from "../services/util/trainrunsection.helper";

const EMPTY_TEXT_POSITIONS: TrainrunSectionTextPositions = {
  [TrainrunSectionText.SourceArrival]: {x: 0, y: 0},
  [TrainrunSectionText.SourceDeparture]: {x: 0, y: 0},
  [TrainrunSectionText.TargetArrival]: {x: 0, y: 0},
  [TrainrunSectionText.TargetDeparture]: {x: 0, y: 0},
  [TrainrunSectionText.TrainrunSectionName]: {x: 0, y: 0},
  [TrainrunSectionText.TrainrunSectionTravelTime]: {x: 0, y: 0},
  [TrainrunSectionText.TrainrunSectionBackwardTravelTime]: {x: 0, y: 0},
  [TrainrunSectionText.TrainrunSectionNumberOfStops]: {x: 0, y: 0},
};

// --- Friend-Token / Object Capability Pattern ---
// Only TrainrunSectionService.updateTrainrunReference() should call setTrainrun().
// Importing this token signals intentional low-level access; prefer the service method.
export const _TRAINRUN_UPDATE_TOKEN: unique symbol = Symbol("TrainrunSectionUpdate");
type TrainrunSectionOptions = Omit<TrainrunSectionDto, "id"> &
  Partial<Pick<TrainrunSectionDto, "id">>;

export class TrainrunSection {
  private static currentId = 0;

  private id: number;

  private sourceNodeId: number;
  private sourcePortId: number;
  private targetNodeId: number;
  private targetPortId: number;

  private sourceSymmetry: boolean;
  private targetSymmetry: boolean;
  private sourceArrival: TimeLockDto;
  private sourceDeparture: TimeLockDto;
  private targetArrival: TimeLockDto;
  private targetDeparture: TimeLockDto;
  private travelTime: TimeLockDto;
  private backwardTravelTime: TimeLockDto;

  private numberOfStops: number;

  private trainrunId: number;
  private resourceId: number;
  private specificTrainrunSectionFrequencyId: number;
  private path: PathDto;
  private pathVec2D: Vec2D[];
  private routedPath: Vec2D[] | null = null;
  private routedMainSegment: [Vec2D, Vec2D] | null = null;
  private warnings: WarningDto[];

  private sourceNode: Node;
  private targetNode: Node;
  private trainrun: Trainrun;
  private isSelected: boolean;

  constructor(
    {
      id = TrainrunSection.incrementId(),
      sourceNodeId,
      sourcePortId,
      targetNodeId,
      targetPortId,
      sourceSymmetry = true, // older DTO files don't have this field
      targetSymmetry = true, // older DTO files don't have this field
      sourceDeparture,
      sourceArrival,
      targetDeparture,
      targetArrival,
      travelTime,
      backwardTravelTime = {...travelTime}, // older DTO files don't have this field
      numberOfStops,
      trainrunId,
      resourceId,
      specificTrainrunSectionFrequencyId,
      path = {
        path: [],
        textPositions: {...EMPTY_TEXT_POSITIONS},
      },
      warnings,
    }: TrainrunSectionOptions = {
      sourceNodeId: 0,
      sourcePortId: 0,
      targetNodeId: 0,
      targetPortId: 0,
      sourceSymmetry: true,
      targetSymmetry: true,
      sourceDeparture: {
        time: 0,
        consecutiveTime: 0,
        lock: false,
      },
      sourceArrival: {
        time: 0,
        consecutiveTime: 60,
        lock: false,
      },
      targetDeparture: {
        time: 59,
        consecutiveTime: 59,
        lock: false,
      },
      targetArrival: {
        time: 1,
        consecutiveTime: 1,
        lock: false,
      },
      travelTime: {
        time: 1,
        consecutiveTime: 1,
        lock: true,
      },
      backwardTravelTime: {
        time: 1,
        consecutiveTime: 1,
        lock: true,
      },
      trainrunId: 0,
      resourceId: 0,
      specificTrainrunSectionFrequencyId: null,
      numberOfStops: 0,
      path: {
        path: [],
        textPositions: {...EMPTY_TEXT_POSITIONS},
      },
      warnings: [],
    },
  ) {
    this.id = id;
    this.sourceNodeId = sourceNodeId;
    this.sourcePortId = sourcePortId;
    this.targetNodeId = targetNodeId;
    this.targetPortId = targetPortId;
    this.sourceSymmetry = sourceSymmetry;
    this.targetSymmetry = targetSymmetry;
    this.sourceDeparture = sourceDeparture;
    this.sourceArrival = sourceArrival;
    this.targetDeparture = targetDeparture;
    this.targetArrival = targetArrival;
    this.travelTime = travelTime;
    this.backwardTravelTime = backwardTravelTime;
    this.trainrunId = trainrunId;
    this.resourceId = resourceId;
    this.specificTrainrunSectionFrequencyId = specificTrainrunSectionFrequencyId;
    this.path = path;
    this.warnings = warnings;
    this.isSelected = false;
    this.numberOfStops = numberOfStops;

    this.convertPathToVec2D();

    if (TrainrunSection.currentId < this.id) {
      TrainrunSection.currentId = this.id;
    }
  }

  private static incrementId(): number {
    return ++TrainrunSection.currentId;
  }

  private static getDisplayTextWidth(time: TimeLockDto): number | undefined {
    if (!time.timeFormatter?.textWidth) {
      return undefined;
    }
    return time.timeFormatter.textWidth;
  }

  private static getDisplayHtmlStyle(time: TimeLockDto): string | undefined {
    if (!time.timeFormatter?.htmlStyle) {
      return undefined;
    }
    return time.timeFormatter.htmlStyle;
  }

  private static getDisplayColorRef(time: TimeLockDto): ColorRefType | undefined {
    if (!time.timeFormatter?.colorRef) {
      return undefined;
    }
    return time.timeFormatter.colorRef;
  }

  private static formatDisplayText(time: TimeLockDto, offset: number): string | undefined {
    if (!time?.timeFormatter?.stylePattern) {
      return undefined;
    }

    const consecutiveTimeDate = new Date(0);
    consecutiveTimeDate.setSeconds((time.consecutiveTime + offset) * 60);
    const timeDate = new Date(0);
    timeDate.setSeconds(((time.time + offset + 24 * 60) % 60) * 60);

    const patterns = {
      "{{consecutiveTime}}.format(HH:mm:ss)": formatDate(
        consecutiveTimeDate.toISOString(),
        "HH:mm:ss",
        "en-US",
        "UTC",
      ),
      "{{consecutiveTime}}.format(HH:mm)": formatDate(
        consecutiveTimeDate.toISOString(),
        "HH:mm",
        "en-US",
        "UTC",
      ),
      "{{consecutiveTime}}": "" + time.consecutiveTime,
      "{{time}}.format(HH:mm:ss)": formatDate(timeDate.toISOString(), "HH:mm:ss", "en-US", "UTC"),
      "{{time}}.format(HH:mm)": formatDate(timeDate.toISOString(), "HH:mm", "en-US", "UTC"),
      "{{time}}": "" + ((time.time + offset + 24 * 60) % 60),
    };

    let formattedText = time.timeFormatter.stylePattern;
    for (const [pattern, repl] of Object.entries(patterns)) {
      formattedText = formattedText.replace(pattern, repl);
    }

    return formattedText;
  }

  shiftAllTimes(translateMinutes: number, mirrorSourceDeparture: boolean) {
    this.sourceDeparture.time += translateMinutes;
    this.targetArrival.time += translateMinutes;
    this.sourceArrival.time += translateMinutes;
    this.targetDeparture.time += translateMinutes;

    this.sourceDeparture.time = this.sourceDeparture.time % 60;
    this.targetArrival.time = this.targetArrival.time % 60;
    this.sourceArrival.time = this.sourceArrival.time % 60;
    this.targetDeparture.time = this.targetDeparture.time % 60;

    if (mirrorSourceDeparture) {
      this.sourceArrival.time = (120 - this.sourceDeparture.time) % 60;
      this.targetDeparture.time = (120 - this.targetArrival.time) % 60;
    } else {
      this.sourceDeparture.time = (120 - this.sourceArrival.time) % 60;
      this.targetArrival.time = (120 - this.targetDeparture.time) % 60;
    }
  }

  setSourceAndTargetNodeReference(sourceNode: Node, targetNode: Node) {
    this.setSourceNode(sourceNode);
    this.setTargetNode(targetNode);
  }

  setTrainrun(trainrun: Trainrun, _token: typeof _TRAINRUN_UPDATE_TOKEN) {
    this.trainrun = trainrun;
    this.trainrunId = trainrun.getId();
  }

  setSourceSymmetry(sourceSymmetry: boolean) {
    this.sourceSymmetry = sourceSymmetry;
  }

  setTargetSymmetry(targetSymmetry: boolean) {
    this.targetSymmetry = targetSymmetry;
  }

  resetSymmetry() {
    this.sourceSymmetry = true;
    this.targetSymmetry = true;
  }

  setAsymmetry() {
    this.sourceSymmetry = false;
    this.targetSymmetry = false;
  }

  setSourceArrivalDto(sourceArrivalDto: TimeLockDto) {
    this.sourceArrival = sourceArrivalDto;
  }

  setTargetArrivalDto(targetArrivalDto: TimeLockDto) {
    this.targetArrival = targetArrivalDto;
  }

  setSourceDepartureDto(sourceDepartureDto: TimeLockDto) {
    this.sourceDeparture = sourceDepartureDto;
  }

  setTargetDepartureDto(targetDepartureDto: TimeLockDto) {
    this.targetDeparture = targetDepartureDto;
  }

  setTravelTimeDto(travelTimeDto: TimeLockDto) {
    this.travelTime = travelTimeDto;
  }

  setBackwardTravelTimeDto(backwardTravelTimeDto: TimeLockDto) {
    this.backwardTravelTime = backwardTravelTimeDto;
  }

  getSourceSymmetry(): boolean {
    return this.sourceSymmetry;
  }

  getTargetSymmetry(): boolean {
    return this.targetSymmetry;
  }

  isSymmetric(): boolean {
    return this.sourceSymmetry && this.targetSymmetry;
  }

  isSourceSymmetricOrTimesSymmetric(): boolean {
    return (
      this.sourceSymmetry ||
      TrainrunsectionHelper.getSymmetricTime(this.sourceDeparture.time) === this.sourceArrival.time
    );
  }

  isTargetSymmetricOrTimesSymmetric(): boolean {
    return (
      this.targetSymmetry ||
      TrainrunsectionHelper.getSymmetricTime(this.targetDeparture.time) === this.targetArrival.time
    );
  }

  areTravelTimesEqual(): boolean {
    // indirectly checks this.isSymmetric() as well, because if not symmetric, travel times must be different
    return this.travelTime.time === this.backwardTravelTime.time;
  }

  getSourceArrivalDto(): TimeLockDto {
    return this.sourceArrival;
  }

  getTargetArrivalDto(): TimeLockDto {
    return this.targetArrival;
  }

  getSourceDepartureDto(): TimeLockDto {
    return this.sourceDeparture;
  }

  getTargetDepartureDto(): TimeLockDto {
    return this.targetDeparture;
  }

  getTravelTimeDto(): TimeLockDto {
    return this.travelTime;
  }

  getBackwardTravelTimeDto(): TimeLockDto {
    return this.backwardTravelTime;
  }

  getId(): number {
    return this.id;
  }

  getTravelTime(): number {
    return this.travelTime.time;
  }

  getBackwardTravelTime(): number {
    return this.backwardTravelTime.time;
  }

  getSourceDeparture(): number {
    return this.sourceDeparture.time;
  }

  getSourceArrival(): number {
    return this.sourceArrival.time;
  }

  getTargetDeparture(): number {
    return this.targetDeparture.time;
  }

  getTargetArrival(): number {
    return this.targetArrival.time;
  }

  getTravelTimeFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.travelTime, offset);
  }

  getBackwardTravelTimeFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.backwardTravelTime, offset);
  }

  getSourceDepartureFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.sourceDeparture, offset);
  }

  getSourceArrivalFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.sourceArrival, offset);
  }

  getTargetDepartureFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.targetDeparture, offset);
  }

  getTargetArrivalFormattedDisplayText(offset = 0): string | undefined {
    return TrainrunSection.formatDisplayText(this.targetArrival, offset);
  }

  getTravelTimeFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.travelTime);
  }

  getBackwardTravelTimeFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.backwardTravelTime);
  }

  getSourceDepartureFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.sourceDeparture);
  }

  getSourceArrivalFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.sourceArrival);
  }

  getTargetDepartureFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.targetDeparture);
  }

  getTargetArrivalFormattedDisplayTextWidth(): number | undefined {
    return TrainrunSection.getDisplayTextWidth(this.targetArrival);
  }

  getTravelTimeFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.travelTime);
  }

  getBackwardTravelTimeFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.backwardTravelTime);
  }

  getSourceDepartureFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.sourceDeparture);
  }

  getSourceArrivalFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.sourceArrival);
  }

  getTargetDepartureFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.targetDeparture);
  }

  getTargetArrivalFormattedDisplayHtmlStyle(): string | undefined {
    return TrainrunSection.getDisplayHtmlStyle(this.targetArrival);
  }

  getTravelTimeFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.travelTime);
  }

  getBackwardTravelTimeFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.backwardTravelTime);
  }

  getSourceDepartureFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.sourceDeparture);
  }

  getSourceArrivalFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.sourceArrival);
  }

  getTargetDepartureFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.targetDeparture);
  }

  getTargetArrivalFormatterColorRef(): ColorRefType | undefined {
    return TrainrunSection.getDisplayColorRef(this.targetArrival);
  }

  getNumberOfStops(): number {
    return this.numberOfStops;
  }

  setTravelTime(time: number) {
    this.travelTime.time = time;
    TrainrunSectionValidator.validateTravelTime(this, 1); // TODO: I don't think this should be done here
  }

  setBackwardTravelTime(time: number) {
    this.backwardTravelTime.time = time;
    TrainrunSectionValidator.validateBackwardTravelTime(this, 1);
  }

  setSourceDeparture(time: number) {
    this.sourceDeparture.time = time;
    TrainrunSectionValidator.validateOneSection(this);
  }

  setSourceArrival(time: number) {
    this.sourceArrival.time = time;
    TrainrunSectionValidator.validateOneSection(this);
  }

  setTargetDeparture(time: number) {
    this.targetDeparture.time = time;
    TrainrunSectionValidator.validateOneSection(this);
  }

  setTargetArrival(time: number) {
    this.targetArrival.time = time;
    TrainrunSectionValidator.validateOneSection(this);
  }

  getTravelTimeLock(): boolean {
    return this.travelTime.lock;
  }

  getBackwardTravelTimeLock(): boolean {
    return this.backwardTravelTime.lock;
  }

  getSourceDepartureLock(): boolean {
    return this.sourceDeparture.lock;
  }

  getSourceArrivalLock(): boolean {
    return this.sourceArrival.lock;
  }

  getTargetDepartureLock(): boolean {
    return this.targetDeparture.lock;
  }

  getTargetArrivalLock(): boolean {
    return this.targetArrival.lock;
  }

  setTravelTimeLock(lock: boolean) {
    this.travelTime.lock = lock;
  }

  setBackwardTravelTimeLock(lock: boolean) {
    this.backwardTravelTime.lock = lock;
  }

  setSourceDepartureLock(lock: boolean) {
    this.sourceDeparture.lock = lock;
  }

  setSourceArrivalLock(lock: boolean) {
    this.sourceArrival.lock = lock;
  }

  setTargetDepartureLock(lock: boolean) {
    this.targetDeparture.lock = lock;
  }

  setTargetArrivalLock(lock: boolean) {
    this.targetArrival.lock = lock;
  }

  setNumberOfStops(numberOfStops: number) {
    this.numberOfStops = numberOfStops;
  }

  hasTravelTimeWarning(): boolean {
    return Boolean(this.travelTime.warning);
  }

  hasBackwardTravelTimeWarning(): boolean {
    return Boolean(this.backwardTravelTime.warning);
  }

  hasSourceDepartureWarning(): boolean {
    return Boolean(this.sourceDeparture.warning);
  }

  hasSourceArrivalWarning(): boolean {
    return Boolean(this.sourceArrival.warning);
  }

  hasTargetDepartureWarning(): boolean {
    return Boolean(this.targetDeparture.warning);
  }

  hasTargetArrivalWarning(): boolean {
    return Boolean(this.targetArrival.warning);
  }

  setTargetArrivalWarning(wargningTitle: string, warningDescription: string) {
    this.targetArrival.warning = {
      title: wargningTitle,
      description: warningDescription,
    };
  }

  setSourceArrivalWarning(wargningTitle: string, warningDescription: string) {
    this.sourceArrival.warning = {
      title: wargningTitle,
      description: warningDescription,
    };
  }

  setTargetDepartureWarning(wargningTitle: string, warningDescription: string) {
    this.targetDeparture.warning = {
      title: wargningTitle,
      description: warningDescription,
    };
  }

  setSourceDepartureWarning(warningTitle: string, warningDescription: string) {
    this.sourceDeparture.warning = {
      title: warningTitle,
      description: warningDescription,
    };
  }

  setTravelTimeWarning(warningTitle: string, warningDescription: string) {
    this.travelTime.warning = {
      title: warningTitle,
      description: warningDescription,
    };
  }

  setBackwardTravelTimeWarning(warningTitle: string, warningDescription: string) {
    this.backwardTravelTime.warning = {
      title: warningTitle,
      description: warningDescription,
    };
  }

  getTargetArrivalWarning(): WarningDto | undefined {
    return this.targetArrival.warning;
  }

  getSourceArrivalWarning(): WarningDto | undefined {
    return this.sourceArrival.warning;
  }

  getTargetDepartureWarning(): WarningDto | undefined {
    return this.targetDeparture.warning;
  }

  getSourceDepartureWarning(): WarningDto | undefined {
    return this.sourceDeparture.warning;
  }

  getTravelTimeWarning(): WarningDto | undefined {
    return this.travelTime.warning;
  }

  getBackwardTravelTimeWarning(): WarningDto | undefined {
    return this.backwardTravelTime.warning;
  }

  resetTargetArrivalWarning(): void {
    this.targetArrival.warning = undefined;
  }

  resetSourceArrivalWarning(): void {
    this.sourceArrival.warning = undefined;
  }

  resetTargetDepartureWarning(): void {
    this.targetDeparture.warning = undefined;
  }

  resetSourceDepartureWarning(): void {
    this.sourceDeparture.warning = undefined;
  }

  resetTravelTimeWarning(): void {
    this.travelTime.warning = undefined;
  }

  resetBackwardTravelTimeWarning(): void {
    this.backwardTravelTime.warning = undefined;
  }

  getTrainrunId(): number {
    return this.trainrunId;
  }

  getSourcePortId(): number {
    return this.sourcePortId;
  }

  getTargetPortId(): number {
    return this.targetPortId;
  }

  getSourceNode(): Node {
    return this.sourceNode;
  }

  getSourceNodeId(): number {
    return this.sourceNodeId;
  }

  getTargetNode(): Node {
    return this.targetNode;
  }

  getTargetNodeId(): number {
    return this.targetNodeId;
  }

  getTrainrun(): Trainrun {
    return this.trainrun;
  }

  getTextPositionX(lineTextElement: TrainrunSectionText): number {
    return this.path.textPositions[lineTextElement].x;
  }

  getTextPositionY(lineTextElement: TrainrunSectionText): number {
    return this.path.textPositions[lineTextElement].y;
  }

  getPositionAtSourceNode(): Vec2D {
    return this.pathVec2D[0];
  }

  getPositionAtTargetNode(): Vec2D {
    return this.pathVec2D[this.pathVec2D.length - 1];
  }

  getFrequency(): number {
    return this.trainrun.getFrequency();
  }

  getFrequencyOffset(): number {
    return this.trainrun.getFrequencyOffset();
  }

  getFrequencyLinePatternRef(): LinePatternRefs {
    return this.trainrun.getFrequencyLinePatternRef();
  }

  getTimeCategoryLinePatternRef(): LinePatternRefs {
    return this.trainrun.getTimeCategoryLinePatternRef();
  }

  getPath(): Vec2D[] {
    return this.pathVec2D;
  }

  isPathInvalid(): boolean {
    if (this.pathVec2D.length === 0 || !this.path || !this.path.textPositions) {
      return true;
    }

    // Check if all required TrainrunSectionText enum values have corresponding textPositions
    return Object.keys(EMPTY_TEXT_POSITIONS).some((key) => !(key in this.path.textPositions));
  }

  routeEdgeAndPlaceText() {
    this.routedPath = null;
    this.routedMainSegment = null;
    this.pathVec2D = SimpleTrainrunSectionRouter.routeTrainrunSection(
      this.sourceNode,
      this.sourceNode.getPort(this.sourcePortId),
      this.targetNode,
      this.targetNode.getPort(this.targetPortId),
    );

    this.path.textPositions = SimpleTrainrunSectionRouter.placeTextOnTrainrunSection(
      this.pathVec2D,
      this.sourceNode.getPort(this.sourcePortId),
    );
  }

  setBezierControlPoints(controlPointStart: Vec2D, controlPointEnd: Vec2D) {
    if (this.pathVec2D.length !== 4) {
      return;
    }

    this.pathVec2D[1] = controlPointStart.copy();
    this.pathVec2D[2] = controlPointEnd.copy();
    this.path.textPositions = SimpleTrainrunSectionRouter.placeTextOnTrainrunSection(
      this.pathVec2D,
      this.sourceNode.getPort(this.sourcePortId),
    );
  }

  setRoutedPath(
    path: Vec2D[],
    endpointPath: [Vec2D, Vec2D, Vec2D, Vec2D],
    mainSegment: [Vec2D, Vec2D],
  ) {
    this.routedPath = path.map((point) => point.copy());
    this.pathVec2D = endpointPath.map((point) => point.copy());
    this.routedMainSegment = [mainSegment[0].copy(), mainSegment[1].copy()];
    const direction = Vec2D.sub(mainSegment[1], mainSegment[0]);
    const textDirection =
      Vec2D.norm(direction) === 0 ? new Vec2D(1, 0) : Vec2D.normalize(direction);
    const textPath = [
      Vec2D.sub(mainSegment[0], textDirection),
      mainSegment[0],
      mainSegment[1],
      Vec2D.add(mainSegment[1], textDirection),
    ];
    const sourcePort = this.sourceNode.getPort(this.sourcePortId);
    const textPositions = SimpleTrainrunSectionRouter.placeTextOnTrainrunSection(
      textPath,
      sourcePort,
      mainSegment[0].getX() === mainSegment[1].getX(),
    );
    const endpointPositions = SimpleTrainrunSectionRouter.placeTextOnTrainrunSection(
      this.pathVec2D,
      sourcePort,
    );
    const [, , targetLeg, target] = this.pathVec2D;
    const targetPositions = SimpleTrainrunSectionRouter.placeTextOnTrainrunSection(
      [targetLeg, target, targetLeg, target],
      sourcePort,
    );
    textPositions[TrainrunSectionText.SourceArrival] =
      endpointPositions[TrainrunSectionText.SourceArrival];
    textPositions[TrainrunSectionText.SourceDeparture] =
      endpointPositions[TrainrunSectionText.SourceDeparture];
    textPositions[TrainrunSectionText.TargetArrival] =
      targetPositions[TrainrunSectionText.TargetArrival];
    textPositions[TrainrunSectionText.TargetDeparture] =
      targetPositions[TrainrunSectionText.TargetDeparture];
    this.path.textPositions = textPositions;
  }

  getRoutedPath(): Vec2D[] | null {
    return this.routedPath;
  }

  getRoutedMainSegment(): [Vec2D, Vec2D] | null {
    return this.routedMainSegment
      ? [this.routedMainSegment[0].copy(), this.routedMainSegment[1].copy()]
      : null;
  }

  setSourcePortId(sourcePortId: number) {
    this.sourcePortId = sourcePortId;
  }

  setTargetPortId(targetPortId: number) {
    this.targetPortId = targetPortId;
  }

  getDto(): TrainrunSectionDto {
    this.convertVec2DToPath();
    return {
      id: this.id,
      sourceNodeId: this.sourceNodeId,
      sourcePortId: this.sourcePortId,
      targetNodeId: this.targetNodeId,
      targetPortId: this.targetPortId,

      sourceSymmetry: this.sourceSymmetry,
      targetSymmetry: this.targetSymmetry,
      sourceDeparture: this.sourceDeparture,
      sourceArrival: this.sourceArrival,
      targetDeparture: this.targetDeparture,
      targetArrival: this.targetArrival,
      travelTime: this.travelTime,
      backwardTravelTime: this.backwardTravelTime,

      numberOfStops: this.numberOfStops,

      trainrunId: this.trainrunId,
      resourceId: this.resourceId,

      specificTrainrunSectionFrequencyId: this.specificTrainrunSectionFrequencyId,
      path: this.path,
      warnings: this.warnings,
    };
  }

  setSourceNode(sourceNode: Node) {
    this.sourceNode = sourceNode;
    this.sourceNodeId = sourceNode.getId();
  }

  setTargetNode(targetNode: Node) {
    this.targetNode = targetNode;
    this.targetNodeId = targetNode.getId();
  }

  select() {
    this.isSelected = true;
  }

  unselect() {
    this.isSelected = false;
  }

  selected(): boolean {
    return this.isSelected;
  }

  setSourceDepartureConsecutiveTime(time: number) {
    this.sourceDeparture.consecutiveTime = time;
  }

  setSourceArrivalConsecutiveTime(time: number) {
    this.sourceArrival.consecutiveTime = time;
  }

  setTargetDepartureConsecutiveTime(time: number) {
    this.targetDeparture.consecutiveTime = time;
  }

  setTargetArrivalConsecutiveTime(time: number) {
    this.targetArrival.consecutiveTime = time;
  }

  getSourceDepartureConsecutiveTime(): number {
    return this.sourceDeparture.consecutiveTime;
  }

  getSourceArrivalConsecutiveTime(): number {
    return this.sourceArrival.consecutiveTime;
  }

  getTargetDepartureConsecutiveTime(): number {
    return this.targetDeparture.consecutiveTime;
  }

  getTargetArrivalConsecutiveTime(): number {
    return this.targetArrival.consecutiveTime;
  }

  private convertPathToVec2D() {
    this.pathVec2D = this.path.path.map((point) => new Vec2D(point.x, point.y));
  }

  convertVec2DToPath() {
    this.path = {
      path: this.pathVec2D.map((point) => ({
        x: point.getX(),
        y: point.getY(),
      })),
      textPositions: this.path.textPositions,
    };
  }
}
