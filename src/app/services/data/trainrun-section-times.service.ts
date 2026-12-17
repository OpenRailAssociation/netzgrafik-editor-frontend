import {Injectable} from "@angular/core";
import {MathUtils} from "../../utils/math";
import {LeftAndRightElement, TrainrunsectionHelper} from "../util/trainrunsection.helper";
import {TrainrunSectionValidator} from "../util/trainrunsection.validator";
import {DirectedTrainrunSectionProxy} from "../util/trainrun.iterator";
import {TrainrunService} from "./trainrun.service";
import {TrainrunSectionService} from "./trainrunsection.service";
import {FilterService} from "../ui/filter.service";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {Node} from "../../models/node.model";
import {LoadPerlenketteService} from "../../perlenkette/service/load-perlenkette.service";

export interface LeftAndRightTimeStructure {
  leftDepartureTime: number;
  leftArrivalTime: number;
  rightDepartureTime: number;
  rightArrivalTime: number;
  travelTime: number;
  bottomTravelTime: number;
}

export interface LeftAndRightLockStructure {
  leftLock: boolean;
  rightLock: boolean;
  travelTimeLock: boolean;
}

interface LeftAndRightSymmetryStructure {
  leftSymmetry: boolean;
  rightSymmetry: boolean;
}

const leftToRightStructureKeys = {
  tailDepartureTime: "leftDepartureTime",
  tailArrivalTime: "leftArrivalTime",
  tailLock: "leftLock",
  tailSymmetry: "leftSymmetry",
  headDepartureTime: "rightDepartureTime",
  headArrivalTime: "rightArrivalTime",
  headLock: "rightLock",
  headSymmetry: "rightSymmetry",
  travelTime: "travelTime",
  reverseTravelTime: "bottomTravelTime",
} as const;
const rightToLeftStructureKeys = {
  tailDepartureTime: "rightDepartureTime",
  tailArrivalTime: "rightArrivalTime",
  tailLock: "rightLock",
  tailSymmetry: "rightSymmetry",
  headDepartureTime: "leftDepartureTime",
  headArrivalTime: "leftArrivalTime",
  headLock: "leftLock",
  headSymmetry: "leftSymmetry",
  travelTime: "bottomTravelTime",
  reverseTravelTime: "travelTime",
} as const;

type LeftAndRightStructureKeys = typeof leftToRightStructureKeys | typeof rightToLeftStructureKeys;
type NodeTimeKey = Exclude<keyof LeftAndRightTimeStructure, "travelTime" | "bottomTravelTime">;

/**
 * A service responsible for updating times for one or more trainrun sections.
 *
 * This service is used by the trainrun section tab in the trainrun dialog, as well as the
 * perlenkette.
 *
 * The user is presented time fields organized spatially: the node positioned on the left/top in the
 * editor main view is displayed on the left/top. Thus, the left node might be the source or the
 * target. (Same goes for the right/bottom node.)
 *
 * Because the logic for updating times on the left side is exactly the same as the one for updating
 * times on the right side, some functions use abstract tail/head nodes. When updating times on the
 * left side, the tail is the left and the head is the right. When updating times on the right side,
 * the tail is the right and the head is the left.
 *
 * Here is a visualization of all of the fields:
 *
 *                  ┌────────────────┐            ┌─────────────┐            ┌────────────────┐
 *                  │                │            │             │            │                │
 *     ┌───────────●│ Tail departure ├───────────►│ Travel time ├───────────►│  Head arrival  │●───────┐
 *     │            │                │            │             │            │                │        │
 *     │            └────────────────┘            └─────────────┘            └────────────────┘        │
 *     │  Tail                                                                                   Head  │
 *     │symmetry      Tail lock                Travel time lock                 Head lock      symmetry│
 *     │                                                                                               │
 *     │        ┌────────────────┐            ┌─────────────┐            ┌────────────────┐            │
 *     │        │                │            │             │            │                │            │
 *     └───────●│  Tail arrival  │◄───────────┤   Reverse   │◄───────────┤ Head departure │●───────────┘
 *              │                │            │ travel time │            │                │
 *              └────────────────┘            │             │            └────────────────┘
 *                                            └─────────────┘
 *
 * When one field changes, some other fields are recomputed. For instance, when the tail departure
 * time is updated by the user, the travel time or head arrival time are updated depending on locks.
 * Additionally, if symmetry is enabled, the tail arrival time is updated with the tail departure
 * time's symmetric, and the head departure time is updated with the head arrival time's symmetric.
 */
@Injectable({
  providedIn: "root",
})
export class TrainrunSectionTimesService {
  private trainrunSectionHelper: TrainrunsectionHelper;
  private selectedTrainrunSection: TrainrunSection;

