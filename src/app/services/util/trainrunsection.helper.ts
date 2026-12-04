import {
  DirectedTrainrunSectionProxy,
  TrainrunIterator,
  UntilNodeTrainrunIterator,
} from "./trainrun.iterator";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {Node} from "../../models/node.model";
import {GeneralViewFunctions} from "../../view/util/generalViewFunctions";
import {MathUtils} from "../../utils/math";
import {TrainrunSectionText} from "../../data-structures/technical.data.structures";
import {TrainrunService} from "../data/trainrun.service";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {
  LeftAndRightLockStructure,
  LeftAndRightTimeStructure,
} from "../data/trainrun-section-times.service";

export enum LeftAndRightElement {
  LeftDeparture,
  LeftArrival,
  RightDeparture,
  RightArrival,
  TravelTime,
  BottomTravelTime,
  LeftRightTrainrunName,
  RightLeftTrainrunName,
}

export class TrainrunsectionHelper {
  constructor(private trainrunService: TrainrunService) {}

  static getMinimumTravelTime(precision: number): number {
    return 1.0 / Math.pow(10, precision);
  }

  static enforceMinimumTravelTime(travelTime: number, precision: number): number {
    return Math.max(TrainrunsectionHelper.getMinimumTravelTime(precision), travelTime);
  }

  static getSymmetricTime(time: number) {
    return time === 0 ? 0 : 60 - time;
  }

  static getDefaultTimeStructure(
    timeStructure: LeftAndRightTimeStructure,
  ): LeftAndRightTimeStructure {
    return {
      leftDepartureTime: timeStructure.leftDepartureTime,
      leftArrivalTime: timeStructure.leftArrivalTime,
      rightDepartureTime: 0,
      rightArrivalTime: 0,
      travelTime: 0,
      bottomTravelTime: 0,
      stopTime: 0,
      bottomStopTime: 0,
    };
  }

  static getLastSectionTravelTime(
    totalTravelTime: number,
    summedTravelTime: number,
    precision = TrainrunSectionService.TIME_PRECISION,
  ): number {
    return TrainrunsectionHelper.enforceMinimumTravelTime(
      MathUtils.round(totalTravelTime - summedTravelTime, precision),
      precision,
    );
  }

  static getSectionDistributedTravelTime(
    trsTravelTime: number,
    travelTimeFactor: number,
    precision = TrainrunSectionService.TIME_PRECISION,
  ): number {
    return TrainrunsectionHelper.enforceMinimumTravelTime(
      MathUtils.round(trsTravelTime * travelTimeFactor, precision),
      precision,
    );
  }

  getLeftBetriebspunkt(trainrunSection: TrainrunSection): string[] {
    const nextStopLeftNode = this.getNextStopLeftNode(trainrunSection);
    return [nextStopLeftNode.getBetriebspunktName(), "(" + nextStopLeftNode.getFullName() + ")"];
  }

  getRightBetriebspunkt(trainrunSection: TrainrunSection): string[] {
    const nextStopRightNode = this.getNextStopRightNode(trainrunSection);
    return [nextStopRightNode.getBetriebspunktName(), "(" + nextStopRightNode.getFullName() + ")"];
  }

  getLeftRightSections(trainrunSection: TrainrunSection, orderedNodes: [] | [Node, Node]) {
    let lastLeftNode: Node, lastRightNode: Node;
    if (orderedNodes.length > 0) {
      [lastLeftNode, lastRightNode] = orderedNodes;
    } else {
      const bothLastNonStopTransitNodes =
        this.trainrunService.getBothLastNonStopNodes(trainrunSection);

      const startForwardBackwardNode = GeneralViewFunctions.getStartForwardAndBackwardNode(
        bothLastNonStopTransitNodes.lastNonStopNode1,
        bothLastNonStopTransitNodes.lastNonStopNode2,
      );
      lastLeftNode = startForwardBackwardNode.startForwardNode;
      lastRightNode = startForwardBackwardNode.startBackwardNode;
    }

    // We know trainrunSection is somewhere in-between leftNode and rightNode.
    // Find matching sections by iterating source-to-target and then
    // target-to-source.
    let leftSection: TrainrunSection, rightSection: TrainrunSection;
    for (const startNode of [trainrunSection.getSourceNode(), trainrunSection.getTargetNode()]) {
      const iterator = new TrainrunIterator(null, startNode, trainrunSection);
      for (const {node, trainrunSection: ts} of iterator) {
        if (node === lastRightNode) {
          if (rightSection) {
            throw new Error("Right node found twice");
          }
          rightSection = ts;
          break;
        }
        if (node === lastLeftNode) {
          if (leftSection) {
            throw new Error("Left node found twice");
          }
          leftSection = ts;
          break;
        }
      }
    }

    if (!leftSection || !rightSection) {
      throw new Error("Left and right nodes not found in trainrun");
    }

    return {
      leftSection: leftSection,
      rightSection: rightSection,
      lastLeftNode: lastLeftNode,
      lastRightNode: lastRightNode,
    };
  }

