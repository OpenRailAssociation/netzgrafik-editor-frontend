import {DataService} from "../data/data.service";
import {NodeService} from "../data/node.service";
import {ResourceService} from "../data/resource.service";
import {TrainrunService} from "../data/trainrun.service";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {BaseDataService} from "../data/basedata.service";
import {NoteService} from "../data/note.service";
import {DirectedTrainrunSectionProxy} from "../util/trainrun.iterator";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {LogService} from "../../logger/log.service";
import {LogPublishersService} from "../../logger/log.publishers.service";
import {LabelGroupService} from "../data/labelgroup.service";
import {LabelService} from "./label.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "../data/netzgrafikColoring.service";
import {TrainrunSectionTimesService} from "./trainrun-section-times.service";
import {LoadPerlenketteService} from "../../perlenkette/service/load-perlenkette.service";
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

  describe("single-section lock preferences", () => {
    const original = {
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 38,
      rightArrivalTime: 22,
      travelTime: 10,
      bottomTravelTime: 10,
    };
    describe("asymmetric node time edits", () => {
      it("updates leftDepartureTime with the opposite node unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftDepartureTime: 15,
          rightArrivalTime: 25,
        });
      });

      it("updates leftDepartureTime with the opposite node locked and travel time unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftDepartureTime: 15,
          travelTime: 7,
        });
      });

      it("updates leftDepartureTime with the opposite node and travel time locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: true,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftDepartureTime: 15,
          rightArrivalTime: 25,
        });
      });

      it("updates leftArrivalTime with the opposite node unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftArrivalTime = 45;
        trainrunSectionTimesService.onNodeLeftArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
        });
      });

      it("updates leftArrivalTime with the opposite node locked and travel time unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftArrivalTime = 45;
        trainrunSectionTimesService.onNodeLeftArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftArrivalTime: 45,
          bottomTravelTime: 7,
        });
      });

      it("updates leftArrivalTime with the opposite node and travel time locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: true,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftArrivalTime = 45;
        trainrunSectionTimesService.onNodeLeftArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          leftArrivalTime: 45,
          rightDepartureTime: 35,
        });
      });

      it("updates rightDepartureTime with the opposite node unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightDepartureTime = 35;
        trainrunSectionTimesService.onNodeRightDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightDepartureTime: 35,
          leftArrivalTime: 45,
        });
      });

      it("updates rightDepartureTime with the opposite node locked and travel time unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightDepartureTime = 35;
        trainrunSectionTimesService.onNodeRightDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightDepartureTime: 35,
          bottomTravelTime: 13,
        });
      });

      it("updates rightDepartureTime with the opposite node and travel time locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: true,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightDepartureTime = 35;
        trainrunSectionTimesService.onNodeRightDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightDepartureTime: 35,
          leftArrivalTime: 45,
        });
      });

      it("updates rightArrivalTime with the opposite node unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightArrivalTime = 25;
        trainrunSectionTimesService.onNodeRightArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightArrivalTime: 25,
          leftDepartureTime: 15,
        });
      });

      it("updates rightArrivalTime with the opposite node locked and travel time unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightArrivalTime = 25;
        trainrunSectionTimesService.onNodeRightArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightArrivalTime: 25,
          travelTime: 13,
        });
      });

      it("updates rightArrivalTime with the opposite node and travel time locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: true,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().rightArrivalTime = 25;
        trainrunSectionTimesService.onNodeRightArrivalTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          rightArrivalTime: 25,
          leftDepartureTime: 15,
        });
      });
    });

    describe("travel time edits", () => {
      it("updates travelTime with asymmetric nodes and both nodes unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          rightArrivalTime: 32,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates travelTime with asymmetric nodes and the left node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          rightArrivalTime: 32,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates travelTime with asymmetric nodes and the right node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          leftDepartureTime: 2,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates travelTime with asymmetric nodes and both nodes locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          rightArrivalTime: 32,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates travelTime with symmetric nodes and both nodes unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates travelTime with symmetric nodes and the left node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates travelTime with symmetric nodes and the right node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          leftDepartureTime: 2,
          leftArrivalTime: 58,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates travelTime with symmetric nodes and both nodes locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().travelTime = 20;
        trainrunSectionTimesService.onTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates bottomTravelTime with asymmetric nodes and both nodes unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          bottomTravelTime: 20,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates bottomTravelTime with asymmetric nodes and the left node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          bottomTravelTime: 20,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates bottomTravelTime with asymmetric nodes and the right node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          bottomTravelTime: 20,
          leftArrivalTime: 58,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates bottomTravelTime with asymmetric nodes and both nodes locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        ts.setTargetSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          bottomTravelTime: 20,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });

      it("updates bottomTravelTime with symmetric nodes and both nodes unlocked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates bottomTravelTime with symmetric nodes and the left node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates bottomTravelTime with symmetric nodes and the right node locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: false,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          leftDepartureTime: 2,
          leftArrivalTime: 58,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });

      it("updates bottomTravelTime with symmetric nodes and both nodes locked", () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(true);
        ts.setTargetSymmetry(true);
        trainrunSectionTimesService.setTrainrunSection(ts);
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...original,
          travelTime: 20,
          bottomTravelTime: 20,
          rightArrivalTime: 32,
          rightDepartureTime: 28,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

        const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
        expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
        expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
      });
    });

    it("propagates through right symmetry with independent durations and travel time unlocked", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      ts.setSourceSymmetry(false);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: false,
        travelTimeLock: false,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 15,
        leftArrivalTime: 48,
        rightDepartureTime: 35,
        rightArrivalTime: 25,
        travelTime: 10,
        bottomTravelTime: 13,
      });

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("propagates through right symmetry with independent durations and travel time locked", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      ts.setSourceSymmetry(false);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: false,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 15,
        leftArrivalTime: 55,
        rightDepartureTime: 35,
        rightArrivalTime: 25,
        travelTime: 10,
        bottomTravelTime: 20,
      });

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes travelTime from -1 to 59", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = -1;
      trainrunSectionTimesService.onTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(59);
      expect(ts.getBackwardTravelTime()).toBe(59);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(11);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes travelTime from -60 to 60", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = -60;
      trainrunSectionTimesService.onTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(60);
      expect(ts.getBackwardTravelTime()).toBe(60);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(12);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes travelTime from 130 to 130", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = 130;
      trainrunSectionTimesService.onTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(130);
      expect(ts.getBackwardTravelTime()).toBe(130);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(22);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("clamps the travelTime minus button at the minimum travel time", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = 1;
      const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
      trainrunSectionTimesService.onTravelTimeChanged();
      trainrunSectionTimesService.onTravelTimeButtonMinus();
      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
      trainrunSectionTimesService.onTravelTimeButtonMinus();
      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("clamps a direct zero travelTime to the minimum travel time", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = 0;
      const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
      trainrunSectionTimesService.onTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(trainrunSectionTimesService.getTimeStructure().travelTime).toBeCloseTo(
        minimumTravelTime,
      );
      expect(trainrunSectionTimesService.getTimeStructure().bottomTravelTime).toBeCloseTo(
        minimumTravelTime,
      );

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes bottomTravelTime from -1 to 59", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = -1;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(59);
      expect(ts.getBackwardTravelTime()).toBe(59);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(11);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes bottomTravelTime from -60 to 60", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = -60;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(60);
      expect(ts.getBackwardTravelTime()).toBe(60);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(12);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("normalizes bottomTravelTime from 130 to 130", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 130;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBe(130);
      expect(ts.getBackwardTravelTime()).toBe(130);
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
      expect(ts.getTargetArrival()).toBe(22);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("clamps the bottomTravelTime minus button at the minimum travel time", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 1;
      const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      trainrunSectionTimesService.onBottomTravelTimeButtonMinus();
      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
      trainrunSectionTimesService.onBottomTravelTimeButtonMinus();
      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("clamps a direct zero bottomTravelTime to the minimum travel time", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 0;
      const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
      expect(trainrunSectionTimesService.getTimeStructure().travelTime).toBeCloseTo(
        minimumTravelTime,
      );
      expect(trainrunSectionTimesService.getTimeStructure().bottomTravelTime).toBeCloseTo(
        minimumTravelTime,
      );

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("uses the minimum travel time when a node edit calculates zero travel time", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        rightLock: true,
        travelTimeLock: false,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();
      trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 22;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
      expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(22);
      expect(trainrunSectionTimesService.getTimeStructure().leftArrivalTime).toBe(38);
      expect(trainrunSectionTimesService.getTimeStructure().travelTime).toBeCloseTo(
        minimumTravelTime,
      );
      expect(trainrunSectionTimesService.getTimeStructure().bottomTravelTime).toBeCloseTo(
        minimumTravelTime,
      );

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("keeps automatic travel-time changes continuous from 60 to 59", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = 60;
      trainrunSectionTimesService.onTravelTimeChanged();
      const before = {...trainrunSectionTimesService.getTimeStructure()};
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        rightLock: true,
        travelTimeLock: false,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 13;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        ...before,
        leftDepartureTime: 13,
        leftArrivalTime: 47,
        travelTime: 59,
        bottomTravelTime: 59,
      });

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("keeps automatic travel-time changes continuous from 130 to 127", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.getTimeStructure().travelTime = 130;
      trainrunSectionTimesService.onTravelTimeChanged();
      const before = {...trainrunSectionTimesService.getTimeStructure()};
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        rightLock: true,
        travelTimeLock: false,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
      trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        ...before,
        leftDepartureTime: 15,
        leftArrivalTime: 45,
        travelTime: 127,
        bottomTravelTime: 127,
      });

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });
  });

  it("shows a warning when editing non-stop leftDepartureTime with closed locks", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    trainrunSectionTimesService.setTrainrunSection(ts);
    Object.assign(trainrunSectionTimesService.getLockStructure(), {
      leftLock: true,
      rightLock: true,
      travelTimeLock: true,
    });
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 3;
    trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();

    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeTrue();
    expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(3);
  });

  it("shows a warning when editing non-stop travelTime with closed locks", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    trainrunSectionTimesService.setTrainrunSection(ts);
    Object.assign(trainrunSectionTimesService.getLockStructure(), {
      leftLock: true,
      rightLock: true,
      travelTimeLock: true,
    });
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().travelTime = 30;
    trainrunSectionTimesService.onTravelTimeChanged();

    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeTrue();
    expect(trainrunSectionTimesService.getTimeStructure().travelTime).toBe(30);
  });

  it("does not warn when a non-stop time remains unchanged with closed locks", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    trainrunSectionTimesService.setTrainrunSection(ts);
    Object.assign(trainrunSectionTimesService.getLockStructure(), {
      leftLock: true,
      rightLock: true,
      travelTimeLock: true,
    });
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();

    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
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

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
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

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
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

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
  });

  it("preserves the locked asymmetric endpoint when editing travel time", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    ts.setTargetSymmetry(false);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.getLockStructure().rightLock = true;
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.getTimeStructure().travelTime = 20;
    trainrunSectionTimesService.onTravelTimeChanged();
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 2,
      leftArrivalTime: 58,
      rightDepartureTime: 48,
      rightArrivalTime: 22,
      travelTime: 20,
      bottomTravelTime: 10,
    });

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
  });

  it("propagates a backward travel-time edit through symmetry despite a closed opposite lock", () => {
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
      leftDepartureTime: 22,
      leftArrivalTime: 48,
      rightDepartureTime: 28,
      rightArrivalTime: 32,
      travelTime: 10,
      bottomTravelTime: 20,
    });

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
  });

  it("propagates symmetry back to the locked tail when travel time is locked", () => {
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
      leftArrivalTime: 45,
      rightDepartureTime: 35,
      rightArrivalTime: 25,
      travelTime: 10,
      bottomTravelTime: 10,
    });
    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
  });

  it("propagates symmetry through closed locks with reversed node order", () => {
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
      leftArrivalTime: 25,
      rightDepartureTime: 15,
      rightArrivalTime: 45,
      travelTime: 10,
      bottomTravelTime: 10,
    });
    expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
  });

  it("preserves symmetric sections when editing a chain with an asymmetric first section", () => {
    const sections = [3, 4, 5].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const nodeB = nodeService.getNodeFromId(1);
    const nodeC = nodeService.getNodeFromId(2);
    sections[0].setSourceSymmetry(false);
    sections[0].setBackwardTravelTime(20);
    nodeService.toggleNonStop(nodeC.getId(), 2);
    const firstSectionTravelTime = sections[0].getTravelTime();
    const middleSectionTravelTime = sections[1].getTravelTime();
    const lastSectionTravelTime = sections[2].getTravelTime();
    sections[1].setBackwardTravelTime(middleSectionTravelTime + 5);

    trainrunSectionTimesService.setTrainrunSection(sections[1]);
    trainrunSectionTimesService.getTimeStructure().travelTime += 1;
    trainrunSectionTimesService.onTravelTimeChanged();

    expect(sections[0].getTravelTime()).toBe(firstSectionTravelTime + 1);
    expect(sections[1].getTravelTime()).toBe(middleSectionTravelTime);
    expect(sections[1].getBackwardTravelTime()).toBe(middleSectionTravelTime);
    expect(sections[2].getTravelTime()).toBe(lastSectionTravelTime);
    expect(sections[1].getTravelTime()).toBe(sections[1].getBackwardTravelTime());
    expect(sections[2].getTravelTime()).toBe(sections[2].getBackwardTravelTime());

    nodeService.toggleNonStop(nodeB.getId(), 1);
    nodeService.toggleNonStop(nodeC.getId(), 2);

    expect(sections[1].getTravelTime()).toBe(sections[1].getBackwardTravelTime());
    expect(sections[2].getTravelTime()).toBe(sections[2].getBackwardTravelTime());
  });

  for (const editedNodeTime of [
    {
      name: "departure",
      key: "leftDepartureTime" as const,
      change: () => trainrunSectionTimesService.onNodeLeftDepartureTimeChanged(),
    },
    {
      name: "arrival",
      key: "leftArrivalTime" as const,
      change: () => trainrunSectionTimesService.onNodeLeftArrivalTimeChanged(),
    },
  ]) {
    it(`preserves downstream symmetry when editing the asymmetric source ${editedNodeTime.name}`, () => {
      const sections = [3, 4, 5].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
      sections[0].setSourceSymmetry(false);
      sections[0].setBackwardTravelTime(sections[0].getTravelTime() + 5);
      const firstThroughNode = nodeService.getNodeFromId(1);
      const secondThroughNode = nodeService.getNodeFromId(2);
      if (!firstThroughNode.isNonStop(sections[0])) {
        nodeService.toggleNonStop(firstThroughNode.getId(), 1);
      }
      if (!secondThroughNode.isNonStop(sections[1])) {
        nodeService.toggleNonStop(secondThroughNode.getId(), 2);
      }

      trainrunSectionTimesService.setTrainrunSection(sections[1]);
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        rightLock: true,
        travelTimeLock: true,
      });
      const initialTravelTimes = sections.map((section) => ({
        forward: section.getTravelTime(),
        backward: section.getBackwardTravelTime(),
      }));
      const timeStructure = trainrunSectionTimesService.getTimeStructure();
      const editedTime = (timeStructure[editedNodeTime.key] + 1) % 60;
      timeStructure[editedNodeTime.key] = editedTime;
      editedNodeTime.change();

      expect(trainrunSectionTimesService.getTimeStructure()[editedNodeTime.key]).toBe(editedTime);
      expect(sections[0].getTravelTime()).toBe(initialTravelTimes[0].forward);
      expect(sections[0].getBackwardTravelTime()).toBe(initialTravelTimes[0].backward);
      for (const section of sections) {
        if (section.getSourceSymmetry()) {
          expect((section.getSourceArrival() + section.getSourceDeparture()) % 60).toBeCloseTo(0);
        }
        if (section.getTargetSymmetry()) {
          expect((section.getTargetArrival() + section.getTargetDeparture()) % 60).toBeCloseTo(0);
        }
      }
      for (const [index, section] of sections.slice(1).entries()) {
        expect(section.getTravelTime()).toBe(initialTravelTimes[index + 1].forward);
        expect(section.getBackwardTravelTime()).toBe(initialTravelTimes[index + 1].backward);
        expect(section.getTravelTime()).toBe(section.getBackwardTravelTime());
      }
    });
  }

  it("synchronizes travel times on symmetric sections throughout an all-symmetric chain", () => {
    const sections = [3, 4, 5].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const nodeC = nodeService.getNodeFromId(2);
    nodeService.toggleNonStop(nodeC.getId(), 2);
    sections[1].setBackwardTravelTime(sections[1].getTravelTime() + 5);

    trainrunSectionTimesService.setTrainrunSection(sections[1]);
    trainrunSectionTimesService.getTimeStructure().travelTime += 1;
    trainrunSectionTimesService.onTravelTimeChanged();

    for (const section of sections) {
      expect(section.getTravelTime()).toBe(section.getBackwardTravelTime());
    }
  });

  it("warns and clamps a chain duration below the fixed symmetric travel times", () => {
    const sections = [3, 4, 5].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const nodeC = nodeService.getNodeFromId(2);
    sections[0].setSourceSymmetry(false);
    nodeService.toggleNonStop(nodeC.getId(), 2);
    const fixedSymmetricTravelTime = sections[1].getTravelTime() + sections[2].getTravelTime();
    const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());

    trainrunSectionTimesService.setTrainrunSection(sections[1]);
    trainrunSectionTimesService.getTimeStructure().travelTime = 1;
    trainrunSectionTimesService.onTravelTimeChanged();

    expect(trainrunSectionTimesService.getShowWarningAdjustedChainTravelTime()).toBeTrue();
    expect(sections[0].getTravelTime()).toBeCloseTo(minimumTravelTime);
    expect(sections[1].getTravelTime() + sections[2].getTravelTime()).toBeCloseTo(
      fixedSymmetricTravelTime,
    );
    expect(sections.reduce((sum, section) => sum + section.getTravelTime(), 0)).toBeCloseTo(
      fixedSymmetricTravelTime + minimumTravelTime,
    );
    for (const section of sections.slice(1)) {
      expect(section.getTravelTime()).toBe(section.getBackwardTravelTime());
    }
  });

  describe("non-stop chain lock rules", () => {
    let sections: TrainrunSection[];

    beforeEach(() => {
      sections = [3, 4, 5].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
      const firstThroughNode = nodeService.getNodeFromId(1);
      const secondThroughNode = nodeService.getNodeFromId(2);
      if (!firstThroughNode.isNonStop(sections[0])) {
        nodeService.toggleNonStop(firstThroughNode.getId(), 1);
      }
      if (!secondThroughNode.isNonStop(sections[1])) {
        nodeService.toggleNonStop(secondThroughNode.getId(), 2);
      }
      trainrunSectionTimesService.setTrainrunSection(sections[1]);
    });

    const expectSymmetricChain = () => {
      for (const section of sections) {
        expect((section.getSourceArrival() + section.getSourceDeparture()) % 60).toBeCloseTo(0);
        expect((section.getTargetArrival() + section.getTargetDeparture()) % 60).toBeCloseTo(0);
        expect(section.getTravelTime()).toBe(section.getBackwardTravelTime());
      }
    };

    for (const {leftLock, rightLock} of [
      {leftLock: false, rightLock: false},
      {leftLock: true, rightLock: false},
      {leftLock: false, rightLock: true},
      {leftLock: true, rightLock: true},
    ]) {
      const changeLeft = rightLock && !leftLock;
      for (const key of ["travelTime", "bottomTravelTime"] as const) {
        it(`edits ${key} and adjusts the ${changeLeft ? "left" : "right"} node, locks=${JSON.stringify({leftLock, rightLock})}`, () => {
          Object.assign(trainrunSectionTimesService.getLockStructure(), {
            leftLock,
            rightLock,
            travelTimeLock: false,
          });
          trainrunSectionTimesService.updateTrainrunSectionTimeLock();
          const before = {...trainrunSectionTimesService.getTimeStructure()};

          trainrunSectionTimesService.getTimeStructure()[key] = before[key] + 2;
          if (key === "travelTime") {
            trainrunSectionTimesService.onTravelTimeChanged();
          } else {
            trainrunSectionTimesService.onBottomTravelTimeChanged();
          }
          trainrunSectionTimesService.setTrainrunSection(sections[1]);
          const after = trainrunSectionTimesService.getTimeStructure();

          const [kept, changed] = (changeLeft ? ["right", "left"] : ["left", "right"]) as [
            "left" | "right",
            "left" | "right",
          ];
          expect(after[`${kept}DepartureTime`]).toBe(before[`${kept}DepartureTime`]);
          expect(after[`${kept}ArrivalTime`]).toBe(before[`${kept}ArrivalTime`]);
          expect(after[`${changed}DepartureTime`]).not.toBe(before[`${changed}DepartureTime`]);
          expect(after.travelTime).toBe(before[key] + 2);
          expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
          expectSymmetricChain();
        });
      }
    }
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

  describe("restore symmetry with all locks closed", () => {
    it("restores left symmetry", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);
      trainrunSectionTimesService.getTimeStructure().travelTime = 20;
      trainrunSectionTimesService.onTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();
      expect(trainrunSectionTimesService.getTimeStructure().leftArrivalTime).toBe(38);

      trainrunSectionTimesService.onLeftNodeSymmetryToggle(true);
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 22,
        leftArrivalTime: 38,
        rightDepartureTime: 18,
        rightArrivalTime: 42,
        travelTime: 20,
        bottomTravelTime: 20,
      });
      expect(trainrunSectionTimesService.getLockStructure()).toEqual({
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("restores left symmetry with reversed node order", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setNodesOrdered([ts.getTargetNode(), ts.getSourceNode()]);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);
      trainrunSectionTimesService.getTimeStructure().travelTime = 20;
      trainrunSectionTimesService.onTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();
      expect(trainrunSectionTimesService.getTimeStructure().leftArrivalTime).toBe(12);

      trainrunSectionTimesService.onLeftNodeSymmetryToggle(true);
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 48,
        leftArrivalTime: 12,
        rightDepartureTime: 52,
        rightArrivalTime: 8,
        travelTime: 20,
        bottomTravelTime: 20,
      });
      expect(trainrunSectionTimesService.getLockStructure()).toEqual({
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("restores right symmetry", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.onRightNodeSymmetryToggle(false);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();
      expect(trainrunSectionTimesService.getTimeStructure().rightArrivalTime).toBe(22);

      trainrunSectionTimesService.onRightNodeSymmetryToggle(true);
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 12,
        leftArrivalTime: 48,
        rightDepartureTime: 38,
        rightArrivalTime: 22,
        travelTime: 10,
        bottomTravelTime: 10,
      });
      expect(trainrunSectionTimesService.getLockStructure()).toEqual({
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });

    it("restores right symmetry with reversed node order", () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(1);
      trainrunSectionTimesService.setNodesOrdered([ts.getTargetNode(), ts.getSourceNode()]);
      trainrunSectionTimesService.setTrainrunSection(ts);
      trainrunSectionTimesService.onRightNodeSymmetryToggle(false);
      trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
      trainrunSectionTimesService.onBottomTravelTimeChanged();
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();
      expect(trainrunSectionTimesService.getTimeStructure().rightArrivalTime).toBe(48);

      trainrunSectionTimesService.onRightNodeSymmetryToggle(true);
      trainrunSectionTimesService.setTrainrunSection(ts);

      expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
        leftDepartureTime: 38,
        leftArrivalTime: 22,
        rightDepartureTime: 12,
        rightArrivalTime: 48,
        travelTime: 10,
        bottomTravelTime: 10,
      });
      expect(trainrunSectionTimesService.getLockStructure()).toEqual({
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();

      const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
      expect((symmetricTimes.leftArrivalTime + symmetricTimes.leftDepartureTime) % 60).toBe(0);
      expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
    });
  });

  it("adjusts an open travel time when restoring symmetry opposite a locked node", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    ts.setSourceSymmetry(false);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onRightNodeSymmetryToggle(false);
    trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
    trainrunSectionTimesService.onBottomTravelTimeChanged();
    Object.assign(trainrunSectionTimesService.getLockStructure(), {
      leftLock: true,
      rightLock: false,
      travelTimeLock: false,
    });
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.onRightNodeSymmetryToggle(true);
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 12,
      leftArrivalTime: 48,
      rightDepartureTime: 38,
      rightArrivalTime: 22,
      travelTime: 10,
      bottomTravelTime: 10,
    });
    expect(trainrunSectionTimesService.getSymmetryStructure().leftSymmetry).toBeFalse();

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
  });

  it("restores right symmetry without coupling an asymmetric left node", () => {
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    ts.setSourceSymmetry(false);
    trainrunSectionTimesService.setTrainrunSection(ts);
    trainrunSectionTimesService.onRightNodeSymmetryToggle(false);
    trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
    trainrunSectionTimesService.onBottomTravelTimeChanged();
    Object.assign(trainrunSectionTimesService.getLockStructure(), {
      leftLock: true,
      rightLock: true,
      travelTimeLock: true,
    });
    trainrunSectionTimesService.updateTrainrunSectionTimeLock();

    trainrunSectionTimesService.onRightNodeSymmetryToggle(true);
    trainrunSectionTimesService.setTrainrunSection(ts);

    expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
      leftDepartureTime: 12,
      leftArrivalTime: 58,
      rightDepartureTime: 38,
      rightArrivalTime: 22,
      travelTime: 10,
      bottomTravelTime: 20,
    });
    expect(trainrunSectionTimesService.getSymmetryStructure()).toEqual({
      leftSymmetry: false,
      rightSymmetry: true,
    });

    const symmetricTimes = trainrunSectionTimesService.getTimeStructure();
    expect((symmetricTimes.rightArrivalTime + symmetricTimes.rightDepartureTime) % 60).toBe(0);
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
