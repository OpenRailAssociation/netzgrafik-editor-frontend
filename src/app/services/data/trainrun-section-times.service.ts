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
    this.timeStructure[keyValue] = this.mod60ToDisplayPrecision(this.timeStructure[keyValue]);
  }

  private getMinimumTravelTime(): number {
    return TrainrunsectionHelper.getMinimumTravelTime(this.filterService.getTimeDisplayPrecision());
  }

  /**
   * Positive modulo 60, rounded to the display precision. The double modulo
   * of a value like 12.1 yields 12.099999999999994; rounding back onto the
   * display grid keeps symmetric time pairs exact (their sum is exactly 60).
   */
  private mod60ToDisplayPrecision(value: number): number {
    return MathUtils.round(MathUtils.mod60(value), this.filterService.getTimeDisplayPrecision());
  }

  /**
   * Normalizes a directly edited travel time: negative values are wrapped into
   * the [0, 60] range (a wrapped 0 becomes 60), values below the minimum
   * travel time are clamped to it.
   */
  private normalizeDirectTravelTime(key: "travelTime" | "bottomTravelTime") {
    const minimumTravelTime = this.getMinimumTravelTime();
    let value = this.timeStructure[key];
    if (value < 0) {
      value = this.mod60ToDisplayPrecision(value);
      if (value < minimumTravelTime) {
        value = 60;
      }
    } else if (value < minimumTravelTime) {
      value = minimumTravelTime;
    }
    this.timeStructure[key] = value;
  }

  private updateTravelTimeMinutes(key: "travelTime" | "bottomTravelTime", minutes: number) {
    // move the travel time to the given minutes while preserving the total
    // hours of the current value, so automatic changes stay continuous (e.g.
    // 60 → 59 or 130 → 127 instead of jumping to the bare minutes)
    const oldValue = this.timeStructure[key];
    const delta = this.mod60ToDisplayPrecision(minutes) - this.mod60ToDisplayPrecision(oldValue);
    const wrappedDelta = delta > 30 ? delta - 60 : delta < -30 ? delta + 60 : delta;
    let newValue = oldValue + wrappedDelta;
    if (newValue < this.getMinimumTravelTime()) {
      newValue = Math.max(this.getMinimumTravelTime(), this.mod60ToDisplayPrecision(newValue));
    }
    this.timeStructure[key] = newValue;
  }

  private setTravelTime(key: "travelTime" | "bottomTravelTime", minutes: number) {
    this.timeStructure[key] = Math.max(
      this.getMinimumTravelTime(),
      this.mod60ToDisplayPrecision(minutes),
    );
  }

  private onNodeTailDepartureTimeChanged(keys: LeftAndRightStructureKeys) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();

    this.enforceNonNegativeTime(keys.tailDepartureTime);

    if (this.symmetryStructure[keys.tailSymmetry]) {
      this.timeStructure[keys.tailArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailDepartureTime],
      );
    }
    if (!this.lockStructure[keys.headLock]) {
      this.timeStructure[keys.headArrivalTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headArrivalTime],
        );
        if (!this.symmetryStructure[keys.tailSymmetry]) {
          if (!this.lockStructure.travelTimeLock) {
            this.updateTravelTimeMinutes(
              keys.reverseTravelTime,
              this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
            );
          } else {
            this.timeStructure[keys.tailArrivalTime] = this.mod60ToDisplayPrecision(
              this.timeStructure[keys.headDepartureTime] +
                this.timeStructure[keys.reverseTravelTime],
            );
          }
        }
      } else {
        this.timeStructure[keys.headDepartureTime] = this.mod60ToDisplayPrecision(
          this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
        );
      }
    } else if (!this.lockStructure.travelTimeLock) {
      this.updateTravelTimeMinutes(
        keys.travelTime,
        this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime],
      );
      this.timeStructure[keys.headArrivalTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headArrivalTime],
        );
      }
      this.updateTravelTimeMinutes(
        keys.reverseTravelTime,
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
      );
    } else {
      this.showWarningTwoLocks = true;
    }

    this.updateTrainrunSectionTime();
    this.applyOffsetAndTransformTimeStructure();
  }

  private onNodeTailArrivalTimeChanged(keys: LeftAndRightStructureKeys) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();

    this.enforceNonNegativeTime(keys.tailArrivalTime);

    if (this.symmetryStructure[keys.tailSymmetry]) {
      this.timeStructure[keys.tailDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailArrivalTime],
      );
    }
    if (!this.lockStructure[keys.headLock]) {
      this.timeStructure[keys.headDepartureTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headDepartureTime],
        );
        if (!this.symmetryStructure[keys.tailSymmetry]) {
          if (!this.lockStructure.travelTimeLock) {
            this.updateTravelTimeMinutes(
              keys.travelTime,
              this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime],
            );
          } else {
            this.timeStructure[keys.tailDepartureTime] = this.mod60ToDisplayPrecision(
              this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.travelTime],
            );
          }
        }
      } else {
        this.timeStructure[keys.headArrivalTime] = this.mod60ToDisplayPrecision(
          this.timeStructure[keys.headDepartureTime] + this.timeStructure[keys.travelTime],
        );
      }
    } else if (!this.lockStructure.travelTimeLock) {
      this.updateTravelTimeMinutes(
        keys.travelTime,
        this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime],
      );
      this.updateTravelTimeMinutes(
        keys.reverseTravelTime,
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
      );
    } else {
      this.timeStructure[keys.headDepartureTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
      );
      this.showWarningTwoLocks = true;
    }

    this.updateTrainrunSectionTime();
    this.applyOffsetAndTransformTimeStructure();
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
    this.onNodeTailDepartureTimeChanged(leftToRightStructureKeys);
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
    this.onNodeTailArrivalTimeChanged(leftToRightStructureKeys);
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
    this.onNodeTailArrivalTimeChanged(rightToLeftStructureKeys);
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
    this.onNodeTailDepartureTimeChanged(rightToLeftStructureKeys);
  }

  /* Travel Time */
  onTravelTimeButtonPlus() {
    this.timeStructure.travelTime += this.getTimeButtonPlusStep(this.timeStructure.travelTime);
    this.highlightTravelTimeElement = false;
    this.onTravelTimeChanged();
  }

  onTravelTimeButtonMinus() {
    this.timeStructure.travelTime -= this.getTimeButtonMinusStep(this.timeStructure.travelTime);
    this.timeStructure.travelTime = Math.max(
      this.getMinimumTravelTime(),
      this.timeStructure.travelTime,
    );
    this.highlightTravelTimeElement = false;
    this.onTravelTimeChanged();
  }

  onTravelTimeChanged() {
    this.onDirectTravelTimeChanged(leftToRightStructureKeys, false);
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
    this.timeStructure.bottomTravelTime = Math.max(
      this.getMinimumTravelTime(),
      this.timeStructure.bottomTravelTime,
    );
    this.highlightTravelTimeElement = false;
    this.onBottomTravelTimeChanged();
  }

  onBottomTravelTimeChanged() {
    this.onDirectTravelTimeChanged(rightToLeftStructureKeys, true);
  }

  /**
   * Propagates a directly edited travel time (travelTime for a forward edit,
   * bottomTravelTime for a reverse edit).
   *
   * The anchored node keeps its times while the opposite node is recomputed
   * via the travel time: a forward edit anchors the tail departure, a reverse
   * edit anchors the head arrival. Only a locked opposite node re-anchors the
   * edit on the other side; node locks on the anchored side do not block the
   * edit. The two-locks warning is only shown when the travel time itself is
   * locked as well.
   */
  private onDirectTravelTimeChanged(keys: LeftAndRightStructureKeys, reverseEdit: boolean) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();

    this.normalizeDirectTravelTime(keys.travelTime);

    const tailSymmetry = this.symmetryStructure[keys.tailSymmetry];
    const headSymmetry = this.symmetryStructure[keys.headSymmetry];
    if (tailSymmetry && headSymmetry) {
      this.timeStructure[keys.reverseTravelTime] = this.timeStructure[keys.travelTime];
    }

    const headLock = this.lockStructure[keys.headLock];
    const tailLock = this.lockStructure[keys.tailLock];
    const oppositeNodeLocked = reverseEdit ? tailLock && !headLock : headLock && !tailLock;

    if (reverseEdit === oppositeNodeLocked) {
      this.timeStructure[keys.headArrivalTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
      );
    } else {
      this.timeStructure[keys.tailDepartureTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.travelTime],
      );
    }

    if (tailSymmetry) {
      this.timeStructure[keys.tailArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailDepartureTime],
      );
    }
    if (headSymmetry) {
      this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.headArrivalTime],
      );
    }

    if (tailSymmetry && headSymmetry) {
      this.updateTravelTimeMinutes(
        keys.reverseTravelTime,
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
      );
    } else if (tailSymmetry) {
      this.timeStructure[keys.headDepartureTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
      );
    } else {
      this.timeStructure[keys.tailArrivalTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.headDepartureTime] + this.timeStructure[keys.reverseTravelTime],
      );
    }

    if (this.lockStructure.travelTimeLock && (headLock || tailLock)) {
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
    this.symmetryStructure.leftSymmetry = symmetry;
    this.updateTrainrunSectionSymmetry();
  }

  onRightNodeSymmetryToggle(symmetry: boolean) {
    this.symmetryStructure.rightSymmetry = symmetry;
    this.updateTrainrunSectionSymmetry();
  }

  private updateTrainrunSectionSymmetry() {
    const {leftSection, rightSection} =
      this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
        this.selectedTrainrunSection,
        this.nodesOrdered,
      );
    const {leftSymmetry, rightSymmetry} = this.symmetryStructure;
    const modelLeftSymmetry = leftSection.getTailSymmetry();
    const modelRightSymmetry = rightSection.getHeadSymmetry();
    leftSection.setTailSymmetry(leftSymmetry);
    rightSection.setHeadSymmetry(rightSymmetry);

    // Asymmetry stops time propagation: if the right side is asymmetric and
    // times are propagated left-to-right, time propagation will stop at the
    // right arrival time and will not update the bottom half. We need to
    // propagate time starting from the asymmetric side towards the symmetric
    // side. A re-enabled side restores its symmetry from its arrival time.
    if (leftSymmetry && !modelLeftSymmetry) {
      this.showWarningTwoLocks = false;
      this.roundAllTimes();
      this.removeOffsetAndBackTransformTimeStructure();
      this.restoreTailNodeSymmetry(leftToRightStructureKeys, leftSection.getTailNode());
      this.updateTrainrunSectionTime();
      this.applyOffsetAndTransformTimeStructure();
    } else if (rightSymmetry && !modelRightSymmetry) {
      this.showWarningTwoLocks = false;
      this.roundAllTimes();
      this.removeOffsetAndBackTransformTimeStructure();
      this.restoreHeadNodeSymmetry(leftToRightStructureKeys);
      this.updateTrainrunSectionTime();
      this.applyOffsetAndTransformTimeStructure();
    } else {
      this.onDirectTravelTimeChanged(
        rightSymmetry ? leftToRightStructureKeys : rightToLeftStructureKeys,
        !rightSymmetry,
      );
    }

    TrainrunSectionValidator.validateOneSection(leftSection.trainrunSection);
    TrainrunSectionValidator.validateOneSection(rightSection.trainrunSection);

    this.trainrunSectionService.trainrunSectionsUpdated();
  }

  /**
   * Restores symmetry on the tail node. The tail arrival time is kept and the
   * tail departure time is mirrored to it — except at a non-stop transit,
   * where the arrival is dictated by the incoming section's restored
   * departure: there the departure is kept and the arrival is mirrored. The
   * head times follow from the (unchanged) forward travel time; the reverse
   * travel time absorbs the difference.
   */
  private restoreTailNodeSymmetry(keys: LeftAndRightStructureKeys, tailNode: Node) {
    if (tailNode.isNonStop(this.selectedTrainrunSection)) {
      this.timeStructure[keys.tailArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailDepartureTime],
      );
    } else {
      this.timeStructure[keys.tailDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailArrivalTime],
      );
    }
    this.timeStructure[keys.headArrivalTime] = this.mod60ToDisplayPrecision(
      this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
    );
    if (this.symmetryStructure[keys.headSymmetry]) {
      this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.headArrivalTime],
      );
    }
    this.setTravelTime(
      keys.reverseTravelTime,
      this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
    );
  }

  /**
   * Restores symmetry on the head node: the head arrival time is kept and the
   * head departure time is mirrored to it. The tail departure time is mirrored
   * as well when the tail is symmetric; an asymmetric tail keeps its times and
   * absorbs changes into its arrival time or the reverse travel time,
   * depending on the travel time lock.
   */
  private restoreHeadNodeSymmetry(keys: LeftAndRightStructureKeys) {
    this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
      this.timeStructure[keys.headArrivalTime],
    );
    if (this.symmetryStructure[keys.tailSymmetry]) {
      this.timeStructure[keys.tailDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure[keys.tailArrivalTime],
      );
    }
    this.setTravelTime(
      keys.travelTime,
      this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime],
    );
    if (this.symmetryStructure[keys.tailSymmetry]) {
      this.setTravelTime(
        keys.reverseTravelTime,
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
      );
    } else if (this.lockStructure.travelTimeLock) {
      this.timeStructure[keys.tailArrivalTime] = this.mod60ToDisplayPrecision(
        this.timeStructure[keys.headDepartureTime] + this.timeStructure[keys.reverseTravelTime],
      );
    } else {
      this.setTravelTime(
        keys.reverseTravelTime,
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
      );
    }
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
      return;
    }

    this.trainrunSectionService.setTimeStructureToTrainrunSections(
      this.timeStructure,
      this.selectedTrainrunSection,
      this.filterService.getTimeDisplayPrecision(),
    );
  }
}