  private timeStructure: LeftAndRightTimeStructure;
  private originalTimeStructure: LeftAndRightTimeStructure = {
    leftDepartureTime: 0,
    leftArrivalTime: 0,
    rightDepartureTime: 0,
    rightArrivalTime: 0,
    travelTime: 0,
    bottomTravelTime: 0,
  };
  private nodesOrdered: [] | [Node, Node] = [];

  private lockStructure: LeftAndRightLockStructure = {
    leftLock: false,
    rightLock: false,
    travelTimeLock: false,
  };
  private showWarningTwoLocks = false;
  private showWarningAdjustedChainTravelTime = false;

  private symmetryStructure: LeftAndRightSymmetryStructure = {
    leftSymmetry: true,
    rightSymmetry: true,
  };

  public numberOfStops = 0;

  private offset = 0;
  private offsetTransformationActive = false;

  private highlightTravelTimeElement: boolean;
  private highlightBottomTravelTimeElement: boolean;

  private initialLeftAndRightElement: LeftAndRightElement = LeftAndRightElement.LeftArrival;

  constructor(
    private trainrunService: TrainrunService,
    private trainrunSectionService: TrainrunSectionService,
    private filterService: FilterService,
    private loadPerlenketteService: LoadPerlenketteService,
  ) {
    this.trainrunSectionHelper = new TrainrunsectionHelper(this.trainrunService);
  }

