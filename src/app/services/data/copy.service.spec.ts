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

// Endpoints between real nodes are not serialized; they are derived from the node centers.
const withoutEndpoints = ({sourcePosition: _s, targetPosition: _t, ...rest}: CorridorPathDto) =>
  rest;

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

  it("synchronizes legacy, shared and individual draw node assignments", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService.getTopologyData().corridorSegments[0];
    const section = (id: number) =>
      ({
        getId: () => id,
        getSourceNodeId: () => segment.sourceNodeId,
        getTargetNodeId: () => segment.targetNodeId,
      }) as ReturnType<TrainrunSectionService["getTrainrunSections"]>[number];
    const sections = spyOn(trainrunSectionService, "getTrainrunSections");
    sections.and.returnValue([section(100), section(101)]);
    dataService.setTopologyData({corridorSegments: [{...segment, drawNodes: []}]});
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          trainrunSectionIds: [100, 101],
          drawNodes: [
            {x: 1, y: 1},
            {x: 2, y: 2, trainrunSectionIds: [100]},
            {x: 3, y: 3, trainrunSectionIds: [100], shared: false},
          ],
        },
      ],
    });
    const drawNodes = () => dataService.getTopologyData().corridorSegments[0].drawNodes;
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([[100, 101], [100], [100]]);

    sections.and.returnValue([section(100), section(101), section(102)]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([
      [100, 101, 102],
      [100, 102],
      [100],
    ]);

    sections.and.returnValue([section(101)]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([[101], []]);
    sections.and.returnValue([]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([[], []]);
  });

  it("filters and remaps copied draw node section IDs without reattaching excluded sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((candidate) => candidate.trainrunSectionIds.length >= 2);
    expect(segment).toBeDefined();
    const [included, excluded] = segment.trainrunSectionIds;
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {x: 1, y: 1, trainrunSectionIds: [included]},
            {x: 2, y: 2, trainrunSectionIds: [excluded], shared: false},
            {x: 3, y: 3, trainrunSectionIds: [included], shared: false},
          ],
        },
      ],
    });

    spyOn(filterService, "filterTrainrunsection").and.callFake(
      (section) => section.getId() !== excluded,
    );
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const copiedSegment = copied.topology.corridorSegments.find(
      (candidate) =>
        candidate.sourceNodeId === segment.sourceNodeId &&
        candidate.targetNodeId === segment.targetNodeId,
    );
    expect(copiedSegment.drawNodes).toEqual([
      {x: 1, y: 1, trainrunSectionIds: [included]},
      {x: 3, y: 3, trainrunSectionIds: [included], shared: false},
    ]);
    dataService.setTopologyData({corridorSegments: []});
    let remapped = new Map<number, number>();
    const create =
      trainrunSectionService.createNewTrainrunSectionsFromDtoList.bind(trainrunSectionService);
    spyOn(trainrunSectionService, "createNewTrainrunSectionsFromDtoList").and.callFake(
      (...args) => (remapped = create(...args)),
    );
    dataService.insertCopyNetzgrafikDto(copied);
    const pasted = dataService
      .getTopologyData()
      .corridorSegments.find(
        (candidate) =>
          candidate.sourceNodeId === segment.sourceNodeId &&
          candidate.targetNodeId === segment.targetNodeId,
      );
    expect(remapped.get(included)).not.toBe(included);
    expect(pasted.drawNodes).toEqual([
      {x: 1, y: 1, trainrunSectionIds: [remapped.get(included)]},
      {x: 3, y: 3, trainrunSectionIds: [remapped.get(included)], shared: false},
    ]);
  });

  it("rejects imported draw node references without a unique source section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const segment = copied.topology.corridorSegments[0];
    segment.drawNodes = [{x: 1, y: 1, trainrunSectionIds: [999999]}];
    const before = dataService.getNetzgrafikDto();
    expect(() => dataService.insertCopyNetzgrafikDto(copied)).toThrowError(
      "Cannot map imported trainrun section 999999",
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("loads legacy draw nodes with the segment's current section IDs", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = dataService.getNetzgrafikDto();
    const segment = dto.topology.corridorSegments[0];
    segment.drawNodes = [{x: 10, y: 20}];
    dataService.loadNetzgrafikDto(dto);
    const loaded = dataService.getNetzgrafikDto().topology.corridorSegments[0];
    const sectionIds = dataService.getTopologyData().corridorSegments.find(
      (candidate) =>
        candidate.sourceNodeId === segment.sourceNodeId &&
        candidate.targetNodeId === segment.targetNodeId,
    ).trainrunSectionIds;
    expect(loaded.drawNodes).toEqual([
      {x: 10, y: 20, trainrunSectionIds: sectionIds},
    ]);
  });

  it("rejects imported draw node references to a different segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const segment = copied.topology.corridorSegments[0];
    const other = copied.trainrunSections.find(
      (section) =>
        !(
          (section.sourceNodeId === segment.sourceNodeId &&
            section.targetNodeId === segment.targetNodeId) ||
          (section.sourceNodeId === segment.targetNodeId &&
            section.targetNodeId === segment.sourceNodeId)
        ),
    );
    segment.drawNodes = [{x: 1, y: 1, trainrunSectionIds: [other.id]}];
    expect(() => dataService.insertCopyNetzgrafikDto(copied)).toThrowError(
      `Imported trainrun section ${other.id} is not on its corridor`,
    );
  });

  it("maps imported draw nodes to sections reused by merge", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const imported = dto.topology.corridorSegments[0];
    const sectionId = dto.trainrunSections.find(
      (section) =>
        (section.sourceNodeId === imported.sourceNodeId &&
          section.targetNodeId === imported.targetNodeId) ||
        (section.sourceNodeId === imported.targetNodeId &&
          section.targetNodeId === imported.sourceNodeId),
    ).id;
    imported.drawNodes = [{x: 10, y: 20, trainrunSectionIds: [sectionId], shared: false}];
    dataService.setTopologyData({
      corridorSegments: dataService
        .getTopologyData()
        .corridorSegments.filter(
          (segment) =>
            segment.sourceNodeId !== imported.sourceNodeId ||
            segment.targetNodeId !== imported.targetNodeId,
        ),
    });
    dataService.mergeNetzgrafikDto(dto);
    const merged = dataService
      .getTopologyData()
      .corridorSegments.find(
        (segment) =>
          segment.sourceNodeId === imported.sourceNodeId &&
          segment.targetNodeId === imported.targetNodeId,
      );
    expect(merged.drawNodes).toEqual([
      {x: 10, y: 20, trainrunSectionIds: [sectionId], shared: false},
    ]);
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
    trainrunSectionService.deleteAllVisibleTrainrunSections();
    dataService.setTopologyData({corridorSegments: []});
    undoService.recordCurrentVersion();
    const sectionsBefore = trainrunSectionService.getTrainrunSections().length;
    const publishedGeometry: number[] = [];
    const subscription = trainrunSectionService.trainrunSections.subscribe(() => {
      publishedGeometry.push(
        dataService
          .getTopologyData()
          .corridorSegments.find(
            (segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 1,
          )?.drawNodes[0]?.x,
      );
    });

    copyService.insertCopiedNetzgrafik();

    const pasted = dataService
      .getTopologyData()
      .corridorSegments.find((segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 1);
    expect(pasted).toEqual(
      jasmine.objectContaining({
        ...withoutEndpoints(corridor),
        drawNodes: [{...corridor.drawNodes[0], trainrunSectionIds: pasted.trainrunSectionIds}],
      }),
    );
    expect(publishedGeometry[publishedGeometry.length - 1]).toBe(150);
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
    const segment: CorridorPathDto = {
      sourceNodeId: source.getId(),
      targetNodeId: target.getId(),
      sourcePosition: {x: 1200, y: 800},
      targetPosition: {x: 1600, y: 900},
      drawNodes: [{x: 1400, y: 1000, trainrunSectionIds: []}],
      manual: true,
    };
    dataService.setTopologyData({corridorSegments: [segment]});
    uiInteractionService.setEditorMode(EditorMode.MultiNodeMoving);
    nodeService.selectNode(source.getId());
    nodeService.selectNode(target.getId());

    const copied = copyService.copyCurrentVisibleNetzgrafik();

    expect(copied.trainrunSections).toEqual([]);
    expect(copied.topology.corridorSegments).toEqual([
      jasmine.objectContaining(withoutEndpoints(segment)),
    ]);
    dataService.loadNetzgrafikDto(copied);
    expect(dataService.getTopologyData().corridorSegments).toEqual([
      jasmine.objectContaining(withoutEndpoints(segment)),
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

    expect(copied.topology.corridorSegments).toEqual([
      jasmine.objectContaining({
        sourceNodeId: 0,
        targetNodeId: 1,
        drawNodes: [
          {
            x: 50,
            y: 50,
            trainrunSectionIds: copied.trainrunSections.map((s) => s.id).sort((a, b) => a - b),
          },
        ],
      }),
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
    const copied = copyService
      .copyCurrentVisibleNetzgrafik()
      .topology.corridorSegments.find(
        (segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 1,
      );
    const copiedIds = copied.drawNodes[0].trainrunSectionIds;
    expect(copied).toEqual(
      jasmine.objectContaining({
        ...withoutEndpoints(corridor),
        drawNodes: [{...corridor.drawNodes[0], trainrunSectionIds: copiedIds}],
      }),
    );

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
      jasmine.objectContaining({
        ...corridor,
        drawNodes: [{x: 30, y: 40, trainrunSectionIds: copiedIds}],
      }),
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
    const copied = copyService.copyCurrentVisibleNetzgrafik().topology.corridorSegments;
    const {sourcePosition: _firstSource, ...firstDangling} = first;
    expect(copied).toContain(
      jasmine.objectContaining({
        ...firstDangling,
        drawNodes: [{...first.drawNodes[0], trainrunSectionIds: []}],
      }),
    );
    expect(copied).toContain(jasmine.objectContaining(second));
    const existing = {...first, targetNodeId: -1};
    dataService.setTopologyData({corridorSegments: [existing]});

    copyService.insertCopiedNetzgrafik();

    const corridors = dataService.getTopologyData().corridorSegments;
    expect(corridors).toContain(
      jasmine.objectContaining({
        sourceNodeId: -1,
        targetNodeId: 0,
        sourcePosition: first.targetPosition,
        drawNodes: [{...first.drawNodes[0], trainrunSectionIds: []}],
        trainrunSectionIds: [],
      }),
    );
    expect(corridors).toContain(
      jasmine.objectContaining({
        sourceNodeId: -2,
        targetNodeId: 0,
        sourcePosition: first.targetPosition,
        drawNodes: [{...first.drawNodes[0], trainrunSectionIds: []}],
        trainrunSectionIds: [],
      }),
    );
    expect(corridors).toContain(
      jasmine.objectContaining({
        sourceNodeId: -3,
        targetNodeId: -2,
        sourcePosition: second.targetPosition,
        targetPosition: second.sourcePosition,
        drawNodes: second.drawNodes,
        trainrunSectionIds: [],
      }),
    );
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

    const segments = dataService.getTopologyData().corridorSegments;
    const first = segments.find(
      (segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 1,
    );
    const second = segments.find(
      (segment) => segment.sourceNodeId === 1 && segment.targetNodeId === 2,
    );
    expect(first).toEqual(
      jasmine.objectContaining({
        sourceNodeId: 0,
        targetNodeId: 1,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 300, y: 0},
        drawNodes: [{x: 100, y: 40, trainrunSectionIds: first.trainrunSectionIds}],
      }),
    );
    expect(second).toEqual(
      jasmine.objectContaining({
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 300, y: 0},
        targetPosition: {x: 600, y: 0},
        drawNodes: [{x: 400, y: 40, trainrunSectionIds: second.trainrunSectionIds}],
      }),
    );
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
