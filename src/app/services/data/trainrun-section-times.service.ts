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
    this.timeStructure = Object.assign({}, this.originalTimeStructure);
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

  public hasTimeWarning(key: keyof LeftAndRightTimeStructure): boolean {
    if (!this.isSingleSection()) {
      return false;
    }
    const {leftSection} = this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    const section = leftSection.trainrunSection;
    const sourceOnLeft = leftSection.direction === "sourceToTarget";
    const storedWarnings = {
      leftDepartureTime: Boolean(leftSection.getTailDepartureDto().warning),
      leftArrivalTime: Boolean(leftSection.getTailArrivalDto().warning),
      rightDepartureTime: Boolean(leftSection.getHeadDepartureDto().warning),
      rightArrivalTime: Boolean(leftSection.getHeadArrivalDto().warning),
      travelTime: sourceOnLeft
        ? section.hasTravelTimeWarning()
        : section.hasBackwardTravelTimeWarning(),
      bottomTravelTime: sourceOnLeft
        ? section.hasBackwardTravelTimeWarning()
        : section.hasTravelTimeWarning(),
    };
    return storedWarnings[key];
  }

  public getNodesOrdered(): [] | [Node, Node] {
    return this.nodesOrdered;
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
      this.timeStructure[keys.headArrivalTime] = MathUtils.mod60(
        this.timeStructure[keys.tailDepartureTime] + this.timeStructure[keys.travelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headDepartureTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headArrivalTime],
        );
        if (!this.symmetryStructure[keys.tailSymmetry]) {
          if (!this.lockStructure[keys.tailLock]) {
            this.timeStructure[keys.tailArrivalTime] = MathUtils.mod60(
              this.timeStructure[keys.headDepartureTime] +
                this.timeStructure[keys.reverseTravelTime],
            );
          } else if (!this.lockStructure.travelTimeLock) {
            this.updateTravelTimeMinutes(
              keys.reverseTravelTime,
              this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime],
            );
          } else {
            this.showWarningTwoLocks = true;
          }
        }
      } else {
        this.timeStructure[keys.headDepartureTime] = MathUtils.mod60(
          this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
        );
      }
    } else {
      this.updateTravelTimesOrWarn(keys, keys.travelTime);
    }
    this.finishDirectTimeChange(keys.tailDepartureTime);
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
      this.timeStructure[keys.headDepartureTime] = MathUtils.mod60(
        this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.reverseTravelTime],
      );
      if (this.symmetryStructure[keys.headSymmetry]) {
        this.timeStructure[keys.headArrivalTime] = TrainrunsectionHelper.getSymmetricTime(
          this.timeStructure[keys.headDepartureTime],
        );
        if (!this.symmetryStructure[keys.tailSymmetry]) {
          if (!this.lockStructure[keys.tailLock]) {
            this.timeStructure[keys.tailDepartureTime] = MathUtils.mod60(
              this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.travelTime],
            );
          } else if (!this.lockStructure.travelTimeLock) {
            this.updateTravelTimeMinutes(
              keys.travelTime,
              this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime],
            );
          } else {
            this.showWarningTwoLocks = true;
          }
        }
      } else {
        this.timeStructure[keys.headArrivalTime] = MathUtils.mod60(
          this.timeStructure[
            this.isSingleSection() ? keys.tailDepartureTime : keys.headDepartureTime
          ] + this.timeStructure[keys.travelTime],
        );
      }
    } else {
      this.updateTravelTimesOrWarn(keys, keys.reverseTravelTime);
    }
    this.finishDirectTimeChange(keys.tailArrivalTime);
  }

  private updateTravelTimesOrWarn(
    keys: LeftAndRightStructureKeys,
    travelTimeKey: "travelTime" | "bottomTravelTime",
  ) {
    if (this.lockStructure.travelTimeLock) {
      this.showWarningTwoLocks = true;
      return;
    }
    const updateTravelTime = (key: "travelTime" | "bottomTravelTime") => {
      const minutes =
        key === keys.travelTime
          ? this.timeStructure[keys.headArrivalTime] - this.timeStructure[keys.tailDepartureTime]
          : this.timeStructure[keys.tailArrivalTime] - this.timeStructure[keys.headDepartureTime];
      this.updateTravelTimeMinutes(key, minutes);
    };
    updateTravelTime(travelTimeKey);
    if (!this.isSingleSection() || this.symmetryStructure[keys.tailSymmetry]) {
      const reverseTravelTimeKey =
        travelTimeKey === keys.travelTime ? keys.reverseTravelTime : keys.travelTime;
      updateTravelTime(reverseTravelTimeKey);
    }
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
    this.timeStructure.travelTime = Math.max(1, this.timeStructure.travelTime);
    this.highlightTravelTimeElement = false;
    this.onTravelTimeChanged();
  }

  onTravelTimeChanged() {
    this.onDirectTravelTimeChanged(leftToRightStructureKeys);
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
    this.timeStructure.bottomTravelTime = Math.max(1, this.timeStructure.bottomTravelTime);
    this.highlightTravelTimeElement = false;
    this.onBottomTravelTimeChanged();
  }

  onBottomTravelTimeChanged() {
    this.onDirectTravelTimeChanged(rightToLeftStructureKeys);
  }

  private onDirectTravelTimeChanged(keys: LeftAndRightStructureKeys, directEdit = true) {
    this.showWarningTwoLocks = false;
    this.roundAllTimes();
    this.removeOffsetAndBackTransformTimeStructure();

    if (
      directEdit &&
      keys === rightToLeftStructureKeys &&
      !this.lockStructure.rightLock &&
      this.isSingleSection()
    ) {
      this.updateRightSideForBackwardTravelTime();
      this.finishDirectTimeChange(keys.travelTime);
      return;
    }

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

    if (directEdit) {
      this.finishDirectTimeChange(keys.travelTime);
    } else {
      this.enforceEnabledSymmetries();
      if (this.isSingleSection()) {
        this.updateSingleTrainrunSectionTime();
      } else {
        this.updateTrainrunSectionTime();
      }
      this.applyOffsetAndTransformTimeStructure();
    }
  }

  private updateRightSideForBackwardTravelTime() {
    // For a backward travel-time edit, calculate the unlocked right side first.
    // Both nodes symmetric: use the same travel time in both directions.
    if (this.areBothSidesSymmetric()) {
      this.timeStructure.travelTime = this.timeStructure.bottomTravelTime;
    }
    this.timeStructure.rightDepartureTime = MathUtils.mod60(
      this.timeStructure.leftArrivalTime - this.timeStructure.bottomTravelTime,
    );
    // Right node is asymmetric: keep its arrival unchanged and stop here.
    if (!this.symmetryStructure.rightSymmetry) {
      return;
    }

    // Right symmetric: calculate the arrival by mirroring the departure.
    this.timeStructure.rightArrivalTime = TrainrunsectionHelper.getSymmetricTime(
      this.timeStructure.rightDepartureTime,
    );
    // Left symmetric: its times remain unchanged.
    if (this.symmetryStructure.leftSymmetry) {
      return;
    }
    // Left asymmetric and unlocked: adjust its departure.
    if (!this.lockStructure.leftLock) {
      this.timeStructure.leftDepartureTime = MathUtils.mod60(
        this.timeStructure.rightArrivalTime - this.timeStructure.travelTime,
      );
    } else {
      // Left asymmetric and locked: calculate the forward travel time instead.
      this.updateTravelTimeMinutes(
        "travelTime",
        this.timeStructure.rightArrivalTime - this.timeStructure.leftDepartureTime,
      );
    }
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
    if (this.nodesOrdered.length > 0) {
      const leftIsSource =
        this.nodesOrdered[0].getId() === this.selectedTrainrunSection.getSourceNode().getId();
      this.trainrunSectionService.updateTrainrunSectionTimeLock(
        this.selectedTrainrunSection.getId(),
        leftIsSource ? this.lockStructure.leftLock : this.lockStructure.rightLock,
        leftIsSource ? this.lockStructure.rightLock : this.lockStructure.leftLock,
        this.lockStructure.travelTimeLock,
        true,
      );
      return;
    }

    const leftRight = this.trainrunSectionHelper.getLeftRightSections(this.selectedTrainrunSection);

    this.trainrunSectionService.updateTrainrunSectionTimeLock(
      leftRight.leftSection.getId(),
      this.trainrunSectionHelper.getSourceLock(this.lockStructure, leftRight.leftSection),
      this.trainrunSectionHelper.getTargetLock(this.lockStructure, leftRight.leftSection),
      this.lockStructure.travelTimeLock,
      true,
    );

    this.trainrunSectionService.updateTrainrunSectionTimeLock(
      leftRight.rightSection.getId(),
      this.trainrunSectionHelper.getSourceLock(this.lockStructure, leftRight.rightSection),
      this.trainrunSectionHelper.getTargetLock(this.lockStructure, leftRight.rightSection),
      undefined,
      true,
    );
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
    leftSection.setTailSymmetry(leftSymmetry);
    rightSection.setHeadSymmetry(rightSymmetry);

    // Asymmetry stops time propagation: if the right side is asymmetric and
    // times are propagated left-to-right, time propagation will stop at the
    // right arrival time and will not update the bottom half. We need to
    // propagate time starting from the asymmetric side towards the symmetric
    // side.
    if (rightSymmetry) {
      this.onDirectTravelTimeChanged(leftToRightStructureKeys, false);
    } else {
      this.onDirectTravelTimeChanged(rightToLeftStructureKeys, false);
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
    const nextStopRightNodeId = this.trainrunSectionHelper
      .getNextStopRightNode(trainrunSection, this.nodesOrdered)
      .getId();
    this.trainrunSectionService.propagateTimeAlongTrainrun(
      trainrunSection.getId(),
      nextStopRightNodeId,
    );
    this.loadPerlenketteService.render();
  }

  onPropagateTimeRight(trainrunSection: TrainrunSection) {
    const nextStopLeftNodeId = this.trainrunSectionHelper
      .getNextStopLeftNode(trainrunSection, this.nodesOrdered)
      .getId();
    this.trainrunSectionService.propagateTimeAlongTrainrun(
      trainrunSection.getId(),
      nextStopLeftNodeId,
    );
    this.loadPerlenketteService.render();
  }

  applyOffsetAndTransformTimeStructure() {
    this.originalTimeStructure = this.trainrunSectionHelper.getLeftAndRightTimes(
      this.selectedTrainrunSection,
      this.nodesOrdered,
    );
    this.timeStructure = Object.assign({}, this.originalTimeStructure);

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
    const {leftSection, rightSection} = this.trainrunSectionHelper.getLeftRightSections(
      this.selectedTrainrunSection,
    );
    return leftSection === rightSection;
  }

  private areBothSidesSymmetric(): boolean {
    return this.symmetryStructure.leftSymmetry && this.symmetryStructure.rightSymmetry;
  }

  private hasLockedTimeChanged(edited: keyof LeftAndRightTimeStructure): boolean {
    // Detect changes to locked values compared with the original times.
    // For a node edit, neither time at that node is checked against its node lock.
    // For a travel-time edit, the edited value is ignored; the opposite travel time
    // is also ignored when both nodes are symmetric.
    // Other locked values are checked.
    const changed = (key: keyof LeftAndRightTimeStructure) =>
      Math.abs(this.timeStructure[key] - this.originalTimeStructure[key]) > 1e-6;
    const isLeftEdit = edited === "leftArrivalTime" || edited === "leftDepartureTime";
    const isRightEdit = edited === "rightArrivalTime" || edited === "rightDepartureTime";
    const isTravelEdit = edited === "travelTime" || edited === "bottomTravelTime";
    return (
      (this.lockStructure.leftLock &&
        !isLeftEdit &&
        (changed("leftArrivalTime") || changed("leftDepartureTime"))) ||
      (this.lockStructure.rightLock &&
        !isRightEdit &&
        (changed("rightArrivalTime") || changed("rightDepartureTime"))) ||
      (this.lockStructure.travelTimeLock &&
        ((!isTravelEdit && (changed("travelTime") || changed("bottomTravelTime"))) ||
          (isTravelEdit &&
            !this.areBothSidesSymmetric() &&
            changed(edited === "travelTime" ? "bottomTravelTime" : "travelTime"))))
    );
  }

  private areTimesInconsistent(): boolean {
    const differentMinutes = (difference: number) =>
      Math.min(MathUtils.mod60(difference), MathUtils.mod60(-difference)) > 1e-6;
    return (
      differentMinutes(
        this.timeStructure.leftDepartureTime +
          this.timeStructure.travelTime -
          this.timeStructure.rightArrivalTime,
      ) ||
      differentMinutes(
        this.timeStructure.rightDepartureTime +
          this.timeStructure.bottomTravelTime -
          this.timeStructure.leftArrivalTime,
      ) ||
      (this.symmetryStructure.leftSymmetry &&
        differentMinutes(
          this.timeStructure.leftArrivalTime + this.timeStructure.leftDepartureTime,
        )) ||
      (this.symmetryStructure.rightSymmetry &&
        differentMinutes(
          this.timeStructure.rightArrivalTime + this.timeStructure.rightDepartureTime,
        ))
    );
  }

  private enforceEnabledSymmetries() {
    if (!this.isSingleSection()) {
      return;
    }

    if (this.symmetryStructure.leftSymmetry) {
      this.timeStructure.leftDepartureTime = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure.leftArrivalTime,
      );
    }
    if (this.symmetryStructure.rightSymmetry) {
      this.timeStructure.rightDepartureTime = TrainrunsectionHelper.getSymmetricTime(
        this.timeStructure.rightArrivalTime,
      );
    }
    if (this.areBothSidesSymmetric()) {
      this.timeStructure.bottomTravelTime = this.timeStructure.travelTime;
    }

    this.showWarningTwoLocks ||= this.areTimesInconsistent();
  }

  private restoreLockedTimeChanges(edited: keyof LeftAndRightTimeStructure) {
    const isLeftEdit = edited === "leftArrivalTime" || edited === "leftDepartureTime";
    const isRightEdit = edited === "rightArrivalTime" || edited === "rightDepartureTime";
    const isTravelEdit = edited === "travelTime" || edited === "bottomTravelTime";

    if (this.lockStructure.leftLock && !isLeftEdit) {
      this.timeStructure.leftArrivalTime = this.originalTimeStructure.leftArrivalTime;
      this.timeStructure.leftDepartureTime = this.originalTimeStructure.leftDepartureTime;
    }
    if (this.lockStructure.rightLock && !isRightEdit) {
      this.timeStructure.rightArrivalTime = this.originalTimeStructure.rightArrivalTime;
      this.timeStructure.rightDepartureTime = this.originalTimeStructure.rightDepartureTime;
    }
    if (this.lockStructure.travelTimeLock) {
      if (!isTravelEdit) {
        this.timeStructure.travelTime = this.originalTimeStructure.travelTime;
        this.timeStructure.bottomTravelTime = this.originalTimeStructure.bottomTravelTime;
      } else if (!this.areBothSidesSymmetric()) {
        const oppositeTravelTime = edited === "travelTime" ? "bottomTravelTime" : "travelTime";
        this.timeStructure[oppositeTravelTime] = this.originalTimeStructure[oppositeTravelTime];
      }
    }
  }

  private finishDirectTimeChange(edited: keyof LeftAndRightTimeStructure) {
    if (!this.isSingleSection()) {
      // Non-stop chains retain their existing calculation and distribution.
      this.updateTrainrunSectionTime();
      this.applyOffsetAndTransformTimeStructure();
      return;
    }

    const lockedTimeChanged = this.hasLockedTimeChanged(edited);
    if (lockedTimeChanged) {
      this.restoreLockedTimeChanges(edited);
    }
    if (lockedTimeChanged || this.areTimesInconsistent()) {
      this.showWarningTwoLocks = true;
      const {leftSection} = this.trainrunSectionHelper.getLeftRightDirectedSectionProxies(
        this.selectedTrainrunSection,
        this.nodesOrdered,
      );
      // The chain update recalculates arrivals; save directly to preserve the conflicting input.
      this.trainrunSectionService.setTimeStructureToSingleTrainrunSection(
        leftSection,
        this.timeStructure,
      );
      this.trainrunSectionService.trainrunSectionsUpdated();
    } else {
      this.showWarningTwoLocks = false;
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
      return;
    }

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
  }
}
