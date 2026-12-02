import {DataService} from "../data/data.service";
import {NodeService} from "../data/node.service";
import {ResourceService} from "../data/resource.service";
import {TrainrunService} from "../data/trainrun.service";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {BaseDataService} from "../data/basedata.service";
import {NoteService} from "../data/note.service";
import {DirectedTrainrunSectionProxy} from "../util/trainrun.iterator";
import {LogService} from "../../logger/log.service";
import {LogPublishersService} from "../../logger/log.publishers.service";
import {LabelGroupService} from "../data/labelgroup.service";
import {LabelService} from "./label.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "../data/netzgrafikColoring.service";
import {TrainrunSectionTimesService} from "./trainrun-section-times.service";
import {LoadPerlenketteService} from "../../perlenkette/service/load-perlenkette.service";
import {Direction} from "../../data-structures/business.data.structures";

describe("TrainrunSectionTimesService", () => {
  let dataService: DataService;
  let nodeService: NodeService;
  let resourceService: ResourceService;
  let trainrunService: TrainrunService;
  let trainrunSectionService: TrainrunSectionService;
  let baseDataService: BaseDataService;
  let noteService: NoteService;
  let logService: LogService;
  let logPublishersService: LogPublishersService;
  let labelGroupService: LabelGroupService;
  let labelService: LabelService;
  let filterService: FilterService;
  let netzgrafikColoringService: NetzgrafikColoringService;
  let loadPerlenketteService: LoadPerlenketteService;
  let trainrunSectionTimesService: TrainrunSectionTimesService;

  beforeEach(() => {
    baseDataService = new BaseDataService();
    resourceService = new ResourceService();
    logPublishersService = new LogPublishersService();
    logService = new LogService(logPublishersService);
    labelGroupService = new LabelGroupService();
    labelService = new LabelService(labelGroupService);
    filterService = new FilterService(labelService, labelGroupService);
    trainrunService = new TrainrunService(logService, labelService, filterService);
    trainrunSectionService = new TrainrunSectionService(trainrunService, filterService);
    nodeService = new NodeService(
      resourceService,
      trainrunService,
      trainrunSectionService,
      labelService,
      filterService,
    );
    noteService = new NoteService(labelService, filterService);
    netzgrafikColoringService = new NetzgrafikColoringService();
    dataService = new DataService(
      resourceService,
      nodeService,
      trainrunSectionService,
      trainrunService,
      baseDataService,
      noteService,
      labelService,
      labelGroupService,
      filterService,
      netzgrafikColoringService,
    );
    loadPerlenketteService = new LoadPerlenketteService(
      trainrunService,
      trainrunSectionService,
      nodeService,
      filterService,
    );
    trainrunSectionTimesService = new TrainrunSectionTimesService(
      trainrunService,
      trainrunSectionService,
      filterService,
      loadPerlenketteService,
    );

    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
  });

  describe("getTimeStructure", () => {
    const testCases = [
      {
        name: "single section, source on the left",
        id: 1,
        expectedTimeStructure: {
          leftDepartureTime: 12,
          leftArrivalTime: 48,
          rightDepartureTime: 38,
          rightArrivalTime: 22,
          travelTime: 10,
          bottomTravelTime: 10,
        },
      },
      {
        name: "single section, source on the right",
        id: 7,
        expectedTimeStructure: {
          leftDepartureTime: 50,
          leftArrivalTime: 10,
          rightDepartureTime: 0,
          rightArrivalTime: 0,
          travelTime: 10,
          bottomTravelTime: 10,
        },
      },
      {
        name: "multiple sections, source on the left",
        id: 4,
        expectedTimeStructure: {
          leftDepartureTime: 0,
          leftArrivalTime: 0,
          rightDepartureTime: 11,
          rightArrivalTime: 49,
          travelTime: 49,
          bottomTravelTime: 49,
        },
      },
    ];

    for (const {name, id, expectedTimeStructure} of testCases) {
      it(`${name} (section ${id})`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(id);
        trainrunSectionTimesService.setTrainrunSection(ts);
        const timeStructure = trainrunSectionTimesService.getTimeStructure();
        expect(timeStructure).toEqual(expectedTimeStructure);
      });
    }
  });

  describe("update", () => {
    const trainrunSectionId = 1;
    const originalTimeStructure = {
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 38,
      rightArrivalTime: 22,
      travelTime: 10,
      bottomTravelTime: 10,
    };

    const onChanged = {
      leftDepartureTime: () => trainrunSectionTimesService.onNodeLeftDepartureTimeChanged(),
      rightDepartureTime: () => trainrunSectionTimesService.onNodeRightDepartureTimeChanged(),
      leftArrivalTime: () => trainrunSectionTimesService.onNodeLeftArrivalTimeChanged(),
      rightArrivalTime: () => trainrunSectionTimesService.onNodeRightArrivalTimeChanged(),
      travelTime: () => trainrunSectionTimesService.onTravelTimeChanged(),
    };

    const testCases = [
      {
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
        },
      },
      {
        key: "rightDepartureTime" as const,
        value: 35,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
        },
      },
      {
        key: "leftArrivalTime" as const,
        value: 51,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 9,
          leftArrivalTime: 51,
          rightDepartureTime: 41,
          rightArrivalTime: 19,
        },
      },
      {
        key: "rightArrivalTime" as const,
        value: 3,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 53,
          leftArrivalTime: 7,
          rightDepartureTime: 57,
          rightArrivalTime: 3,
        },
      },
      {
        key: "travelTime" as const,
        value: 20,
        expectedTimeStructure: {
          ...originalTimeStructure,
          rightDepartureTime: 28,
          rightArrivalTime: 32,
          travelTime: 20,
          bottomTravelTime: 20,
        },
      },
      {
        rightLock: true,
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          travelTime: 7,
          bottomTravelTime: 7,
        },
      },
      {
        rightLock: true,
        key: "leftArrivalTime" as const,
        value: 46,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 14,
          leftArrivalTime: 46,
          travelTime: 8,
          bottomTravelTime: 8,
        },
      },
      {
        rightLock: true,
        key: "travelTime" as const,
        value: 20,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 2,
          leftArrivalTime: 58,
          travelTime: 20,
          bottomTravelTime: 20,
        },
      },

      // negative times tests
      {
        key: "leftDepartureTime" as const,
        value: -45,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
        },
      },
      {
        key: "rightDepartureTime" as const,
        value: -25,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
        },
      },
      {
        key: "leftArrivalTime" as const,
        value: -9,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 9,
          leftArrivalTime: 51,
          rightDepartureTime: 41,
          rightArrivalTime: 19,
        },
      },
      {
        key: "rightArrivalTime" as const,
        value: -57,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 53,
          leftArrivalTime: 7,
          rightDepartureTime: 57,
          rightArrivalTime: 3,
        },
      },

      // asymmetric tests
      {
        leftAsymmetry: true,
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
        },
      },
      {
        leftAsymmetry: true,
        leftLock: true,
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
          bottomTravelTime: 13,
        },
      },
      {
        rightLock: true,
        leftAsymmetry: true,
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          travelTime: 7,
        },
      },
      {
        leftAsymmetry: true,
        rightAsymmetry: true,
        key: "leftDepartureTime" as const,
        value: 15,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 15,
          rightArrivalTime: 25,
        },
      },
      {
        rightAsymmetry: true,
        key: "travelTime" as const,
        value: 20,
        expectedTimeStructure: {
          ...originalTimeStructure,
          rightArrivalTime: 32,
          travelTime: 20,
        },
      },
      {
        leftAsymmetry: true,
        rightLock: true,
        key: "travelTime" as const,
        value: 20,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 2,
          travelTime: 20,
        },
      },
      {
        rightAsymmetry: true,
        key: "rightArrivalTime" as const,
        value: 3,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 53,
          leftArrivalTime: 7,
          rightDepartureTime: 57,
          rightArrivalTime: 3,
        },
      },
      {
        rightLock: true,
        rightAsymmetry: true,
        key: "rightArrivalTime" as const,
        value: 3,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 53,
          leftArrivalTime: 7,
          rightArrivalTime: 3,
          bottomTravelTime: 29,
        },
      },
      {
        leftAsymmetry: true,
        rightAsymmetry: true,
        key: "rightArrivalTime" as const,
        value: 3,
        expectedTimeStructure: {
          ...originalTimeStructure,
          leftDepartureTime: 53,
          rightArrivalTime: 3,
        },
      },
    ];

    for (const {
      leftLock,
      rightLock,
      leftAsymmetry,
      rightAsymmetry,
      key,
      value,
      expectedTimeStructure,
    } of testCases) {
      const options = {
        leftLock,
        rightLock,
        leftAsymmetry,
        rightAsymmetry,
      };
      const optionsDesc = Object.entries(options)
        .filter(([_, enabled]) => enabled)
        .map(([option]) => `with ${option}`)
        .join(" ");
      it(`set ${key} to ${value} ${optionsDesc}`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(trainrunSectionId);
        trainrunSectionTimesService.setTrainrunSection(ts);

        // Apply the lock update, if any
        if (leftLock || rightLock) {
          const lockStructure = trainrunSectionTimesService.getLockStructure();
          lockStructure.travelTimeLock = false;
          lockStructure.leftLock = leftLock;
          lockStructure.rightLock = rightLock;
          trainrunSectionTimesService.updateTrainrunSectionTimeLock();
        }

        // Apply the symmetry update, if any
        if (leftAsymmetry || rightAsymmetry) {
          trainrunSectionTimesService.onLeftNodeSymmetryToggle(!leftAsymmetry);
          trainrunSectionTimesService.onRightNodeSymmetryToggle(!rightAsymmetry);
        }

        // Apply the time update
        const timeStructure = trainrunSectionTimesService.getTimeStructure();
        timeStructure[key] = value;
        onChanged[key]();

        // Reload time structure from model and check
        trainrunSectionTimesService.setTrainrunSection(ts);
        const updatedTimeStructure = trainrunSectionTimesService.getTimeStructure();
        expect(updatedTimeStructure).toEqual(expectedTimeStructure);
      });
    }
  });

  describe("update with travel time > 60", () => {
    it("set leftDepartureTime to 15 with rightLock", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);

      // Set travel time to 2 hours and 10 minutes
      let timeStructure = trainrunSectionTimesService.getTimeStructure();
      timeStructure.travelTime = 130;
      trainrunSectionTimesService.onTravelTimeChanged();

      // Enable right lock
      const lockStructure = trainrunSectionTimesService.getLockStructure();
      lockStructure.travelTimeLock = false;
      lockStructure.rightLock = true;
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      // Update left departure time
      timeStructure = trainrunSectionTimesService.getTimeStructure();
      timeStructure.leftDepartureTime = 15;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();

      // Reload time structure from model and check that travel time is still > 2 hours
      trainrunSectionTimesService.setTrainrunSection(ts);
      const updatedTimeStructure = trainrunSectionTimesService.getTimeStructure();
      expect(updatedTimeStructure.travelTime).toEqual(127);
    });
  });

  it("keeps backward travel-time edits symmetric even when travel time is locked", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.getLockStructure().travelTimeLock = true;
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
    trainrunSectionTimesService.onBottomTravelTimeChanged();
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 28,
      rightArrivalTime: 32,
      travelTime: 20,
      bottomTravelTime: 20,
    });
    expect(ts.getTravelTime()).toBe(20);
    expect(ts.getBackwardTravelTime()).toBe(20);
  });

  it("mirrors a direct edit at a locked symmetric node", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onButtonNodeLeftLock();

    trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
    trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 15,
      leftArrivalTime: 45,
      rightDepartureTime: 35,
      rightArrivalTime: 25,
      travelTime: 10,
      bottomTravelTime: 10,
    });
  });

  it("changes backward travel time without coupling an asymmetric right node", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onRightNodeSymmetryToggle(false);

    trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
    trainrunSectionTimesService.onBottomTravelTimeChanged();
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 28,
      rightArrivalTime: 22,
      travelTime: 10,
      bottomTravelTime: 20,
    });
  });

  it("preserves locked values and warns when a backward travel-time edit conflicts", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);
    trainrunSectionTimesService.onButtonNodeLeftLock();
    trainrunSectionTimesService.getLockStructure().travelTimeLock = true;
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
    trainrunSectionTimesService.onBottomTravelTimeChanged();
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 28,
      rightArrivalTime: 32,
      travelTime: 10,
      bottomTravelTime: 20,
    });
    expect(trainrunSectionTimesService.hasTimeWarning("rightArrivalTime")).toBeTrue();
  });

  for (const {id, sourceOnLeft} of [
    {id: 1, sourceOnLeft: true},
    {id: 7, sourceOnLeft: false},
  ]) {
    it(`updates one-way times with the source on the ${sourceOnLeft ? "left" : "right"}`, () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(id);
      ts.getTrainrun().setDirection(Direction.ONE_WAY);
      trainrunSectionTimesService.setTrainrunSection(ts);

      if (sourceOnLeft) {
        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
      } else {
        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
      }

      expect(ts.getTravelTime()).toBe(20);
      expect(ts.getTargetArrival()).toBe((ts.getSourceDeparture() + 20) % 60);
    });
  }

  it("keeps unlocked head times and warns on an inconsistent locked tail arrival", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);

    const lockStructure = trainrunSectionTimesService.getLockStructure();
    lockStructure.leftLock = true;
    lockStructure.travelTimeLock = true;
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    const timeStructure = trainrunSectionTimesService.getTimeStructure();
    timeStructure.leftDepartureTime = 15;
    trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 15,
      leftArrivalTime: 48,
      rightDepartureTime: 35,
      rightArrivalTime: 25,
      travelTime: 10,
      bottomTravelTime: 10,
    });
    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeTrue();
    expect(trainrunSectionTimesService.hasTimeWarning("leftArrivalTime")).toBeTrue();
    expect(trainrunSectionTimesService.hasTimeWarning("rightArrivalTime")).toBeFalse();
  });

  it("keeps unlocked times and warns on the locked arrival in the opposite direction", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setNodesOrdered([ts.getTargetNode(), ts.getSourceNode()]);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);

    const lockStructure = trainrunSectionTimesService.getLockStructure();
    lockStructure.leftLock = true;
    lockStructure.travelTimeLock = true;
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 35;
    trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 35,
      leftArrivalTime: 22,
      rightDepartureTime: 15,
      rightArrivalTime: 45,
      travelTime: 10,
      bottomTravelTime: 10,
    });
    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeTrue();
    expect(trainrunSectionTimesService.hasTimeWarning("leftArrivalTime")).toBeTrue();
    expect(trainrunSectionTimesService.hasTimeWarning("rightArrivalTime")).toBeFalse();
  });

  it("re-enable symmetry on left node", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    trainrunSectionTimesService.setTrainrunSection(ts);

    // Disable symmetry on both sides
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);
    trainrunSectionTimesService.onRightNodeSymmetryToggle(false);

    // Change the left arrival time while symmetry is disabled.
    const timeStructure = trainrunSectionTimesService.getTimeStructure();
    const originalTimeStructure = {...timeStructure};
    timeStructure.leftArrivalTime = 53;
    trainrunSectionTimesService.onNodeLeftArrivalTimeChanged();
    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      ...originalTimeStructure,
      leftDepartureTime: 12,
      leftArrivalTime: 53,
      rightDepartureTime: 43,
    });

    // Enable symmetry on the left, left arrival time should get updated to be
    // symmetrical again
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(true);
    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      ...originalTimeStructure,
      leftDepartureTime: 7,
      leftArrivalTime: 53,
      rightDepartureTime: 43,
      rightArrivalTime: 17,
    });
  });

  // Regression test for https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1141
  it("toggle symmetry on non-stop node", () => {
    // IC1 has two sections, grab 'em
    const leftSection = trainrunSectionService.getTrainrunSectionFromId(0);
    const rightSection = trainrunSectionService.getTrainrunSectionFromId(1);
    // Fetch all relevant nodes: BN, OL, ZUE
    const leftNode = nodeService.getNodeFromId(0);
    const middleNode = nodeService.getNodeFromId(1);
    const rightNode = nodeService.getNodeFromId(2);

    const leftDirectedSection = new DirectedTrainrunSectionProxy(leftSection, "sourceToTarget");
    const rightDirectedSection = new DirectedTrainrunSectionProxy(rightSection, "sourceToTarget");

    // Mark the transition between these two sections as non-stop
    const port = middleNode
      .getPorts()
      .find((port) => port.getTrainrunSectionId() === leftSection.getId())!;
    const transition = middleNode.getTransitions().find((t) => t.getPortId1() === port.getId())!;
    nodeService.toggleNonStop(middleNode.getId(), transition.getId());

    // Disable symmetry on both sides of the middle node
    leftSection.setTargetSymmetry(false);
    rightSection.setSourceSymmetry(false);

    // Initialize times
    trainrunSectionService.setTimeStructureToSingleTrainrunSection(leftDirectedSection, {
      leftDepartureTime: 40,
      travelTime: 29,
      rightArrivalTime: 9,
      rightDepartureTime: 52,
      bottomTravelTime: 88,
      leftArrivalTime: 20,
    });
    trainrunSectionService.setTimeStructureToSingleTrainrunSection(rightDirectedSection, {
      leftDepartureTime: 9,
      travelTime: 43,
      rightArrivalTime: 52,
      rightDepartureTime: 8,
      bottomTravelTime: 44,
      leftArrivalTime: 52,
    });

    // Check consecutive times
    expect(leftSection.getSourceDepartureConsecutiveTime()).toBe(40);
    expect(leftSection.getTargetArrivalConsecutiveTime()).toBe(69);
    expect(leftSection.getTargetDepartureConsecutiveTime()).toBe(112);
    expect(leftSection.getSourceArrivalConsecutiveTime()).toBe(200);
    expect(rightSection.getSourceDepartureConsecutiveTime()).toBe(69);
    expect(rightSection.getTargetArrivalConsecutiveTime()).toBe(112);
    expect(rightSection.getTargetDepartureConsecutiveTime()).toBe(68);
    expect(rightSection.getSourceArrivalConsecutiveTime()).toBe(112);

    // Re-enable symmetry for the left section
    trainrunSectionTimesService.setNodesOrdered([leftNode, middleNode]);
    trainrunSectionTimesService.setTrainrunSection(leftSection);
    trainrunSectionTimesService.onRightNodeSymmetryToggle(true);

    // Re-enable symmetry for the right section
    trainrunSectionTimesService.setNodesOrdered([middleNode, rightNode]);
    trainrunSectionTimesService.setTrainrunSection(rightSection);
    trainrunSectionTimesService.onLeftNodeSymmetryToggle(true);

    // Check times displayed to the user
    expect(leftSection.getSourceDeparture()).toBe(40);
    expect(leftSection.getTravelTime()).toBe(29);
    expect(leftSection.getTargetArrival()).toBe(9);
    expect(leftSection.getTargetDeparture()).toBe(51);
    expect(leftSection.getBackwardTravelTime()).toBe(29);
    expect(leftSection.getSourceArrival()).toBe(20);
    expect(rightSection.getSourceDeparture()).toBe(9);
    expect(rightSection.getTravelTime()).toBe(43);
    expect(rightSection.getTargetArrival()).toBe(52);
    expect(rightSection.getTargetDeparture()).toBe(8);
    expect(rightSection.getBackwardTravelTime()).toBe(43);
    expect(rightSection.getSourceArrival()).toBe(51);

    // Check consecutive times
    expect(leftSection.getSourceDepartureConsecutiveTime()).toBe(40);
    expect(leftSection.getTargetArrivalConsecutiveTime()).toBe(69);
    expect(leftSection.getTargetDepartureConsecutiveTime()).toBe(111);
    expect(leftSection.getSourceArrivalConsecutiveTime()).toBe(140);
    expect(rightSection.getSourceDepartureConsecutiveTime()).toBe(69);
    expect(rightSection.getTargetArrivalConsecutiveTime()).toBe(112);
    expect(rightSection.getTargetDepartureConsecutiveTime()).toBe(68);
    expect(rightSection.getSourceArrivalConsecutiveTime()).toBe(111);
  });

  it("Test getTimeButtonPlusStep", () => {
    expect(0.4).toBe(trainrunSectionTimesService.getTimeButtonPlusStep(0.6));
    expect(0.6).toBe(trainrunSectionTimesService.getTimeButtonPlusStep(0.4));
    expect(1.0).toBe(trainrunSectionTimesService.getTimeButtonPlusStep(1.0));
    expect(1.0).toBe(trainrunSectionTimesService.getTimeButtonPlusStep(2.0));

    let inputVal = 5.6;
    inputVal = inputVal + trainrunSectionTimesService.getTimeButtonPlusStep(inputVal);
    expect(inputVal).toBe(6);
    inputVal = inputVal + trainrunSectionTimesService.getTimeButtonPlusStep(inputVal);
    expect(inputVal).toBe(7);
    inputVal = inputVal + trainrunSectionTimesService.getTimeButtonPlusStep(inputVal);
    expect(inputVal).toBe(8);
  });

  it("Test getTimeButtonMinusStep", () => {
    expect(0.4).toBe(trainrunSectionTimesService.getTimeButtonMinusStep(0.4));
    expect(0.6).toBe(trainrunSectionTimesService.getTimeButtonMinusStep(0.6));
    expect(1.0).toBe(trainrunSectionTimesService.getTimeButtonMinusStep(1.0));
    expect(1.0).toBe(trainrunSectionTimesService.getTimeButtonMinusStep(2.0));

    let inputVal = 5.6;
    inputVal = inputVal - trainrunSectionTimesService.getTimeButtonMinusStep(inputVal);
    expect(inputVal).toBe(5);
    inputVal = inputVal - trainrunSectionTimesService.getTimeButtonMinusStep(inputVal);
    expect(inputVal).toBe(4);
    inputVal = inputVal - trainrunSectionTimesService.getTimeButtonMinusStep(inputVal);
    expect(inputVal).toBe(3);
  });
});
