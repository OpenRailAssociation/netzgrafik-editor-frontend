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
import {
  LeftAndRightTimeStructure,
  TrainrunSectionTimesService,
} from "./trainrun-section-times.service";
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
    const nodeEdits = [
      {
        key: "leftDepartureTime" as const,
        value: 15,
        oppositeLock: "rightLock" as const,
        propagated: {leftDepartureTime: 15, rightArrivalTime: 25},
        adjusted: {leftDepartureTime: 15, travelTime: 7},
        change: () => trainrunSectionTimesService.onNodeLeftDepartureTimeChanged(),
      },
      {
        key: "leftArrivalTime" as const,
        value: 45,
        oppositeLock: "rightLock" as const,
        propagated: {leftArrivalTime: 45, rightDepartureTime: 35},
        adjusted: {leftArrivalTime: 45, bottomTravelTime: 7},
        change: () => trainrunSectionTimesService.onNodeLeftArrivalTimeChanged(),
      },
      {
        key: "rightDepartureTime" as const,
        value: 35,
        oppositeLock: "leftLock" as const,
        propagated: {rightDepartureTime: 35, leftArrivalTime: 45},
        adjusted: {rightDepartureTime: 35, bottomTravelTime: 13},
        change: () => trainrunSectionTimesService.onNodeRightDepartureTimeChanged(),
      },
      {
        key: "rightArrivalTime" as const,
        value: 25,
        oppositeLock: "leftLock" as const,
        propagated: {rightArrivalTime: 25, leftDepartureTime: 15},
        adjusted: {rightArrivalTime: 25, travelTime: 13},
        change: () => trainrunSectionTimesService.onNodeRightArrivalTimeChanged(),
      },
    ];

    for (const edit of nodeEdits) {
      for (const {oppositeLocked, travelTimeLock} of [
        {oppositeLocked: false, travelTimeLock: false},
        {oppositeLocked: true, travelTimeLock: false},
        {oppositeLocked: true, travelTimeLock: true},
      ]) {
        const locks = {
          leftLock: edit.oppositeLock === "leftLock" && oppositeLocked,
          rightLock: edit.oppositeLock === "rightLock" && oppositeLocked,
          travelTimeLock,
        };
        it(`edits asymmetric ${edit.key} with locks ${JSON.stringify(locks)}`, () => {
          const ts = trainrunSectionService.getTrainrunSectionFromId(1);
          ts.setSourceSymmetry(false);
          ts.setTargetSymmetry(false);
          trainrunSectionTimesService.setTrainrunSection(ts);
          Object.assign(trainrunSectionTimesService.getLockStructure(), locks);
          trainrunSectionTimesService.updateTrainrunSectionTimeLock();

          trainrunSectionTimesService.getTimeStructure()[edit.key] = edit.value;
          edit.change();
          trainrunSectionTimesService.setTrainrunSection(ts);

          expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
            ...original,
            ...(!travelTimeLock && locks[edit.oppositeLock] ? edit.adjusted : edit.propagated),
          });
        });
      }
    }

    for (const symmetric of [false, true]) {
      for (const {leftLock, rightLock} of [
        {leftLock: false, rightLock: false},
        {leftLock: true, rightLock: false},
        {leftLock: false, rightLock: true},
        {leftLock: true, rightLock: true},
      ]) {
        const locks = {leftLock, rightLock, travelTimeLock: false};
        for (const key of ["travelTime", "bottomTravelTime"] as const) {
          it(`edits ${key}, symmetry=${symmetric}, locks=${JSON.stringify(locks)}`, () => {
            const ts = trainrunSectionService.getTrainrunSectionFromId(1);
            ts.setSourceSymmetry(symmetric);
            ts.setTargetSymmetry(symmetric);
            trainrunSectionTimesService.setTrainrunSection(ts);
            Object.assign(trainrunSectionTimesService.getLockStructure(), locks);
            trainrunSectionTimesService.updateTrainrunSectionTimeLock();

            trainrunSectionTimesService.getTimeStructure()[key] = 20;
            if (key === "travelTime") {
              trainrunSectionTimesService.onTravelTimeChanged();
            } else {
              trainrunSectionTimesService.onBottomTravelTimeChanged();
            }
            trainrunSectionTimesService.setTrainrunSection(ts);

            const expected: LeftAndRightTimeStructure = {...original, [key]: 20};
            const changeLeft = rightLock && !leftLock;
            if (symmetric) {
              Object.assign(
                expected,
                changeLeft
                  ? {leftDepartureTime: 2, leftArrivalTime: 58}
                  : {rightArrivalTime: 32, rightDepartureTime: 28},
                {travelTime: 20, bottomTravelTime: 20},
              );
            } else if (key === "travelTime") {
              Object.assign(expected, changeLeft ? {leftDepartureTime: 2} : {rightArrivalTime: 32});
            } else {
              Object.assign(
                expected,
                changeLeft ? {leftArrivalTime: 58} : {rightDepartureTime: 28},
              );
            }
            expect(trainrunSectionTimesService.getTimeStructure()).toEqual(expected);
            expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
          });
        }
      }
    }

    for (const travelTimeLock of [false, true]) {
      it(`propagates through right symmetry with independent durations, travel lock=${travelTimeLock}`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        ts.setSourceSymmetry(false);
        trainrunSectionTimesService.setTrainrunSection(ts);
        trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
        trainrunSectionTimesService.onBottomTravelTimeChanged();
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: false,
          travelTimeLock,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 15;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          leftDepartureTime: 15,
          leftArrivalTime: travelTimeLock ? 55 : 48,
          rightDepartureTime: 35,
          rightArrivalTime: 25,
          travelTime: 10,
          bottomTravelTime: travelTimeLock ? 20 : 13,
        });
      });
    }

    for (const key of ["travelTime", "bottomTravelTime"] as const) {
      for (const {input, expected} of [
        {input: -1, expected: 59},
        {input: -60, expected: 60},
        {input: 130, expected: 130},
      ]) {
        it(`normalizes ${key} from ${input} to ${expected}`, () => {
          const ts = trainrunSectionService.getTrainrunSectionFromId(1);
          trainrunSectionTimesService.setTrainrunSection(ts);
          trainrunSectionTimesService.getTimeStructure()[key] = input;
          if (key === "travelTime") {
            trainrunSectionTimesService.onTravelTimeChanged();
          } else {
            trainrunSectionTimesService.onBottomTravelTimeChanged();
          }
          trainrunSectionTimesService.setTrainrunSection(ts);

          expect(ts.getTravelTime()).toBe(expected);
          expect(ts.getBackwardTravelTime()).toBe(expected);
          expect(trainrunSectionTimesService.getTimeStructure().leftDepartureTime).toBe(12);
          expect(ts.getTargetArrival()).toBe((12 + expected) % 60);
        });
      }

      it(`clamps the ${key} minus button at the minimum travel time`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        trainrunSectionTimesService.setTrainrunSection(ts);
        trainrunSectionTimesService.getTimeStructure()[key] = 1;
        const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
        if (key === "travelTime") {
          trainrunSectionTimesService.onTravelTimeChanged();
          trainrunSectionTimesService.onTravelTimeButtonMinus();
        } else {
          trainrunSectionTimesService.onBottomTravelTimeChanged();
          trainrunSectionTimesService.onBottomTravelTimeButtonMinus();
        }
        expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
        expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
        if (key === "travelTime") {
          trainrunSectionTimesService.onTravelTimeButtonMinus();
        } else {
          trainrunSectionTimesService.onBottomTravelTimeButtonMinus();
        }
        expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
        expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
      });

      it(`clamps a direct zero ${key} to the minimum travel time`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        trainrunSectionTimesService.setTrainrunSection(ts);
        trainrunSectionTimesService.getTimeStructure()[key] = 0;
        const minimumTravelTime = 1 / Math.pow(10, filterService.getTimeDisplayPrecision());
        if (key === "travelTime") {
          trainrunSectionTimesService.onTravelTimeChanged();
        } else {
          trainrunSectionTimesService.onBottomTravelTimeChanged();
        }
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(ts.getTravelTime()).toBeCloseTo(minimumTravelTime);
        expect(ts.getBackwardTravelTime()).toBeCloseTo(minimumTravelTime);
        expect(trainrunSectionTimesService.getTimeStructure().travelTime).toBeCloseTo(
          minimumTravelTime,
        );
        expect(trainrunSectionTimesService.getTimeStructure().bottomTravelTime).toBeCloseTo(
          minimumTravelTime,
        );
      });
    }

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
    });

    for (const {travelTime, departure, expected} of [
      {travelTime: 60, departure: 13, expected: 59},
      {travelTime: 130, departure: 15, expected: 127},
    ]) {
      it(`keeps automatic travel-time changes continuous from ${travelTime} to ${expected}`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        trainrunSectionTimesService.setTrainrunSection(ts);
        trainrunSectionTimesService.getTimeStructure().travelTime = travelTime;
        trainrunSectionTimesService.onTravelTimeChanged();
        const before = {...trainrunSectionTimesService.getTimeStructure()};
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          rightLock: true,
          travelTimeLock: false,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();

        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = departure;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
        trainrunSectionTimesService.setTrainrunSection(ts);

        expect(trainrunSectionTimesService.getTimeStructure()).toEqual({
          ...before,
          leftDepartureTime: departure,
          leftArrivalTime: 60 - departure,
          travelTime: expected,
          bottomTravelTime: expected,
        });
      });
    }
  });

  for (const edit of ["node", "travel"] as const) {
    it(`keeps the existing non-stop ${edit} edit behavior with closed locks`, () => {
      const ts = trainrunSectionService.getTrainrunSectionFromId(4);
      trainrunSectionTimesService.setTrainrunSection(ts);
      Object.assign(trainrunSectionTimesService.getLockStructure(), {
        leftLock: true,
        rightLock: true,
        travelTimeLock: true,
      });
      trainrunSectionTimesService.updateTrainrunSectionTimeLock();

      if (edit === "node") {
        trainrunSectionTimesService.getTimeStructure().leftDepartureTime = 3;
        trainrunSectionTimesService.onNodeLeftDepartureTimeChanged();
      } else {
        trainrunSectionTimesService.getTimeStructure().travelTime = 30;
        trainrunSectionTimesService.onTravelTimeChanged();
      }

      expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeTrue();
    });
  }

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

  for (const side of ["left", "right"] as const) {
    for (const reversed of [false, true]) {
      it(`restores ${side} symmetry with all locks closed, reversed=${reversed}`, () => {
        const ts = trainrunSectionService.getTrainrunSectionFromId(1);
        if (reversed) {
          trainrunSectionTimesService.setNodesOrdered([ts.getTargetNode(), ts.getSourceNode()]);
        }
        trainrunSectionTimesService.setTrainrunSection(ts);
        if (side === "left") {
          trainrunSectionTimesService.onLeftNodeSymmetryToggle(false);
          trainrunSectionTimesService.getTimeStructure().travelTime = 20;
          trainrunSectionTimesService.onTravelTimeChanged();
        } else {
          trainrunSectionTimesService.onRightNodeSymmetryToggle(false);
          trainrunSectionTimesService.getTimeStructure().bottomTravelTime = 20;
          trainrunSectionTimesService.onBottomTravelTimeChanged();
        }
        Object.assign(trainrunSectionTimesService.getLockStructure(), {
          leftLock: true,
          rightLock: true,
          travelTimeLock: true,
        });
        trainrunSectionTimesService.updateTrainrunSectionTimeLock();
        const fixedArrival =
          trainrunSectionTimesService.getTimeStructure()[
            side === "left" ? "leftArrivalTime" : "rightArrivalTime"
          ];

        if (side === "left") {
          trainrunSectionTimesService.onLeftNodeSymmetryToggle(true);
        } else {
          trainrunSectionTimesService.onRightNodeSymmetryToggle(true);
        }
        trainrunSectionTimesService.setTrainrunSection(ts);

        const times = trainrunSectionTimesService.getTimeStructure();
        expect(times[side === "left" ? "leftArrivalTime" : "rightArrivalTime"]).toBe(fixedArrival);
        expect((times.leftArrivalTime + times.leftDepartureTime) % 60).toBe(0);
        expect((times.rightArrivalTime + times.rightDepartureTime) % 60).toBe(0);
        expect(times.travelTime).toBe(times.bottomTravelTime);
        expect((times.leftDepartureTime + times.travelTime) % 60).toBe(times.rightArrivalTime);
        expect((times.rightDepartureTime + times.bottomTravelTime) % 60).toBe(
          times.leftArrivalTime,
        );
        expect(trainrunSectionTimesService.getLockStructure()).toEqual({
          leftLock: true,
          rightLock: true,
          travelTimeLock: true,
        });
        expect(trainrunSectionTimesService.getShowWarningTwoLocks()).toBeFalse();
      });
    }
  }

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