  getLeftRightDirectedSectionProxies(
    trainrunSection: TrainrunSection,
    orderedNodes: [] | [Node, Node],
  ) {
    const {leftSection, rightSection, lastLeftNode, lastRightNode} = this.getLeftRightSections(
      trainrunSection,
      orderedNodes,
    );

    return {
      leftSection: new DirectedTrainrunSectionProxy(
        leftSection,
        leftSection.getSourceNode().getId() === lastLeftNode.getId()
          ? "sourceToTarget"
          : "targetToSource",
      ),
      rightSection: new DirectedTrainrunSectionProxy(
        rightSection,
        rightSection.getTargetNode().getId() === lastRightNode.getId()
          ? "sourceToTarget"
          : "targetToSource",
      ),
    };
  }

  /**
   * Return an iterator visiting a subset of the trainrun in the given
   * direction.
   *
   * If orderedNodes is empty, the last two expanded stop nodes enclosing the
   * trainrun section are picked.
   */
  getLeftRightIterator(
    trainrunSection: TrainrunSection,
    orderedNodes: [] | [Node, Node],
    direction: "leftToRight" | "rightToLeft",
  ): TrainrunIterator {
    const {leftSection, rightSection, lastLeftNode, lastRightNode} = this.getLeftRightSections(
      trainrunSection,
      orderedNodes,
    );

    let startSection: TrainrunSection;
    let startNode: Node, endNode: Node;
    switch (direction) {
      case "leftToRight":
        startSection = leftSection;
        startNode = lastLeftNode;
        endNode = lastRightNode;
        break;
      case "rightToLeft":
        startSection = rightSection;
        startNode = lastRightNode;
        endNode = lastLeftNode;
        break;
    }

    return new UntilNodeTrainrunIterator(startNode, startSection, endNode);
  }

  getLeftAndRightLock(
    trainrunSection: TrainrunSection,
    orderedNodes: [] | [Node, Node],
  ): LeftAndRightLockStructure {
    const {leftSection, rightSection} = this.getLeftRightDirectedSectionProxies(
      trainrunSection,
      orderedNodes,
    );
    return {
      leftLock: leftSection.getTailDepartureLock() || leftSection.getTailArrivalLock(),
      rightLock: rightSection.getHeadDepartureLock() || rightSection.getHeadArrivalLock(),
      travelTimeLock: trainrunSection.getTravelTimeLock(),
    };
  }

  mapSelectedTimeElement(
    trainrunSectionSelectedText: TrainrunSectionText,
    trainrunSection: TrainrunSection,
    forward: boolean,
  ): LeftAndRightElement | undefined {
    const nextStopLeftNode = this.getNextStopLeftNode(trainrunSection);
    const sourceNodeid = trainrunSection.getSourceNode().getId();
    const targetNodeid = trainrunSection.getTargetNode().getId();

    switch (trainrunSectionSelectedText) {
      case TrainrunSectionText.SourceDeparture:
        return sourceNodeid === nextStopLeftNode.getId()
          ? LeftAndRightElement.LeftDeparture
          : LeftAndRightElement.RightDeparture;

      case TrainrunSectionText.SourceArrival:
        return sourceNodeid === nextStopLeftNode.getId()
          ? LeftAndRightElement.LeftArrival
          : LeftAndRightElement.RightArrival;

      case TrainrunSectionText.TargetDeparture:
        return targetNodeid === nextStopLeftNode.getId()
          ? LeftAndRightElement.LeftDeparture
          : LeftAndRightElement.RightDeparture;

      case TrainrunSectionText.TargetArrival:
        return targetNodeid === nextStopLeftNode.getId()
          ? LeftAndRightElement.LeftArrival
          : LeftAndRightElement.RightArrival;

      case TrainrunSectionText.TrainrunSectionName:
        if (forward === undefined) {
          return nextStopLeftNode.getId()
            ? LeftAndRightElement.LeftRightTrainrunName
            : LeftAndRightElement.RightLeftTrainrunName;
        }
        return sourceNodeid === nextStopLeftNode.getId()
          ? forward
            ? LeftAndRightElement.LeftRightTrainrunName
            : LeftAndRightElement.RightLeftTrainrunName
          : forward
            ? LeftAndRightElement.RightLeftTrainrunName
            : LeftAndRightElement.LeftRightTrainrunName;

      case TrainrunSectionText.TrainrunSectionTravelTime:
        return sourceNodeid === nextStopLeftNode.getId() || trainrunSection.areTravelTimesEqual()
          ? LeftAndRightElement.TravelTime
          : LeftAndRightElement.BottomTravelTime;

      case TrainrunSectionText.TrainrunSectionBackwardTravelTime:
        return targetNodeid === nextStopLeftNode.getId() || trainrunSection.areTravelTimesEqual()
          ? LeftAndRightElement.TravelTime
          : LeftAndRightElement.BottomTravelTime;
    }
    return undefined;
  }

