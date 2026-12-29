import {DataService} from "../data/data.service";
import {NodeService} from "../data/node.service";
import {ResourceService} from "../data/resource.service";
import {TrainrunService} from "../data/trainrun.service";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {BaseDataService} from "../data/basedata.service";
import {NoteService} from "../data/note.service";
import {Node} from "../../models/node.model";
import {TrainrunSection} from "../../models/trainrunsection.model";
import {LogService} from "../../logger/log.service";
import {LogPublishersService} from "../../logger/log.publishers.service";
import {LabelGroupService} from "../data/labelgroup.service";
import {LabelService} from "./label.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "../data/netzgrafikColoring.service";

describe("TrainrunService", () => {
  let dataService: DataService;
  let nodeService: NodeService;
  let resourceService: ResourceService;
  let trainrunService: TrainrunService;
  let trainrunSectionService: TrainrunSectionService;
  let baseDataService: BaseDataService;
  let noteService: NoteService;
  let logService: LogService = null;
  let logPublishersService: LogPublishersService = null;
  let labelGroupService: LabelGroupService = null;
  let labelService: LabelService = null;
  let filterService: FilterService = null;
  let netzgrafikColoringService: NetzgrafikColoringService = null;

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
  });

  it("trainrunService.updateTrainrunFrequency - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    expect(t.getTrainrunFrequency().frequency).toBe(60);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(2), 0);
    expect(t.getTrainrunFrequency().frequency).toBe(30);
  });

  it("trainrunService.updateTrainrunFrequency - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    expect(t.getTrainrunFrequency().frequency).toBe(60);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(4), 60);
    expect(t.getTrainrunFrequency().frequency).toBe(120);
  });

  it("trainrunService.updateTrainrunFrequency - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    expect(t.getTrainrunFrequency().frequency).toBe(60);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(4), 0);
    expect(t.getTrainrunFrequency().frequency).toBe(120);
  });

  it("trainrunService.updateTrainrunFrequency - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    expect(t.getFrequency()).toBe(60);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(1), 0);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(2), 0);
    trainrunService.updateTrainrunFrequency(t, dataService.getTrainrunFrequency(0), 0);
    expect(t.getFrequency()).toBe(15);
  });

  it("trainrunService.updateTrainrunCategory - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    expect(t.getTrainrunFrequency().frequency).toBe(60);
    const n1 = nodeService.getNodeFromId(ts.getSourceNodeId());
    const n2 = nodeService.getNodeFromId(ts.getTargetNodeId());
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
    trainrunService.updateTrainrunCategory(t, dataService.getTrainrunCategory(1));
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
  });

  it("trainrunService.updateTrainrunTitle - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    const n1 = nodeService.getNodeFromId(ts.getSourceNodeId());
    const n2 = nodeService.getNodeFromId(ts.getTargetNodeId());
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
    trainrunService.updateTrainrunTitle(t, "Z");
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
  });

  it("trainrunService.updateTrainrunTitle - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    const n1 = nodeService.getNodeFromId(ts.getSourceNodeId());
    const n2 = nodeService.getNodeFromId(ts.getTargetNodeId());
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
    trainrunService.updateTrainrunTitle(t, "0");
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
  });

  it("trainrunService.updateTrainrunTimeCategory - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    const n1 = nodeService.getNodeFromId(ts.getSourceNodeId());
    const n2 = nodeService.getNodeFromId(ts.getTargetNodeId());
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
    trainrunService.updateTrainrunTimeCategory(t, dataService.getTrainrunTimeCategory(2));
    expect(n1.getPortOfTrainrunSection(ts.getId()).getId()).toBe(2);
    expect(n2.getPortOfTrainrunSection(ts.getId()).getId()).toBe(3);
  });

  it("trainrunService.duplicateTrainrun", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    const copied = trainrunService.duplicateTrainrunAndSections(t.getId());
    const ts1 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(t.getId());
    const ts2 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(copied.getId());
    expect(ts1.length).toBe(ts2.length);
    for (let idx = 0; idx < ts1.length; idx++) {
      expect(ts1[idx].getSourceNodeId()).toBe(ts2[idx].getSourceNodeId());
      expect(ts1[idx].getTargetNodeId()).toBe(ts2[idx].getTargetNodeId());
    }
  });

  it("duplicates a train through exactly the same DrawNodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const topology = dataService.getTopologyData();
    const segment = topology.corridorSegments.find(
      (item) =>
        [item.sourceNodeId, item.targetNodeId].includes(section.getSourceNodeId()) &&
        [item.sourceNodeId, item.targetNodeId].includes(section.getTargetNodeId()),
    );
    segment.drawNodes = [
      {
        id: "a",
        x: 400,
        y: 200,
      },
      {id: "b", x: 500, y: 200},
      {id: "c", x: 600, y: 200},
    ];
    segment.visualPath = {drawNodeIds: ["b"]};
    segment.visualTrainrunSectionPaths = [
      {trainrunSectionId: section.getId(), drawNodeIds: ["c", "a"]},
    ];
    dataService.setTopologyData(topology);

    const copy = trainrunService.duplicateTrainrunAndSections(section.getTrainrunId());
    const copiedSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(copy.getId())
      .find(
        (item) =>
          item.getSourceNodeId() === section.getSourceNodeId() &&
          item.getTargetNodeId() === section.getTargetNodeId(),
      );
    const result = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(result.drawNodes[0].trainrunSectionIds).toContain(copiedSection.getId());
    expect(result.drawNodes[1].trainrunSectionIds).not.toContain(copiedSection.getId());
    expect(result.drawNodes[0].retainWhenEmpty).toBeFalse();
    expect(
      result.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === copiedSection.getId(),
      ).drawNodeIds,
    ).toEqual(["c", "a"]);
  });

  it("keeps a duplicated section on the common path when the original follows it", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const topology = dataService.getTopologyData();
    const segment = topology.corridorSegments.find(
      (item) =>
        [item.sourceNodeId, item.targetNodeId].includes(section.getSourceNodeId()) &&
        [item.sourceNodeId, item.targetNodeId].includes(section.getTargetNodeId()),
    );
    segment.drawNodes = [{id: "a", x: 400, y: 200}];
    segment.visualPath = {drawNodeIds: ["a"]};
    segment.visualTrainrunSectionPaths = [];
    dataService.setTopologyData(topology);
    const copy = trainrunService.duplicateTrainrunAndSections(section.getTrainrunId());
    const copiedSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(copy.getId())
      .find(
        (item) =>
          item.getSourceNodeId() === section.getSourceNodeId() &&
          item.getTargetNodeId() === section.getTargetNodeId(),
      );
    const updated = dataService.getTopologyData();
    const current = updated.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    expect(
      current.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === copiedSection.getId(),
      ),
    ).toBeUndefined();
    current.drawNodes.push({id: "b", x: 500, y: 200});
    current.visualPath = {drawNodeIds: ["b"]};
    dataService.setTopologyData(updated);
    const result = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(result.drawNodes.find((point) => point.id === "b").trainrunSectionIds).toContain(
      copiedSection.getId(),
    );
  });

  it("trainrunService.setLabels", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(1);
    const t = ts.getTrainrun();
    const labelsList = ["a", "e", "25", "04", "78"];
    trainrunService.setLabels(t.getId(), labelsList);
    labelsList.forEach((label, index) => {
      expect(labelService.getLabelFromId(t.getLabelIds()[index]).getLabel()).toBe(label);
    });
  });

  it("getAllConnectedTrainruns - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(0);
    const n: Node = nodeService.getNodeFromId(1);
    const connectedTrainruns = n.getAllConnectedTrainruns(
      trainrunSectionService.getTrainrunSectionFromId(ts.getId()),
    );
    expect(connectedTrainruns.length).toBe(0);
  });

  it("getAllConnectedTrainruns - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(1);
    const n: Node = nodeService.getNodeFromId(3);
    const connectedTrainruns = n.getAllConnectedTrainruns(
      trainrunSectionService.getTrainrunSectionFromId(ts.getId()),
    );
    expect(connectedTrainruns.length).toBe(0);
  });

  it("getAllConnectedTrainruns - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(4);
    const n: Node = nodeService.getNodeFromId(1);
    const connectedTrainruns = n.getAllConnectedTrainruns(
      trainrunSectionService.getTrainrunSectionFromId(ts.getId()),
    );
    expect(connectedTrainruns.length).toBe(0);
  });

  it("getAllConnectedTrainruns - 004", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(4);
    const n: Node = nodeService.getNodeFromId(ts.getTargetNodeId());
    const connectedTrainruns = n.getAllConnectedTrainruns(
      trainrunSectionService.getTrainrunSectionFromId(ts.getId()),
    );
    expect(connectedTrainruns.find((e) => e === 3)).toBe(3);
    expect(connectedTrainruns.find((e) => e === 4)).toBe(4);
    expect(connectedTrainruns.find((e) => e === 0)).toBe(undefined);
    expect(connectedTrainruns.length).toBe(2);
  });

  it("getAllConnectedTrainruns - 005", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    const ts: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(6);
    const n: Node = nodeService.getNodeFromId(ts.getTargetNodeId());
    const connectedTrainruns = n.getAllConnectedTrainruns(
      trainrunSectionService.getTrainrunSectionFromId(ts.getId()),
    );
    expect(connectedTrainruns.find((e) => e === 2)).toBe(2);
    expect(connectedTrainruns.find((e) => e === 0)).toBe(undefined);
    expect(connectedTrainruns.length).toBe(1);
  });

  it("combineTwoTrainruns - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    const ts0: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(0);
    const ts1: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(1);
    const n: Node = nodeService.getNodeFromId(1);

    const trainrunSections1 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(0);
    expect(trainrunSections1.length).toBe(2);

    trainrunService.splitTrainrunIntoTwoParts(n.getTransition(0));

    const trainrunSections2 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts0.getTrainrunId(),
    );
    expect(trainrunSections2.length).toBe(1);
    const trainrunSections3 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts1.getTrainrunId(),
    );
    expect(trainrunSections3.length).toBe(1);

    trainrunService.combineTwoTrainruns(
      n,
      n.getPortOfTrainrunSection(0),
      n.getPortOfTrainrunSection(1),
    );

    const trainrunSections4 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts1.getTrainrunId(),
    );
    expect(trainrunSections4.length).toBe(2);
  });

  it("combineTwoTrainruns - 002 - two trainrun segments tests", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    trainrunSectionService.deleteTrainrunSection(4);

    const ts5: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(5);
    const ts7: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(7);

    const node2: Node = nodeService.getNodeFromId(2);

    const trainrunSections5 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts5.getTrainrunId(),
    );
    const trainrunSections7 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts7.getTrainrunId(),
    );

    trainrunService.combineTwoTrainruns(
      node2,
      node2.getPortOfTrainrunSection(7),
      node2.getPortOfTrainrunSection(5),
    );

    const trainrunSections75 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts7.getTrainrunId(),
    );

    expect(trainrunSections75.length).toBe(trainrunSections5.length + trainrunSections7.length);
    expect(trainrunSections75.length).toBe(3);
  });

  it("combineTwoTrainruns - 003 - two trainrun with one hole inside segments tests", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    trainrunSectionService.deleteTrainrunSection(4);

    const ts7: TrainrunSection = trainrunSectionService.getTrainrunSectionFromId(7);
    trainrunService.setTrainrunAsSelected(ts7.getId());
    trainrunSectionService.createTrainrunSection(0, 1);
    trainrunSectionService.createTrainrunSection(1, 3);
    trainrunService.unselectAllTrainruns();

    const node2: Node = nodeService.getNodeFromId(2);

    trainrunService.combineTwoTrainruns(
      node2,
      node2.getPortOfTrainrunSection(5),
      node2.getPortOfTrainrunSection(7),
    );

    const trainrunSections75 = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      ts7.getTrainrunId(),
    );

    trainrunSections75.forEach((ts) => {
      const srcTrans = ts.getSourceNode().getTransition(ts.getId());
      if (srcTrans) {
        expect(srcTrans.getTrainrun().getId()).toBe(ts7.getTrainrunId());
      }
      const trgTrans = ts.getTargetNode().getTransition(ts.getId());
      if (trgTrans) {
        expect(trgTrans.getTrainrun().getId()).toBe(ts7.getTrainrunId());
      }
    });
  });

  it("getRootIterators", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    const iterators = trainrunService.getRootIterators();

    // trainrun 0: 0 -> 1 -> 2
    expect(iterators.get(0).map((it) => it.current().trainrunSection.getSourceNodeId())).toEqual([
      0,
    ]);

    // trainrun 1: 1 -> 2
    expect(iterators.get(1).map((it) => it.current().trainrunSection.getSourceNodeId())).toEqual([
      1,
    ]);

    // trainrun 2: 0 -> 1 -> 2 -> 3
    expect(iterators.get(2).map((it) => it.current().trainrunSection.getSourceNodeId())).toEqual([
      0,
    ]);

    // trainrun 3: 4 -> 2
    expect(iterators.get(3).map((it) => it.current().trainrunSection.getSourceNodeId())).toEqual([
      4,
    ]);

    // trainrun 4: 4 -> 2
    expect(iterators.get(4).map((it) => it.current().trainrunSection.getSourceNodeId())).toEqual([
      4,
    ]);
  });

  it("getRootIterators returns a root for every disconnected part", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(4);

    const roots = trainrunService.getRootIterators().get(2);
    expect(roots.map((it) => it.current().trainrunSection.getId()).sort((a, b) => a - b)).toEqual([
      3, 5,
    ]);
  });
});