  public setTrainrunSection(trainrunSection: TrainrunSection) {
    if (this.selectedTrainrunSection !== trainrunSection) {
      this.showWarningAdjustedChainTravelTime = false;
    }
    this.selectedTrainrunSection = trainrunSection;
    this.originalTimeStructure = this.trainrunSectionHelper.getLeftAndRightTimes(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.timeStructure = {...this.originalTimeStructure};
    this.lockStructure = this.trainrunSectionHelper.getLeftAndRightLock(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.symmetryStructure = this.trainrunSectionHelper.getLeftAndRightSymmetries(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.numberOfStops = trainrunSection.getNumberOfStops();
  }

  public getTimeStructure(): LeftAndRightTimeStructure {
    return this.timeStructure;
  }

  public getOffsetTransformationActive(): boolean {
    return this.offsetTransformationActive;
  }

  public getShowWarningTwoLocks(): boolean {
    return this.showWarningTwoLocks;
  }

  public getShowWarningAdjustedChainTravelTime(): boolean {
    return this.showWarningAdjustedChainTravelTime;
  }

  public setNodesOrdered(nodesOrdered: [] | [Node, Node]) {
    this.nodesOrdered = nodesOrdered;
  }

  public getLockStructure(): LeftAndRightLockStructure {
    return this.lockStructure;
  }

  public getSymmetryStructure(): LeftAndRightSymmetryStructure {
    return this.symmetryStructure;
  }

  public getOffset(): number {
    return this.offset;
  }

  public setOffset(offset: number) {
    this.offset = offset;
  }

  public getHighlightTravelTimeElement() {
    return this.highlightTravelTimeElement;
  }

  public setHighlightTravelTimeElement(highlightTravelTimeElement: boolean) {
    this.highlightTravelTimeElement = highlightTravelTimeElement;
  }

  public getHighlightBottomTravelTimeElement() {
    return this.highlightBottomTravelTimeElement;
  }

  public setHighlightBottomTravelTimeElement(highlightBottomTravelTimeElement: boolean) {
    this.highlightBottomTravelTimeElement = highlightBottomTravelTimeElement;
  }

  public setInitialLeftAndRightElement(initialLeftAndRightElement: LeftAndRightElement) {
    this.initialLeftAndRightElement = initialLeftAndRightElement;
  }

  public getTimeButtonPlusStep(val: number, precision = TrainrunSectionService.TIME_PRECISION) {
    return MathUtils.round(1 - val + Math.floor(val), precision);
  }

  public getTimeButtonMinusStep(val: number, precision = TrainrunSectionService.TIME_PRECISION) {
    return MathUtils.round(1 + val - Math.ceil(val), precision);
  }

  private enforceNonNegativeTime(keyValue: keyof LeftAndRightTimeStructure) {
    // ensure non-negative time values for "keyValue"
    this.timeStructure[keyValue] = MathUtils.mod60(this.timeStructure[keyValue]);
  }

  private updateTravelTimeMinutes(key: "travelTime" | "bottomTravelTime", minutes: number) {
    const extraHour = this.timeStructure[key] - (this.timeStructure[key] % 60);
    this.timeStructure[key] = MathUtils.mod60(minutes);
    this.timeStructure[key] += extraHour;
  }

  /* Left Departure Time */
  onNodeLeftDepartureTimeButtonPlus() {
    this.timeStructure.leftDepartureTime += this.getTimeButtonPlusStep(
      this.timeStructure.leftDepartureTime,
    );
    this.timeStructure.leftDepartureTime %= 60;
    this.onNodeLeftDepartureTimeChanged();
  }

  onNodeLeftDepartureTimeButtonMinus() {
    this.timeStructure.leftDepartureTime -= this.getTimeButtonMinusStep(
      this.timeStructure.leftDepartureTime,
    );
    this.timeStructure.leftDepartureTime += this.timeStructure.leftDepartureTime < 0 ? 60 : 0;
    this.onNodeLeftDepartureTimeChanged();
  }

  onNodeLeftDepartureTimeChanged() {
    this.editNodeTime(leftToRightStructureKeys, leftToRightStructureKeys.tailDepartureTime);
  }

  /* Left Arrival Time */
  onNodeLeftArrivalTimeButtonPlus() {
    this.timeStructure.leftArrivalTime += this.getTimeButtonPlusStep(
      this.timeStructure.leftArrivalTime,
    );
    this.timeStructure.leftArrivalTime %= 60;
    this.onNodeLeftArrivalTimeChanged();
  }

  onNodeLeftArrivalTimeButtonMinus() {
    this.timeStructure.leftArrivalTime -= this.getTimeButtonMinusStep(
      this.timeStructure.leftArrivalTime,
    );
    this.timeStructure.leftArrivalTime += this.timeStructure.leftArrivalTime < 0 ? 60 : 0;
    this.onNodeLeftArrivalTimeChanged();
  }

  onNodeLeftArrivalTimeChanged() {
    this.editNodeTime(leftToRightStructureKeys, leftToRightStructureKeys.tailArrivalTime);
  }

  /* Right Arrival Time */
  onNodeRightArrivalTimeButtonPlus() {
    this.timeStructure.rightArrivalTime += this.getTimeButtonPlusStep(
      this.timeStructure.rightArrivalTime,
    );
    this.timeStructure.rightArrivalTime %= 60;
    this.onNodeRightArrivalTimeChanged();
  }

  onNodeRightArrivalTimeButtonMinus() {
    this.timeStructure.rightArrivalTime -= this.getTimeButtonMinusStep(
      this.timeStructure.rightArrivalTime,
    );
    this.timeStructure.rightArrivalTime += this.timeStructure.rightArrivalTime < 0 ? 60 : 0;
    this.onNodeRightArrivalTimeChanged();
  }

  onNodeRightArrivalTimeChanged() {
    this.editNodeTime(rightToLeftStructureKeys, rightToLeftStructureKeys.tailArrivalTime);
  }

  /* Right Departure Time */
  onNodeRightDepartureTimeButtonPlus() {
    this.timeStructure.rightDepartureTime += this.getTimeButtonPlusStep(
      this.timeStructure.rightDepartureTime,
    );
    this.timeStructure.rightDepartureTime %= 60;
    this.onNodeRightDepartureTimeChanged();
  }

  onNodeRightDepartureTimeButtonMinus() {
    this.timeStructure.rightDepartureTime -= this.getTimeButtonMinusStep(
      this.timeStructure.rightDepartureTime,
    );
    this.timeStructure.rightDepartureTime += this.timeStructure.rightDepartureTime < 0 ? 60 : 0;
    this.onNodeRightDepartureTimeChanged();
  }

  onNodeRightDepartureTimeChanged() {
    this.editNodeTime(rightToLeftStructureKeys, rightToLeftStructureKeys.tailDepartureTime);
  }

  /* Travel Time */
  onTravelTimeButtonPlus() {
    this.timeStructure.travelTime += this.getTimeButtonPlusStep(this.timeStructure.travelTime);
    this.highlightTravelTimeElement = false;
    this.onTravelTimeChanged();
  }

  onTravelTimeButtonMinus() {
    this.timeStructure.travelTime -= this.getTimeButtonMinusStep(this.timeStructure.travelTime);
    if (!this.isSingleSection()) {
      this.timeStructure.travelTime = Math.max(1, this.timeStructure.travelTime);
    }
    this.highlightTravelTimeElement = false;
    this.onTravelTimeChanged();
  }

  onTravelTimeChanged() {
    this.editTravelTime(leftToRightStructureKeys);
  }

  onBottomTravelTimeButtonPlus() {
    this.timeStructure.bottomTravelTime += this.getTimeButtonPlusStep(
      this.timeStructure.bottomTravelTime,
    );
    this.highlightTravelTimeElement = false;
    this.onBottomTravelTimeChanged();
  }

  onBottomTravelTimeButtonMinus() {
    this.timeStructure.bottomTravelTime -= this.getTimeButtonMinusStep(
      this.timeStructure.bottomTravelTime,
    );
    if (!this.isSingleSection()) {
      this.timeStructure.bottomTravelTime = Math.max(1, this.timeStructure.bottomTravelTime);
    }
    this.highlightTravelTimeElement = false;
    this.onBottomTravelTimeChanged();
  }

  onBottomTravelTimeChanged() {
    this.editTravelTime(rightToLeftStructureKeys);
  }

  private onDirectTravelTimeChanged(keys: LeftAndRightStructureKeys) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();

    if (this.symmetryStructure.leftSymmetry && this.symmetryStructure.rightSymmetry) {
      this.timeStructure[keys.reverseTravelTime] = this.timeStructure[keys.travelTime];
    }

    if (!this.lockStructure[keys.headLock]) {
      this.timeStructure[keys.headArrivalTime] = MathUtils.mod60(
        this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headArrivalTime],
        );
      }
      if (!this.lockStructure[keys.tailLock]) {
        this.timeStructure[keys.tailArrivalTime] = MathUtils.mod60(
          this.timeStructure[keys.headDepartureTime] + this.timeStructure[keys.reverseTravelTime],
        );
      } else if (!this.lockStructure.travelTimeLock) {
        this.updateTravelTimeMinutes(
          keys.reverseTravelTime,
          this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
        );
      } else {
        this.showWarningTwoLocks = true;
      }
    } else if (!this.lockStructure[keys.tailLock]) {
      this.timeStructure[keys.tailDepartureTime] = MathUtils.mod60(
        this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.travelTime],
      );
      if (this.symmetryStructure[keys.tailSymmetry]) {
        this.timeStructure[keys.tailArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.tailDepartureTime],
        );
        this.updateTravelTimeMinutes(
          keys.reverseTravelTime,
          this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
        );
      }
    } else {
      this.showWarningTwoLocks = true;
    }

    this.updateTrainrunSectionTime();
    this.applyOffsetAndTransformTimeStructure();
  }

  /* Lock */
  onButtonTravelTimeLock() {
    this.lockStructure.travelTimeLock = !this.lockStructure.travelTimeLock;
    this.setHighlightTravelTimeElement(false);
    this.updateTrainrunSectionTimeLock();
  }

  onButtonNodeLeftLock() {
    this.lockStructure.leftLock = !this.lockStructure.leftLock;
    this.updateTrainrunSectionTimeLock();
  }

  onButtonNodeRightLock() {
    this.lockStructure.rightLock = !this.lockStructure.rightLock;
    this.updateTrainrunSectionTimeLock();
  }

  updateTrainrunSectionTimeLock() {
    const {leftSection, rightSection} =
      this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
        this.selectedTrainrunSection,
        this.nodesOrdered,
      );

    leftSection.setTailDepartureLock(this.lockStructure.leftLock);
    leftSection.setTailArrivalLock(this.lockStructure.leftLock);

    rightSection.setHeadDepartureLock(this.lockStructure.rightLock);
    rightSection.setHeadArrivalLock(this.lockStructure.rightLock);

    this.selectedTrainrunSection.setTravelTimeLock(this.lockStructure.travelTimeLock);
    this.selectedTrainrunSection.setBackwardTravelTimeLock(this.lockStructure.travelTimeLock);

    this.trainrunSectionService.trainrunSectionsUpdated();
  }

  /* Symmetry */
  onLeftNodeSymmetryToggle(symmetry: boolean) {
    const restoringSymmetry = symmetry && !this.symmetryStructure.leftSymmetry;
    this.symmetryStructure.leftSymmetry = symmetry;
    // Propagate from the asymmetric side towards the symmetric side.
    const anchor = this.symmetryStructure.rightSymmetry ? "leftDepartureTime" : "leftArrivalTime";
    this.updateTrainrunSectionSymmetry(
      anchor,
      symmetry,
      restoringSymmetry ? leftToRightStructureKeys : undefined,
    );
  }

  onRightNodeSymmetryToggle(symmetry: boolean) {
    const restoringSymmetry = symmetry && !this.symmetryStructure.rightSymmetry;
    this.symmetryStructure.rightSymmetry = symmetry;
    this.updateTrainrunSectionSymmetry(
      "rightArrivalTime",
      symmetry,
      restoringSymmetry ? rightToLeftStructureKeys : undefined,
    );
  }

  private updateTrainrunSectionSymmetry(
    anchor: NodeTimeKey,
    enabled: boolean,
    restoredSymmetryKeys?: LeftAndRightStructureKeys,
  ) {
    const {leftSection, rightSection} =
      this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
        this.selectedTrainrunSection,
        this.nodesOrdered,
      );
    const {leftSymmetry, rightSymmetry} = this.symmetryStructure;
    leftSection.setTailSymmetry(leftSymmetry);
    rightSection.setHeadSymmetry(rightSymmetry);

    if (this.isSingleSection()) {
      if (restoredSymmetryKeys) {
        this.editNodeTime(restoredSymmetryKeys, restoredSymmetryKeys.tailArrivalTime);
      } else {
        this.onDirectTravelTimeChanged(
          rightSymmetry ? leftToRightStructureKeys : rightToLeftStructureKeys,
        );
      }
      TrainrunSectionValidator.validateOneSection(leftSection.trainrunSection);
      TrainrunSectionValidator.validateOneSection(rightSection.trainrunSection);
      this.trainrunSectionService.trainrunSectionsUpdated();
      return;
    }
    if (enabled) {
      this.applyNodeTimeEdit(anchor);
      return;
    }
    TrainrunSectionValidator.validateOneSection(leftSection.trainrunSection);
    TrainrunSectionValidator.validateOneSection(rightSection.trainrunSection);
    this.trainrunSectionService.trainrunSectionsUpdated();
  }

  /* Number of stops */
  onNumberOfStopsChanged() {
    this.numberOfStops = Math.max(0, this.numberOfStops);
    this.trainrunSectionService.updateTrainrunSectionNumberOfStops(
      this.selectedTrainrunSection,
      this.numberOfStops,
    );
  }

  onNumberOfStopsButtonPlus() {
    this.numberOfStops += 1;
    this.setHighlightTravelTimeElement(false);
    this.setHighlightBottomTravelTimeElement(false);
    this.onNumberOfStopsChanged();
  }

  onNumberOfStopsButtonMinus() {
    this.numberOfStops -= 1;
    this.numberOfStops = Math.max(0, this.numberOfStops);
    this.onNumberOfStopsChanged();
  }

  /* Buttons in Footer */
  onPropagateTimeLeft(trainrunSection: TrainrunSection) {
    const {rightSection} = this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
      trainrunSection,
      this.nodesOrdered,
    );
    this.trainrunSectionService.propagateTimeAlongTrainrun(
      rightSection.trainrunSection.getId(),
      rightSection.getHeadNode().getId(),
    );
    this.loadPerlenketteService.render();
  }

  onPropagateTimeRight(trainrunSection: TrainrunSection) {
    const {leftSection} = this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
      trainrunSection,
      this.nodesOrdered,
    );
    this.trainrunSectionService.propagateTimeAlongTrainrun(
      leftSection.trainrunSection.getId(),
      leftSection.getTailNode().getId(),
    );
    this.loadPerlenketteService.render();
  }

  applyOffsetAndTransformTimeStructure() {
    this.originalTimeStructure = this.trainrunSectionHelper.getLeftAndRightTimes(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.timeStructure = {...this.originalTimeStructure};

    const maxMinutes = 7 * 24 * 60;
    if (
      this.initialLeftAndRightElement === LeftAndRightElement.LeftDeparture ||
      this.initialLeftAndRightElement === LeftAndRightElement.RightArrival ||
      this.initialLeftAndRightElement === LeftAndRightElement.LeftRightTrainrunName
    ) {
      this.timeStructure.leftDepartureTime =
        (this.timeStructure.leftDepartureTime + this.offset) % 60;
      this.timeStructure.rightArrivalTime =
        (this.timeStructure.rightArrivalTime + this.offset) % 60;
      this.timeStructure.leftArrivalTime =
        (maxMinutes + this.timeStructure.leftArrivalTime - this.offset) % 60;
      this.timeStructure.rightDepartureTime =
        (maxMinutes + this.timeStructure.rightDepartureTime - this.offset) % 60;
    } else {
      this.timeStructure.leftDepartureTime =
        (maxMinutes + this.timeStructure.leftDepartureTime - this.offset) % 60;
      this.timeStructure.rightArrivalTime =
        (maxMinutes + this.timeStructure.rightArrivalTime - this.offset) % 60;
      this.timeStructure.leftArrivalTime = (this.timeStructure.leftArrivalTime + this.offset) % 60;
      this.timeStructure.rightDepartureTime =
        (this.timeStructure.rightDepartureTime + this.offset) % 60;
    }
    this.offsetTransformationActive = true;
    this.fixAllTimesPrecision();
  }

  removeOffsetAndBackTransformTimeStructure() {
    const maxMinutes = 7 * 24 * 60;
    if (
      this.initialLeftAndRightElement === LeftAndRightElement.LeftDeparture ||
      this.initialLeftAndRightElement === LeftAndRightElement.RightArrival ||
      this.initialLeftAndRightElement === LeftAndRightElement.LeftRightTrainrunName
    ) {
      this.timeStructure.leftDepartureTime =
        (maxMinutes + this.timeStructure.leftDepartureTime - this.offset) % 60;
      this.timeStructure.rightArrivalTime =
        (maxMinutes + this.timeStructure.rightArrivalTime - this.offset) % 60;
      this.timeStructure.leftArrivalTime = (this.timeStructure.leftArrivalTime + this.offset) % 60;
      this.timeStructure.rightDepartureTime =
        (this.timeStructure.rightDepartureTime + this.offset) % 60;
    } else {
      this.timeStructure.leftDepartureTime =
        (this.timeStructure.leftDepartureTime + this.offset) % 60;
      this.timeStructure.rightArrivalTime =
        (this.timeStructure.rightArrivalTime + this.offset) % 60;
      this.timeStructure.leftArrivalTime =
        (maxMinutes + this.timeStructure.leftArrivalTime - this.offset) % 60;
      this.timeStructure.rightDepartureTime =
        (maxMinutes + this.timeStructure.rightDepartureTime - this.offset) % 60;
    }
    this.originalTimeStructure = this.trainrunSectionHelper.getLeftAndRightTimes(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.offsetTransformationActive = false;
  }

  private roundAllTimes() {
    const timeDisplayPrecision = this.filterService.getTimeDisplayPrecision();
    this.timeStructure.leftArrivalTime = MathUtils.round(
      this.timeStructure.leftArrivalTime,
      timeDisplayPrecision,
    );
    this.timeStructure.leftDepartureTime = MathUtils.round(
      this.timeStructure.leftDepartureTime,
      timeDisplayPrecision,
    );
    this.timeStructure.rightArrivalTime = MathUtils.round(
      this.timeStructure.rightArrivalTime,
      timeDisplayPrecision,
    );
    this.timeStructure.rightDepartureTime = MathUtils.round(
      this.timeStructure.rightDepartureTime,
      timeDisplayPrecision,
    );
    this.timeStructure.travelTime = MathUtils.round(
      this.timeStructure.travelTime,
      timeDisplayPrecision,
    );
    this.timeStructure.bottomTravelTime = MathUtils.round(
      this.timeStructure.bottomTravelTime,
      timeDisplayPrecision,
    );
  }

  private fixAllTimesPrecision() {
    const timeDisplayPrecision = 1000;
    this.timeStructure.leftArrivalTime =
      Math.round(this.timeStructure.leftArrivalTime * timeDisplayPrecision) / timeDisplayPrecision;
    this.timeStructure.leftDepartureTime =
      Math.round(this.timeStructure.leftDepartureTime * timeDisplayPrecision) /
      timeDisplayPrecision;
    this.timeStructure.rightArrivalTime =
      Math.round(this.timeStructure.rightArrivalTime * timeDisplayPrecision) / timeDisplayPrecision;
    this.timeStructure.rightDepartureTime =
      Math.round(this.timeStructure.rightDepartureTime * timeDisplayPrecision) /
      timeDisplayPrecision;
    this.timeStructure.travelTime =
      Math.round(this.timeStructure.travelTime * timeDisplayPrecision) / timeDisplayPrecision;
    this.timeStructure.bottomTravelTime =
      Math.round(this.timeStructure.bottomTravelTime * timeDisplayPrecision) / timeDisplayPrecision;
  }

  private isSingleSection(): boolean {
    if (this.nodesOrdered.length > 0) {
      return !this.nodesOrdered.some((node) => node.isNonStop(this.selectedTrainrunSection));
    }
    const {leftSection, rightSection} = this.trainrunSectionHelper.getLeftRightSections(
      this.selectedTrainrunSection,
    );
    return leftSection === rightSection;
  }

  private areBothSidesSymmetric(): boolean {
    return this.symmetryStructure.leftSymmetry && this.symmetryStructure.rightSymmetry;
  }

  private editNodeTime(keys: LeftAndRightStructureKeys, edited: NodeTimeKey) {
    if (!this.isSingleSection()) {
      this.applyNodeTimeEdit(edited);
      return;
    }

    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();
    this.enforceNonNegativeTime(edited);
    if (this.areBothSidesSymmetric()) {
      this.timeStructure.bottomTravelTime = this.timeStructure.travelTime;
    }
    this.updateSingleSectionTimes(keys, edited);
    this.writeTimeStructure();
  }

  private updateSingleSectionTimes(
    keys: LeftAndRightStructureKeys,
    edited: NodeTimeKey,
    anchor?: NodeTimeKey,
  ) {
    // A travel-time edit calculates one node time from the fixed time at the other node.
    // That fixed time is the anchor; symmetry propagation must not overwrite it.
    const departure = edited === keys.tailDepartureTime;
    const otherTimeAtEditedNode = departure ? keys.tailArrivalTime : keys.tailDepartureTime;
    const opposite = departure ? keys.headArrivalTime : keys.headDepartureTime;
    const otherTimeAtOppositeNode = departure ? keys.headDepartureTime : keys.headArrivalTime;

    if (this.symmetryStructure[keys.tailSymmetry]) {
      this.timeStructure[otherTimeAtEditedNode] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[edited],
      );
    }

    const oppositeTimeChanged =
      opposite !== anchor && this.updateOppositeTimeOrTravelTime(keys, edited) === "nodeTime";
    if (oppositeTimeChanged && this.symmetryStructure[keys.headSymmetry]) {
      this.timeStructure[otherTimeAtOppositeNode] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[opposite],
      );
      // The opposite node's symmetry can carry the change back, for example:
      // left departure -> right arrival -> right departure -> left arrival.
      const oppositeKeys =
        keys === leftToRightStructureKeys ? rightToLeftStructureKeys : leftToRightStructureKeys;
      this.updateOppositeTimeOrTravelTime(oppositeKeys, otherTimeAtOppositeNode);
      return;
    }

    if (this.symmetryStructure[keys.tailSymmetry]) {
      // The edited time's symmetric counterpart can also affect the other direction.
      this.updateOppositeTimeOrTravelTime(keys, otherTimeAtEditedNode);
    }
  }

  private updateOppositeTimeOrTravelTime(
    keys: LeftAndRightStructureKeys,
    edited: NodeTimeKey,
  ): "nodeTime" | "travelTime" {
    const departure = edited === keys.tailDepartureTime;
    const opposite = departure ? keys.headArrivalTime : keys.headDepartureTime;
    const travelTime = departure ? keys.travelTime : keys.reverseTravelTime;

    // Only adjust travel time when it is open and the opposite node is locked.
    if (!this.lockStructure.travelTimeLock && this.lockStructure[keys.headLock]) {
      this.setTravelTimeMinutes(
        travelTime,
        departure
          ? this.timeStructure[opposite] - this.timeStructure[edited]
          : this.timeStructure[edited] - this.timeStructure[opposite],
      );
      if (this.areBothSidesSymmetric()) {
        this.timeStructure[travelTime === "travelTime" ? "bottomTravelTime" : "travelTime"] =
          this.timeStructure[travelTime];
      }
      return "travelTime";
    }

    this.timeStructure[opposite] = MathUtils.mod60(
      this.timeStructure[edited] +
        (departure ? this.timeStructure[travelTime] : -this.timeStructure[travelTime]),
    );
    return "nodeTime";
  }

  private editTravelTime(keys: LeftAndRightStructureKeys) {
    if (!this.isSingleSection()) {
      this.applyTravelTimeEdit(keys);
      return;
    }

    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();
    this.normalizeTravelTime(keys.travelTime);
    if (this.areBothSidesSymmetric()) {
      this.timeStructure[keys.reverseTravelTime] = this.timeStructure[keys.travelTime];
    }
    // If both node locks match, adjust the right node.
    const adjustLeftNode = this.lockStructure.rightLock && !this.lockStructure.leftLock;
    let edited: NodeTimeKey;
    let anchor: NodeTimeKey;

    if (keys === leftToRightStructureKeys && adjustLeftNode) {
      // Forward: keep right arrival, update left departure.
      edited = "leftDepartureTime";
      anchor = "rightArrivalTime";
      this.timeStructure.leftDepartureTime = MathUtils.mod60(
        this.timeStructure.rightArrivalTime - this.timeStructure.travelTime,
      );
    } else if (keys === leftToRightStructureKeys) {
      // Forward: keep left departure, update right arrival.
      edited = "rightArrivalTime";
      anchor = "leftDepartureTime";
      this.timeStructure.rightArrivalTime = MathUtils.mod60(
        this.timeStructure.leftDepartureTime + this.timeStructure.travelTime,
      );
    } else if (adjustLeftNode) {
      // Backward: keep right departure, update left arrival.
      edited = "leftArrivalTime";
      anchor = "rightDepartureTime";
      this.timeStructure.leftArrivalTime = MathUtils.mod60(
        this.timeStructure.rightDepartureTime + this.timeStructure.bottomTravelTime,
      );
    } else {
      // Backward: keep left arrival, update right departure.
      edited = "rightDepartureTime";
      anchor = "leftArrivalTime";
      this.timeStructure.rightDepartureTime = MathUtils.mod60(
        this.timeStructure.leftArrivalTime - this.timeStructure.bottomTravelTime,
      );
    }

    const editedNodeKeys = adjustLeftNode ? leftToRightStructureKeys : rightToLeftStructureKeys;
    this.updateSingleSectionTimes(editedNodeKeys, edited, anchor);
    this.writeTimeStructure();
  }

  private applyNodeTimeEdit(edited: NodeTimeKey) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();
    this.enforceNonNegativeTime(edited);
    if (this.areBothSidesSymmetric()) {
      this.timeStructure.bottomTravelTime = this.timeStructure.travelTime;
    }
    this.propagateNodeTime(edited, new Set<NodeTimeKey>());
    this.writeTimeStructure();
  }

  private propagateNodeTime(edited: NodeTimeKey, visited: Set<NodeTimeKey>) {
    if (visited.has(edited)) {
      return;
    }
    // A symmetry cycle must not overwrite its starting value.
    visited.add(edited);
    const keys = edited.startsWith("left") ? leftToRightStructureKeys : rightToLeftStructureKeys;
    const departure = edited === keys.tailDepartureTime;
    const mirrored = departure ? keys.tailArrivalTime : keys.tailDepartureTime;
    const symmetric = this.symmetryStructure[keys.tailSymmetry];
    if (symmetric && !visited.has(mirrored)) {
      this.timeStructure[mirrored] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[edited],
      );
    }

    const opposite = departure ? keys.headArrivalTime : keys.headDepartureTime;
    const travelTime = departure ? keys.travelTime : keys.reverseTravelTime;
    if (!visited.has(opposite)) {
      if (!this.lockStructure.travelTimeLock && this.lockStructure[keys.headLock]) {
        this.setTravelTimeMinutes(
          travelTime,
          departure
            ? this.timeStructure[opposite] - this.timeStructure[edited]
            : this.timeStructure[edited] - this.timeStructure[opposite],
        );
        if (this.areBothSidesSymmetric()) {
          this.timeStructure[travelTime === "travelTime" ? "bottomTravelTime" : "travelTime"] =
            this.timeStructure[travelTime];
        }
      } else {
        const oppositeTime = MathUtils.mod60(
          this.timeStructure[edited] +
            (departure ? this.timeStructure[travelTime] : -this.timeStructure[travelTime]),
        );
        if (this.lockStructure[keys.headLock] && this.timeStructure[opposite] !== oppositeTime) {
          this.showWarningTwoLocks = true;
        }
        this.timeStructure[opposite] = oppositeTime;
        this.propagateNodeTime(opposite, visited);
      }
    }
    if (symmetric) {
      this.propagateNodeTime(mirrored, visited);
    }
  }

  private applyTravelTimeEdit(keys: LeftAndRightStructureKeys) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();
    this.normalizeTravelTime(keys.travelTime);
    if (this.areBothSidesSymmetric()) {
      this.timeStructure[keys.reverseTravelTime] = this.timeStructure[keys.travelTime];
    }
    const changeLeft = this.lockStructure.rightLock && !this.lockStructure.leftLock;
    const forward = keys === leftToRightStructureKeys;
    const selectedKeys = changeLeft ? leftToRightStructureKeys : rightToLeftStructureKeys;
    const departure = changeLeft === forward;
    const edited = departure ? selectedKeys.tailDepartureTime : selectedKeys.tailArrivalTime;
    const anchor = departure ? selectedKeys.headArrivalTime : selectedKeys.headDepartureTime;
    const editedTime = MathUtils.mod60(
      this.timeStructure[anchor] +
        (departure ? -this.timeStructure[keys.travelTime] : this.timeStructure[keys.travelTime]),
    );
    if (
      this.lockStructure.leftLock &&
      this.lockStructure.rightLock &&
      this.lockStructure.travelTimeLock &&
      this.timeStructure[edited] !== editedTime
    ) {
      this.showWarningTwoLocks = true;
    }
    this.timeStructure[edited] = editedTime;
    this.propagateNodeTime(edited, new Set<NodeTimeKey>([anchor]));
    this.writeTimeStructure();
  }

  private normalizeTravelTime(key: "travelTime" | "bottomTravelTime") {
    if (this.timeStructure[key] < 0) {
      this.timeStructure[key] = MathUtils.mod60(this.timeStructure[key]) || 60;
    }
    this.timeStructure[key] = TrainrunsectionHelper.enforceMinimumTravelTime(
      this.timeStructure[key],
      this.filterService.getTimeDisplayPrecision(),
    );
  }

  private setTravelTimeMinutes(key: "travelTime" | "bottomTravelTime", difference: number) {
    const minutes = MathUtils.mod60(difference);
    // Keep the duration closest to the previous value across hour boundaries.
    const hours = Math.round((this.timeStructure[key] - minutes) / 60);
    this.timeStructure[key] = minutes + hours * 60;
    this.normalizeTravelTime(key);
  }

  private writeTimeStructure() {
    if (this.isSingleSection()) {
      this.updateSingleTrainrunSectionTime();
    } else {
      this.updateTrainrunSectionTime();
    }
    this.applyOffsetAndTransformTimeStructure();
  }

  private updateTrainrunSectionTime() {
    if (this.nodesOrdered.length > 0) {
      const direction =
        this.nodesOrdered[0].getId() === this.selectedTrainrunSection.getSourceNode().getId()
          ? "sourceToTarget"
          : "targetToSource";
      this.trainrunSectionService.setTimeStructureToSingleTrainrunSection(
        new DirectedTrainrunSectionProxy(this.selectedTrainrunSection, direction),
        this.timeStructure,
      );
      this.trainrunSectionService.trainrunSectionsUpdated();
      this.showWarningAdjustedChainTravelTime = false;
      return;
    }

    this.showWarningAdjustedChainTravelTime =
      this.trainrunSectionService.setTimeStructureToTrainrunSections(
        this.timeStructure,
        this.selectedTrainrunSection,
        this.filterService.getTimeDisplayPrecision(),
      );
  }

  private updateSingleTrainrunSectionTime() {
    const {leftSection} = this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.trainrunSectionService.setTimeStructureToSingleTrainrunSection(
      leftSection,
      this.timeStructure,
    );
    this.trainrunSectionService.trainrunSectionsUpdated();
    this.showWarningAdjustedChainTravelTime = false;
  }
}