  getLeftAndRightTimes(
    trainrunSection: TrainrunSection,
    orderedNodes: [] | [Node, Node],
  ): LeftAndRightTimeStructure {
    const {leftSection, rightSection} = this.getLeftRightDirectedSectionProxies(
      trainrunSection,
      orderedNodes,
    );

    let cumulativeTravelTime: number;
    let cumulativeBottomTravelTime: number;
    if (orderedNodes.length > 0) {
      cumulativeTravelTime = leftSection.getTravelTime();
      cumulativeBottomTravelTime = leftSection.getReverseTravelTime();
    } else {
      cumulativeTravelTime = this.trainrunService.getCumulativeTravelTime(
        trainrunSection,
        leftSection.direction,
      );
      cumulativeBottomTravelTime = this.trainrunService.getCumulativeTravelTime(
        trainrunSection,
        rightSection.direction === "sourceToTarget" ? "targetToSource" : "sourceToTarget",
      );
    }

    const totalForwardDuration = rightSection.getHeadArrival() - leftSection.getTailDeparture();
    const totalBackwardDuration = leftSection.getTailArrival() - rightSection.getHeadDeparture();

    return {
      leftDepartureTime: leftSection.getTailDeparture(),
      leftArrivalTime: leftSection.getTailArrival(),
      rightDepartureTime: rightSection.getHeadDeparture(),
      rightArrivalTime: rightSection.getHeadArrival(),
      travelTime: cumulativeTravelTime,
      bottomTravelTime: cumulativeBottomTravelTime,
      stopTime: MathUtils.mod60(totalForwardDuration - cumulativeTravelTime),
      bottomStopTime: MathUtils.mod60(totalBackwardDuration - cumulativeBottomTravelTime),
    };
  }

  getLeftAndRightSymmetries(trainrunSection: TrainrunSection, orderedNodes: [] | [Node, Node]) {
    const {leftSection, rightSection} = this.getLeftRightDirectedSectionProxies(
      trainrunSection,
      orderedNodes,
    );
    return {
      leftSymmetry: leftSection.getTailSymmetry(),
      rightSymmetry: rightSection.getHeadSymmetry(),
    };
  }

  getNextStopLeftNode(trainrunSection: TrainrunSection): Node {
    const bothLastNonStopNodes = this.trainrunService.getBothLastNonStopNodes(trainrunSection);
    return GeneralViewFunctions.getLeftOrTopNode(
      bothLastNonStopNodes.lastNonStopNode1,
      bothLastNonStopNodes.lastNonStopNode2,
    );
  }

  getNextStopRightNode(trainrunSection: TrainrunSection): Node {
    const bothLastNonStopNodes = this.trainrunService.getBothLastNonStopNodes(trainrunSection);
    return GeneralViewFunctions.getRightOrBottomNode(
      bothLastNonStopNodes.lastNonStopNode1,
      bothLastNonStopNodes.lastNonStopNode2,
    );
  }

  static isTargetRightOrBottom(trainrunSection: TrainrunSection): boolean {
    const sourceNode = trainrunSection.getSourceNode();
    const targetNode = trainrunSection.getTargetNode();

    return GeneralViewFunctions.getRightOrBottomNode(sourceNode, targetNode) === targetNode;
  }

  static getTravelTimeForSectionGroup(trainrunSections: TrainrunSection[]): number {
    if (trainrunSections.length === 1) {
      return trainrunSections[0].getTravelTime();
    }

    return trainrunSections.reduce((sum, section, index) => {
      let sectionTime = section.getTravelTime();

      // Add stop time at intermediate nodes (all except the last section)
      if (index < trainrunSections.length - 1) {
        const nextSection = trainrunSections[index + 1];
        const stopTime = Math.abs(
          nextSection.getSourceDepartureConsecutiveTime() -
            section.getTargetArrivalConsecutiveTime(),
        );
        sectionTime += stopTime;
      }

      return sum + sectionTime;
    }, 0);
  }

  static getBackwardTravelTimeForSectionGroup(trainrunSections: TrainrunSection[]): number {
    if (trainrunSections.length === 1) {
      return trainrunSections[0].getBackwardTravelTime();
    }

    return trainrunSections.reduce((sum, section, index) => {
      let sectionTime = section.getBackwardTravelTime();

      // Add stop time at intermediate nodes (all except the last section)
      if (index < trainrunSections.length - 1) {
        const nextSection = trainrunSections[index + 1];
        const stopTime = Math.abs(
          section.getTargetDepartureConsecutiveTime() -
            nextSection.getSourceArrivalConsecutiveTime(),
        );
        sectionTime += stopTime;
      }

      return sum + sectionTime;
    }, 0);
  }

  static getStopSectionsFromGroup(trainrunSections: TrainrunSection[]): TrainrunSection[] {
    // Count non-stop collapsed source nodes
    // Note: in this context, all intermediate sections are collapsed
    return trainrunSections
      .slice(1) // skip first section
      .filter((section) => !section.getSourceNode().isNonStop(section));
  }
}
