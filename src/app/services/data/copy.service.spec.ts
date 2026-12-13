import {DataService} from "../data/data.service";
import {NodeService} from "../data/node.service";
import {ResourceService} from "../data/resource.service";
import {TrainrunService} from "../data/trainrun.service";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {BaseDataService} from "../data/basedata.service";
import {NoteService} from "../data/note.service";
import {LogService} from "../../logger/log.service";
import {LogPublishersService} from "../../logger/log.publishers.service";
import {LabelGroupService} from "../data/labelgroup.service";
import {LabelService} from "./label.service";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "../data/netzgrafikColoring.service";
import {UndoService} from "../data/undo.service";
import {CopyService} from "./copy.service";
import {UiInteractionService} from "../ui/ui.interaction.service";
import {LoadPerlenketteService} from "../../perlenkette/service/load-perlenkette.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {EditorMode} from "../../view/editor-menu/editor-mode";
import {CorridorPathDto} from "../../data-structures/business.data.structures";

describe("CopyService", () => {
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
  let copyService: CopyService = null;
  let uiInteractionService: UiInteractionService = null;
  let loadPerlenketteService: LoadPerlenketteService = null;
  let undoService: UndoService = null;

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

    uiInteractionService = new UiInteractionService(
      filterService,
      nodeService,
      noteService,
      baseDataService,
      trainrunSectionService,
      trainrunService,
      netzgrafikColoringService,
      loadPerlenketteService,
      dataService,
    );

    undoService = new UndoService(dataService, trainrunService, filterService);

    copyService = new CopyService(
      dataService,
      trainrunService,
      trainrunSectionService,
      nodeService,
      noteService,
      filterService,
      uiInteractionService,
      undoService,
    );
    copyService.resetLocalStorage();
  });

  it("test loadNetzgrafikDto", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const loadedNetzgrafik = dataService.getNetzgrafikDto();
    expect(loadedNetzgrafik.trainruns.length).toBe(5);
    expect(loadedNetzgrafik.trainrunSections.length).toBe(8);
    expect(loadedNetzgrafik.nodes.length).toBe(5);
    expect(loadedNetzgrafik.freeFloatingTexts.length).toBe(1);
  });

  [true, false].forEach((deleteVisible) => {
    it(`refreshes corridor data after deleting ${deleteVisible ? "visible" : "hidden"} nodes without train sections`, () => {
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      trainrunSectionService.deleteAllVisibleTrainrunSections();
      dataService.setTopologyData({
        corridorSegments: [
          {
            sourceNodeId: 0,
            targetNodeId: 1,
            sourcePosition: {x: 0, y: 0},
            targetPosition: {x: 100, y: 0},
            drawNodes: [],
            manual: true,
          },
        ],
      });
      spyOn(filterService, "isNodeVisible").and.callFake(
        (node) => (node.getId() === 0) === deleteVisible,
      );
      const notified = spyOn(trainrunSectionService, "trainrunSectionsUpdated").and.callThrough();

      if (deleteVisible) {
        nodeService.deleteAllVisibleNodes();
      } else {
        nodeService.deleteAllNonVisibleNodes();
      }

      expect(dataService.getTopologyData().corridorSegments).toEqual([]);
      expect(notified).toHaveBeenCalled();
    });
  });

  it("General tests - 001 (complete netzgrafik)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const loadedNetzgrafik = dataService.getNetzgrafikDto();
    copyService.copyCurrentVisibleNetzgrafik();
    trainrunSectionService.deleteAllVisibleTrainrunSections();
    nodeService.deleteAllNonVisibleNodes();
    noteService.deleteAllVisibleNotes();
    copyService.insertCopiedNetzgrafik();
    const insertedNetzgrafik = dataService.getNetzgrafikDto();
    expect(loadedNetzgrafik.trainruns.length).toBe(insertedNetzgrafik.trainruns.length);
    expect(loadedNetzgrafik.trainrunSections.length).toBe(
      insertedNetzgrafik.trainrunSections.length,
    );
    expect(loadedNetzgrafik.nodes.length).toBe(insertedNetzgrafik.nodes.length);
    expect(loadedNetzgrafik.freeFloatingTexts.length).toBe(
      insertedNetzgrafik.freeFloatingTexts.length,
    );

    expect(nodeService.getNodes().length).toBe(5);
    expect(trainrunService.getTrainruns().length).toBe(5);
    expect(trainrunSectionService.getTrainrunSections().length).toBe(8);
    expect(noteService.getNotes().length).toBe(1);
  });

  it("pastes corridor geometry, publishes it for routing immediately, and undoes the paste", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const corridor = {
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: {x: 32, y: 32},
      targetPosition: {x: 320, y: 32},
      drawNodes: [{x: 150, y: 180}],
    };
    dataService.setTopologyData({corridorSegments: [corridor]});
    copyService.copyCurrentVisibleNetzgrafik();
    dataService.setTopologyData({corridorSegments: []});
    undoService.recordCurrentVersion();
    const sectionsBefore = trainrunSectionService.getTrainrunSections().length;
    const publishedTopologies: number[] = [];
    const subscription = trainrunSectionService.trainrunSections.subscribe(() => {
      publishedTopologies.push(dataService.getTopologyData().corridorSegments.length);
    });

    copyService.insertCopiedNetzgrafik();

    expect(dataService.getTopologyData().corridorSegments).toEqual([
      jasmine.objectContaining(corridor),
    ]);
    expect(publishedTopologies[publishedTopologies.length - 1]).toBe(1);
    expect(trainrunSectionService.getTrainrunSections().length).toBeGreaterThan(sectionsBefore);

    undoService.undo();
    expect(dataService.getTopologyData().corridorSegments).toEqual([]);
    expect(trainrunSectionService.getTrainrunSections().length).toBe(sectionsBefore);
    subscription.unsubscribe();
  });

  it("copies and reloads a free corridor template without creating train sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const source = nodeService.addNodeWithPosition(1200, 800, "A", "A", [], false);
    const target = nodeService.addNodeWithPosition(1600, 900, "B", "B", [], false);
    const segment = {
      sourceNodeId: source.getId(),
      targetNodeId: target.getId(),
      sourcePosition: {x: 1200, y: 800},
      targetPosition: {x: 1600, y: 900},
      drawNodes: [{x: 1400, y: 1000}],
      manual: true,
    };
    dataService.setTopologyData({corridorSegments: [segment]});
    uiInteractionService.setEditorMode(EditorMode.MultiNodeMoving);
    nodeService.selectNode(source.getId());
    nodeService.selectNode(target.getId());

    const copied = copyService.copyCurrentVisibleNetzgrafik();

    expect(copied.trainrunSections).toEqual([]);
    expect(copied.topology.corridors.flatMap((group) => group.corridorSegments)).toEqual([
      jasmine.objectContaining(segment),
    ]);
    dataService.loadNetzgrafikDto(copied);
    expect(dataService.getTopologyData().corridorSegments).toEqual([
      jasmine.objectContaining(segment),
    ]);
    expect(trainrunSectionService.getTrainrunSections()).toEqual([]);
  });

  it("copies only corridor segments whose real nodes are selected", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 0,
          targetNodeId: 2,
          sourcePosition: {x: 0, y: 0},
          targetPosition: {x: 300, y: 0},
          drawNodes: [
            {x: 50, y: 50},
            {x: 250, y: 50},
          ],
          pathPoints: [
            {position: {x: 50, y: 50}},
            {nodeId: 1, position: {x: 150, y: 0}},
            {position: {x: 250, y: 50}},
          ],
        },
      ],
    });
    uiInteractionService.setEditorMode(EditorMode.MultiNodeMoving);
    nodeService.selectNode(0);
    nodeService.selectNode(1);

    const copied = copyService.copyCurrentVisibleNetzgrafik();

    expect(copied.topology.corridors.flatMap((group) => group.corridorSegments)).toEqual([
      {
        sourceNodeId: 0,
        targetNodeId: 1,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 150, y: 0},
        drawNodes: [{x: 50, y: 50}],
      },
    ]);
  });

  it("preserves manual origin on copy and when merging an existing automatic corridor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const corridor: CorridorPathDto = {
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 0},
      drawNodes: [{x: 50, y: 20}],
      manual: true,
    };
    dataService.setTopologyData({corridorSegments: [corridor]});
    expect(
      copyService
        .copyCurrentVisibleNetzgrafik()
        .topology.corridors.flatMap((group) => group.corridorSegments),
    ).toEqual([corridor]);

    dataService.setTopologyData({
      corridorSegments: [{...corridor, drawNodes: [{x: 30, y: 40}], manual: false}],
    });
    dataService["mergeTopologyData"](
      {corridors: [corridor]},
      new Map([
        [0, 0],
        [1, 1],
      ]),
    );
    expect(dataService.getTopologyData().corridorSegments).toEqual([
      {
        ...corridor,
        drawNodes: [{x: 30, y: 40}],
      },
    ]);
  });

  it("copies dangling corridors and remaps missing endpoints without colliding with existing ones", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const first: CorridorPathDto = {
      sourceNodeId: 0,
      targetNodeId: 900,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 100},
      drawNodes: [{x: 50, y: 20}],
    };
    const second: CorridorPathDto = {
      sourceNodeId: 900,
      targetNodeId: 901,
      sourcePosition: {x: 100, y: 100},
      targetPosition: {x: 200, y: 100},
      drawNodes: [],
    };
    dataService.setTopologyData({corridorSegments: [first, second]});
    expect(
      copyService
        .copyCurrentVisibleNetzgrafik()
        .topology.corridors.flatMap((group) => group.corridorSegments),
    ).toEqual([first, second]);
    const existing = {...first, targetNodeId: -1};
    dataService.setTopologyData({corridorSegments: [existing]});

    copyService.insertCopiedNetzgrafik();

    const corridors = dataService.getTopologyData().corridorSegments;
    expect(corridors).toContain({
      sourceNodeId: -1,
      targetNodeId: 0,
      sourcePosition: first.targetPosition,
      targetPosition: first.sourcePosition,
      drawNodes: first.drawNodes,
    });
    expect(corridors).toContain({
      sourceNodeId: -2,
      targetNodeId: 0,
      sourcePosition: first.targetPosition,
      targetPosition: first.sourcePosition,
      drawNodes: first.drawNodes,
    });
    expect(corridors).toContain({
      sourceNodeId: -3,
      targetNodeId: -2,
      sourcePosition: second.targetPosition,
      targetPosition: second.sourcePosition,
      drawNodes: second.drawNodes,
    });
  });

  it("keeps the existing geometry when pasted corridors share a node pair", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const incoming: CorridorPathDto = {
      sourceNodeId: 1,
      targetNodeId: 0,
      sourcePosition: {x: 300, y: 0},
      targetPosition: {x: 0, y: 0},
      drawNodes: [{x: 150, y: 100}],
    };
    dataService.setTopologyData({corridorSegments: [incoming]});
    copyService.copyCurrentVisibleNetzgrafik();
    const existing: CorridorPathDto = {
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 600, y: 0},
      drawNodes: [
        {x: 100, y: 40},
        {x: 400, y: 40},
      ],
      pathPoints: [
        {position: {x: 100, y: 40}},
        {nodeId: 1, position: {x: 300, y: 0}},
        {position: {x: 400, y: 40}},
      ],
    };
    dataService.setTopologyData({corridorSegments: [existing]});

    copyService.insertCopiedNetzgrafik();

    expect(dataService.getTopologyData().corridorSegments).toEqual([
      {
        sourceNodeId: 0,
        targetNodeId: 1,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 300, y: 0},
        drawNodes: [{x: 100, y: 40}],
      },
      {
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 300, y: 0},
        targetPosition: {x: 600, y: 0},
        drawNodes: [{x: 400, y: 40}],
      },
    ]);
  });

  it("General tests - 002 (single trainrun)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunService.setTrainrunAsSelected(0);
    copyService.copyCurrentVisibleNetzgrafik();
    nodeService.deleteAllNonVisibleNodes();
    noteService.deleteAllVisibleNotes();
    copyService.insertCopiedNetzgrafik();

    expect(nodeService.getNodes().length).toBe(5);
    expect(trainrunService.getTrainruns().length).toBe(6);
    expect(trainrunSectionService.getTrainrunSections().length).toBe(10);
    expect(noteService.getNotes().length).toBe(0);
  });

  it("General tests - 003 (filterMultiSelected)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    uiInteractionService.setEditorMode(EditorMode.MultiNodeMoving);
    trainrunService.setTrainrunAsSelected(0);
    copyService.copyCurrentVisibleNetzgrafik();
    nodeService.deleteAllNonVisibleNodes();
    noteService.deleteAllVisibleNotes();
    copyService.insertCopiedNetzgrafik();

    expect(nodeService.getNodes().length).toBe(5);
    expect(trainrunService.getTrainruns().length).toBe(5);
    expect(trainrunSectionService.getTrainrunSections().length).toBe(8);
    expect(noteService.getNotes().length).toBe(0);
  });

  it("General tests - 004 (filterMultiSelected)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    uiInteractionService.setEditorMode(EditorMode.MultiNodeMoving);
    trainrunSectionService.deleteAllVisibleTrainrunSections();
    nodeService.selectNode(1);
    nodeService.selectNode(2);
    noteService.selectNote(3);

    copyService.copyCurrentVisibleNetzgrafik();
    uiInteractionService.setEditorMode(EditorMode.NetzgrafikEditing);
    nodeService.deleteAllVisibleNodes();
    noteService.deleteAllVisibleNotes();
    copyService.insertCopiedNetzgrafik();

    expect(nodeService.getNodes().length).toBe(2);
    expect(trainrunService.getTrainruns().length).toBe(0);
    expect(trainrunSectionService.getTrainrunSections().length).toBe(0);
    expect(noteService.getNotes().length).toBe(1);
  });

  it("General tests - 005 (trainrun filtering)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    filterService.disableFilterTrainrunCategory(dataService.getTrainrunCategory(1));
    filterService.disableFilterTrainrunCategory(dataService.getTrainrunCategory(3));
    noteService.deleteAllVisibleNotes();
    expect(filterService.isAnyFilterActive()).toBe(true);
    const data2copy = copyService.copyCurrentVisibleNetzgrafik();
    const copiedData = copyService.loadCopiedDataFromLocalStorage();

    expect(data2copy.trainruns.length).toBe(2);
    expect(data2copy.trainrunSections.length).toBe(4);
    expect(data2copy.nodes.length).toBe(5);
    expect(data2copy.freeFloatingTexts.length).toBe(0);

    expect(copiedData.trainruns.length).toBe(2);
    expect(copiedData.trainrunSections.length).toBe(4);
    expect(copiedData.nodes.length).toBe(5);
    expect(copiedData.freeFloatingTexts.length).toBe(0);
  });

  it("General tests - 006 (trainrun filtering)", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    filterService.setFilterNodeLabels([3, 4]);
    expect(filterService.isAnyFilterActive()).toBe(true);
    const data2copy = copyService.copyCurrentVisibleNetzgrafik();

    expect(data2copy.trainruns.length).toBe(5);
    expect(data2copy.trainrunSections.length).toBe(6);
    expect(data2copy.nodes.length).toBe(5);
    expect(data2copy.freeFloatingTexts.length).toBe(1);
  });
});
