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
import {CorridorPathDto, CorridorSegmentDto} from "../../data-structures/business.data.structures";

const asLegacy = (segment: CorridorSegmentDto) => {
  delete segment.visualPath;
  delete segment.visualSectionPaths;
  delete segment.keepWhenUnused;
  segment.drawNodes.forEach((point) => {
    delete point.id;
    delete point.keepWhenUnused;
  });
};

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
      logService,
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
          visualPath: undefined,
          visualSectionPaths: undefined,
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
    expect(drawNodes()[1]).toEqual(
      jasmine.objectContaining({shared: false, retainWhenEmpty: true}),
    );

    sections.and.returnValue([section(100), section(101), section(102)]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([
      [100, 101, 102],
      [100],
      [100],
    ]);

    sections.and.returnValue([section(101)]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([[101], []]);
    sections.and.returnValue([]);
    dataService.setTopologyData(dataService.getTopologyData());
    expect(drawNodes().map((node) => node.trainrunSectionIds)).toEqual([[], []]);
  });

  it("preserves excluded legacy sections by converting the point to explicit membership on load", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.trainrunSectionIds.length > 1);
    expect(segment).toBeDefined();
    const savedSegment = dto.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    savedSegment.drawNodes = [
      {x: 10, y: 20, shared: true, trainrunSectionIds: [segment.trainrunSectionIds[0]]},
    ];
    asLegacy(savedSegment);

    dataService.loadNetzgrafikDto(dto);
    const loaded = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(loaded.drawNodes[0]).toEqual(
      jasmine.objectContaining({
        x: 10,
        y: 20,
        shared: false,
        retainWhenEmpty: true,
        trainrunSectionIds: [segment.trainrunSectionIds[0]],
      }),
    );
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
          visualPath: undefined,
          visualSectionPaths: undefined,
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
    expect(copiedSegment.drawNodes.map(({x, y}) => ({x, y}))).toEqual([
      {x: 1, y: 1},
      {x: 3, y: 3},
    ]);
    expect(copiedSegment.visualSectionPaths.map((path) => path.sectionId)).toEqual([included]);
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
    expect(
      pasted.drawNodes.map(({x, y, trainrunSectionIds}) => ({x, y, trainrunSectionIds})),
    ).toEqual([
      {x: 1, y: 1, trainrunSectionIds: [remapped.get(included)]},
      {x: 3, y: 3, trainrunSectionIds: [remapped.get(included)]},
    ]);
  });

  it("rejects imported draw node references without a unique source section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const segment = copied.topology.corridorSegments[0];
    segment.drawNodes = [{x: 1, y: 1, trainrunSectionIds: [999999]}];
    asLegacy(segment);
    const before = dataService.getNetzgrafikDto();
    expect(() => dataService.insertCopyNetzgrafikDto(copied)).toThrowError(
      "Cannot map imported trainrun section 999999",
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("reports invalid pasted topology without changing the network", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    copied.topology.corridorSegments[0].drawNodes = [{x: 1, y: 1, trainrunSectionIds: [999999]}];
    asLegacy(copied.topology.corridorSegments[0]);
    spyOn(copyService, "loadCopiedDataFromLocalStorage").and.returnValue(copied);
    const report = spyOn(logService, "error");

    copyService.insertCopiedNetzgrafik();

    expect(report).toHaveBeenCalledWith("Cannot map imported trainrun section 999999");
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects a bad section reference before replacing the loaded network", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    invalid.topology.corridorSegments[0].drawNodes = [{x: 1, y: 1, trainrunSectionIds: [999999]}];
    asLegacy(invalid.topology.corridorSegments[0]);

    expect(() => dataService.loadNetzgrafikDto(invalid)).toThrowError(
      "Cannot map imported trainrun section 999999",
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects imports whose node names would collapse a segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const segment = copied.topology.corridorSegments[0];
    const source = copied.nodes.find((node) => node.id === segment.sourceNodeId);
    const target = copied.nodes.find((node) => node.id === segment.targetNodeId);
    target.betriebspunktName = source.betriebspunktName;
    const before = structuredClone(dataService.getNetzgrafikDto());
    expect(() => dataService.insertCopyNetzgrafikDto(copied)).toThrowError(
      /Corridor endpoints are ambiguous after matching node names/,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("loads legacy draw nodes with the segment's current section IDs", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = dataService.getNetzgrafikDto();
    const segment = dto.topology.corridorSegments[0];
    segment.drawNodes = [{x: 10, y: 20}];
    asLegacy(segment);
    dataService.loadNetzgrafikDto(dto);
    const loaded = dataService.getNetzgrafikDto().topology.corridorSegments[0];
    const sectionIds = dataService
      .getTopologyData()
      .corridorSegments.find(
        (candidate) =>
          candidate.sourceNodeId === segment.sourceNodeId &&
          candidate.targetNodeId === segment.targetNodeId,
      ).trainrunSectionIds;
    expect(loaded.drawNodes).toEqual([{id: "p0", x: 10, y: 20, keepWhenUnused: true}]);
    expect(
      dataService.getTopologyData().corridorSegments[0].drawNodes[0].trainrunSectionIds,
    ).toEqual(sectionIds);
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
    asLegacy(segment);
    expect(() => dataService.insertCopyNetzgrafikDto(copied)).toThrowError(
      `Imported trainrun section ${other.id} is not on its corridor`,
    );
  });

  it("rejects conflicting geometry for a section reused by merge without changing the model", () => {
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
    asLegacy(imported);
    dataService.setTopologyData({
      corridorSegments: dataService
        .getTopologyData()
        .corridorSegments.filter(
          (segment) =>
            segment.sourceNodeId !== imported.sourceNodeId ||
            segment.targetNodeId !== imported.targetNodeId,
        ),
    });
    const before = structuredClone(dataService.getNetzgrafikDto());
    expect(() => dataService.mergeNetzgrafikDto(dto)).toThrowError(
      `Cannot merge conflicting geometry for trainrun section ${sectionId}`,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("detects reused-section geometry conflicts after matching different node IDs", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const dto = structuredClone(before);
    const imported = dto.topology.corridorSegments[0];
    const section = dto.trainrunSections.find(
      (item) =>
        (item.sourceNodeId === imported.sourceNodeId &&
          item.targetNodeId === imported.targetNodeId) ||
        (item.sourceNodeId === imported.targetNodeId &&
          item.targetNodeId === imported.sourceNodeId),
    );
    imported.drawNodes = [{x: 10, y: 20, trainrunSectionIds: [section.id], shared: false}];
    asLegacy(imported);
    dto.nodes.forEach((node) => (node.id += 1000));
    dto.trainrunSections.forEach((item) => {
      item.sourceNodeId += 1000;
      item.targetNodeId += 1000;
    });
    dto.topology.corridorSegments.forEach((item) => {
      item.sourceNodeId += 1000;
      item.targetNodeId += 1000;
    });

    expect(() => dataService.mergeNetzgrafikDto(dto)).toThrowError(
      `Cannot merge conflicting geometry for trainrun section ${section.id}`,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("does not duplicate DrawNodes when merging an unchanged reused section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService.getTopologyData().corridorSegments[0];
    segment.drawNodes = [
      {x: 10, y: 20, trainrunSectionIds: [segment.trainrunSectionIds[0]], shared: false},
    ];
    asLegacy(segment);
    dataService.setTopologyData(dataService.getTopologyData());
    const before = structuredClone(dataService.getNetzgrafikDto());
    dataService.mergeNetzgrafikDto(structuredClone(before));
    expect(dataService.getNetzgrafikDto().topology).toEqual(before.topology);
  });

  it("round-trips ordered paths, empty overrides, retained points and stable IDs", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.trainrunSectionIds.length >= 2);
    const [first, second] = segment.trainrunSectionIds;
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "a", x: 10, y: 1},
            {id: "b", x: 20, y: 2},
            {id: "planned", x: 30, y: 3, keepWhenUnused: true},
          ],
          visualPath: {drawNodeIds: ["a", "b"]},
          visualSectionPaths: [
            {sectionId: first, drawNodeIds: ["b", "a"]},
            {sectionId: second, drawNodeIds: []},
          ],
        },
      ],
    });
    const before = structuredClone(dataService.getNetzgrafikDto());
    const saved = before.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    expect(saved.visualSectionPaths).toEqual([
      {sectionId: first, drawNodeIds: ["b", "a"]},
      {sectionId: second, drawNodeIds: []},
    ]);
    expect(saved.drawNodes.map((point) => point.id)).toEqual(["a", "b", "planned"]);
    dataService.loadNetzgrafikDto(structuredClone(before));
    expect(dataService.getNetzgrafikDto().topology).toEqual(before.topology);
  });

  it("migrates legacy point edits on an empty automatic segment and retains manual edits", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService.getTopologyData().corridorSegments[0];
    const legacy = {...segment, manual: true, drawNodes: [{x: 10, y: 20}]};
    asLegacy(legacy);
    dataService.setTopologyData({
      corridorSegments: [legacy],
    });
    const runtime = dataService.getTopologyData().corridorSegments[0];
    expect(runtime.drawNodes[0]).toEqual(jasmine.objectContaining({id: "p0", x: 10, y: 20}));
    expect(runtime.manual).toBeTrue();
    expect(dataService.getNetzgrafikDto().topology.corridorSegments[0].keepWhenUnused).toBeTrue();
    dataService.setCorridorTrackCount(runtime.sourceNodeId, runtime.targetNodeId, 4);
    expect(dataService.getTopologyData().corridorSegments[0].keepWhenUnused).toBeTrue();
  });

  it("loads and serializes legacy grouped corridor topology", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const segment = dataService.getTopologyData().corridorSegments[0];
    dto.topology = {
      corridors: [
        {
          ...segment,
          visualPath: undefined,
          visualSectionPaths: undefined,
          drawNodes: [{x: 25, y: 30, trainrunSectionIds: [segment.trainrunSectionIds[0]]}],
        },
      ],
    } as unknown as typeof dto.topology;
    dataService.loadNetzgrafikDto(dto);
    const saved = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(saved.drawNodes).toEqual([jasmine.objectContaining({id: "p0", x: 25, y: 30})]);
    expect(saved.visualPath).toBeDefined();
    expect(saved.visualSectionPaths).toBeDefined();
  });

  it("preserves an already-unused private legacy point during migration", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const segment = dto.topology.corridorSegments[0];
    asLegacy(segment);
    segment.drawNodes = [
      {x: 25, y: 30, shared: false, retainWhenEmpty: false, trainrunSectionIds: []},
    ];
    dataService.loadNetzgrafikDto(dto);
    const saved = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(saved.drawNodes).toEqual([{id: "p0", x: 25, y: 30, keepWhenUnused: true}]);
    expect(saved.visualPath).toBeNull();
  });

  it("copies reversed ordered paths into an existing segment without changing its sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.trainrunSectionIds.length >= 2);
    const [selected, unselected] = segment.trainrunSectionIds;
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "p0", x: 10, y: 1},
            {id: "p1", x: 20, y: 2},
          ],
          visualPath: {drawNodeIds: ["p0", "p1"]},
          visualSectionPaths: [
            {sectionId: selected, drawNodeIds: ["p1", "p0"]},
            {sectionId: unselected, drawNodeIds: []},
          ],
        },
      ],
    });
    spyOn(filterService, "filterTrainrunsection").and.callFake(
      (section) => section.getId() === selected,
    );
    const copied = copyService.copyCurrentVisibleNetzgrafik();
    const source = copied.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    expect(source.visualSectionPaths).toEqual([{sectionId: selected, drawNodeIds: ["p1", "p0"]}]);
    [source.sourceNodeId, source.targetNodeId] = [source.targetNodeId, source.sourceNodeId];
    source.drawNodes.reverse();
    source.visualPath.drawNodeIds.reverse();
    source.visualSectionPaths.forEach((path) => path.drawNodeIds.reverse());

    const current = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...current,
          drawNodes: [{id: "p0", x: 99, y: 99}],
          visualPath: {drawNodeIds: ["p0"]},
          visualSectionPaths: [{sectionId: unselected, drawNodeIds: []}],
        },
      ],
    });
    let sectionMap = new Map<number, number>();
    const create =
      trainrunSectionService.createNewTrainrunSectionsFromDtoList.bind(trainrunSectionService);
    spyOn(trainrunSectionService, "createNewTrainrunSectionsFromDtoList").and.callFake(
      (...args) => (sectionMap = create(...args)),
    );
    dataService.insertCopyNetzgrafikDto(copied);
    const result = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    const route = result.visualSectionPaths.find(
      (path) => path.sectionId === sectionMap.get(selected),
    );
    const points = new Map(result.drawNodes.map((point) => [point.id, point]));
    expect(route.drawNodeIds.map((id) => points.get(id).x)).toEqual([20, 10]);
    expect(new Set(result.drawNodes.map((point) => point.id)).size).toBe(result.drawNodes.length);
    expect(
      result.visualSectionPaths.find((path) => path.sectionId === unselected).drawNodeIds,
    ).toEqual([]);
    expect(result.visualPath.drawNodeIds).toEqual(["p0"]);
  });

  it("rejects invalid visual references before changing the loaded network", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    invalid.topology.corridorSegments[0].visualPath = {drawNodeIds: ["missing"]};
    expect(() => dataService.insertCopyNetzgrafikDto(invalid)).toThrowError(/Unknown DrawNode ID/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects incomplete visual data instead of treating it as legacy", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    delete invalid.topology.corridorSegments[0].visualPath;
    expect(() => dataService.loadNetzgrafikDto(invalid)).toThrowError(
      /Visual corridor fields require visualPath/,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects repeated visual path visits before merging", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    const segment = invalid.topology.corridorSegments[0];
    segment.drawNodes = [{id: "p", x: 1, y: 2}];
    segment.visualPath = {drawNodeIds: ["p", "p"]};
    expect(() => dataService.mergeNetzgrafikDto(invalid)).toThrowError(/Repeated DrawNode ID/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("does not reinterpret invalid visual points without IDs as legacy geometry", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const topology = structuredClone(dataService.getTopologyData());
    topology.corridorSegments[0].drawNodes = [{x: 1, y: 2}];
    expect(() => dataService.setTopologyData(topology)).toThrowError(/Missing DrawNode ID/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("detects reused-section conflicts caused only by visual point order", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService.getTopologyData().corridorSegments[0];
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "a", x: 10, y: 1},
            {id: "b", x: 20, y: 2},
          ],
          visualPath: {drawNodeIds: ["a", "b"]},
          visualSectionPaths: [],
        },
      ],
    });
    const before = structuredClone(dataService.getNetzgrafikDto());
    const incoming = structuredClone(before);
    const changed = incoming.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    changed.visualSectionPaths = [
      {sectionId: segment.trainrunSectionIds[0], drawNodeIds: ["b", "a"]},
    ];
    expect(() => dataService.mergeNetzgrafikDto(incoming)).toThrowError(/conflicting geometry/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects grouped pathPoints combined with visual paths before loading or merging", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    const segment = invalid.topology.corridorSegments[0] as CorridorPathDto;
    segment.pathPoints = [{nodeId: segment.sourceNodeId, position: {x: 1, y: 1}}];
    expect(() => dataService.loadNetzgrafikDto(structuredClone(invalid))).toThrowError(
      /require direct segments/,
    );
    expect(() => dataService.mergeNetzgrafikDto(invalid)).toThrowError(/require direct segments/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects ambiguous many-to-one section merges before changing the network", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const invalid = structuredClone(before);
    const section = structuredClone(invalid.trainrunSections[0]);
    section.id = Math.max(...invalid.trainrunSections.map((item) => item.id)) + 100;
    invalid.trainrunSections.push(section);
    expect(() => dataService.mergeNetzgrafikDto(invalid)).toThrowError(
      /multiple imported trainrun sections/,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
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
        sourceNodeId: corridor.sourceNodeId,
        targetNodeId: corridor.targetNodeId,
        drawNodes: [
          jasmine.objectContaining({
            ...corridor.drawNodes[0],
            trainrunSectionIds: pasted.trainrunSectionIds,
          }),
        ],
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
      jasmine.objectContaining({
        sourceNodeId: segment.sourceNodeId,
        targetNodeId: segment.targetNodeId,
        keepWhenUnused: true,
        drawNodes: [jasmine.objectContaining({x: 1400, y: 1000})],
      }),
    ]);
    dataService.loadNetzgrafikDto(copied);
    expect(dataService.getTopologyData().corridorSegments).toEqual([
      jasmine.objectContaining({
        sourceNodeId: segment.sourceNodeId,
        targetNodeId: segment.targetNodeId,
        manual: true,
        drawNodes: [jasmine.objectContaining({x: 1400, y: 1000, trainrunSectionIds: []})],
      }),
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
          jasmine.objectContaining({
            x: 50,
            y: 50,
          }),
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
    expect(copied).toEqual(
      jasmine.objectContaining({
        sourceNodeId: 0,
        targetNodeId: 1,
        keepWhenUnused: true,
        drawNodes: [jasmine.objectContaining({x: 50, y: 20})],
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
        drawNodes: [jasmine.objectContaining({x: 30, y: 40})],
      }),
    ]);
  });

  it("rejects corridor segments without two real endpoints", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const dangling: CorridorPathDto = {
      sourceNodeId: 0,
      targetNodeId: 900,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 100},
      drawNodes: [{x: 50, y: 20}],
    };
    expect(() => dataService.setTopologyData({corridorSegments: [dangling]})).toThrowError(
      "Corridor endpoint 900 is not a real node",
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("rejects duplicate segments in either direction before loading or changing topology", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const before = structuredClone(dataService.getNetzgrafikDto());
    const segment = dataService.getTopologyData().corridorSegments[0];
    const reversed = {
      ...segment,
      sourceNodeId: segment.targetNodeId,
      targetNodeId: segment.sourceNodeId,
      sourcePosition: segment.targetPosition,
      targetPosition: segment.sourcePosition,
      drawNodes: [...segment.drawNodes].reverse(),
    };
    const key = `${Math.min(segment.sourceNodeId, segment.targetNodeId)}:${Math.max(segment.sourceNodeId, segment.targetNodeId)}`;
    expect(() => dataService.setTopologyData({corridorSegments: [segment, reversed]})).toThrowError(
      `Duplicate corridor segment ${key}`,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
    const invalid = structuredClone(before);
    invalid.topology.corridorSegments.push(reversed);
    expect(() => dataService.loadNetzgrafikDto(invalid)).toThrowError(
      `Duplicate corridor segment ${key}`,
    );
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("preserves individual geometry when pasted corridors share a node pair", () => {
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
    const originalSections = new Map(
      dataService
        .getTopologyData()
        .corridorSegments.map((segment) => [
          `${segment.sourceNodeId}:${segment.targetNodeId}`,
          [...segment.trainrunSectionIds],
        ]),
    );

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
        drawNodes: [
          jasmine.objectContaining({
            x: 100,
            y: 40,
            retainWhenEmpty: true,
            trainrunSectionIds: originalSections.get("0:1"),
          }),
          jasmine.objectContaining({
            x: 150,
            y: 100,
            shared: false,
            retainWhenEmpty: true,
            trainrunSectionIds: first.trainrunSectionIds.filter(
              (id) => !originalSections.get("0:1").includes(id),
            ),
          }),
        ],
      }),
    );
    expect(second).toEqual(
      jasmine.objectContaining({
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 300, y: 0},
        targetPosition: {x: 600, y: 0},
        drawNodes: [
          jasmine.objectContaining({
            x: 400,
            y: 40,
            trainrunSectionIds: originalSections.get("1:2"),
            retainWhenEmpty: true,
          }),
        ],
      }),
    );
  });

  it("keeps a shared point shared when pasted sections use the identical geometry", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = dataService.getTopologyData();
    const segment = topology.corridorSegments[0];
    segment.drawNodes = [{x: 150, y: 80, shared: true}];
    asLegacy(segment);
    dataService.setTopologyData(topology);
    copyService.copyCurrentVisibleNetzgrafik();

    copyService.insertCopiedNetzgrafik();

    const pasted = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(pasted.drawNodes.length).toBe(1);
    expect(pasted.drawNodes[0].shared).toBeTrue();
    expect(pasted.drawNodes[0].trainrunSectionIds).toEqual(pasted.trainrunSectionIds);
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
