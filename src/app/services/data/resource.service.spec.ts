import {DataService} from "../data/data.service";
import {NetzgrafikDto} from "../../data-structures/business.data.structures";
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

describe("ResourceService", () => {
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

  it("test - resource and node 1:1 link", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const allNodeResourceIds: number[] = [];
    nodeService.getNodes().forEach((n) => {
      const res = resourceService.getResource(n.getResourceId());
      if (res !== undefined) {
        allNodeResourceIds.push(n.getResourceId());
      }
      expect(res.getId()).toBe(n.getResourceId());
    });
    expect(new Set(allNodeResourceIds).size).toBe(nodeService.getNodes().length);
    const corridorIds = dataService.getTopologyData().corridorSegments.map((s) => s.resourceId);
    expect(
      resourceService
        .getResources()
        .map((resource) => resource.getId())
        .sort((a, b) => a - b),
    ).toEqual([...allNodeResourceIds, ...corridorIds].sort((a, b) => a - b));
  });

  it("creates independent resources without serializing derived segment section IDs", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = dataService.getNetzgrafikDto();
    const segments = dto.topology.corridorSegments;
    const resourceIds = segments.map((segment) => segment.resourceId);
    expect(new Set(resourceIds).size).toBe(resourceIds.length);
    segments.forEach((segment) => {
      expect(dto.resources.find((resource) => resource.id === segment.resourceId)?.trackCount).toBe(
        2,
      );
      expect(segment.trainrunSectionIds).toBeUndefined();
    });
    dataService.loadNetzgrafikDto(dto);
    dataService.getTopologyData().corridorSegments.forEach((segment) => {
      expect(segment.trainrunSectionIds).toEqual(
        dto.trainrunSections
          .filter(
            (section) =>
              (section.sourceNodeId === segment.sourceNodeId &&
                section.targetNodeId === segment.targetNodeId) ||
              (section.sourceNodeId === segment.targetNodeId &&
                section.targetNodeId === segment.sourceNodeId),
          )
          .map((section) => section.id)
          .sort((a, b) => a - b),
      );
    });
  });

  it("persists a changed track count without changing another corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const [first, second] = dataService.getTopologyData().corridorSegments;
    dataService.setCorridorTrackCount(first.sourceNodeId, first.targetNodeId, 4);
    const dto = dataService.getNetzgrafikDto();
    expect(dto.resources.find((resource) => resource.id === first.resourceId)?.trackCount).toBe(4);
    expect(dto.resources.find((resource) => resource.id === second.resourceId)?.trackCount).toBe(2);
    dataService.loadNetzgrafikDto(dto);
    expect(dataService.getCorridorTrackCount(first.resourceId)).toBe(4);
  });

  it("saves corridor segments as a flat list without grouping", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteAllVisibleTrainrunSections();
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: {x: 0, y: 0},
          targetPosition: {x: 100, y: 0},
          drawNodes: [{x: 50, y: 20}],
          manual: true,
        },
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: {x: 100, y: 0},
          targetPosition: {x: 200, y: 0},
          drawNodes: [],
          manual: true,
        },
      ],
    });

    const saved = dataService.getNetzgrafikDto();
    expect(saved.topology.corridorSegments.length).toBe(2);
    expect("corridors" in saved.topology).toBe(false);
    dataService.loadNetzgrafikDto(saved);
    expect(dataService.getNetzgrafikDto().topology).toEqual(saved.topology);

    dataService.setCorridorTrackCount(1, 2, 4);
    const changed = dataService.getNetzgrafikDto();
    expect(changed.topology.corridorSegments.length).toBe(2);
    expect(
      changed.resources.find(
        (resource) => resource.id === changed.topology.corridorSegments[1].resourceId,
      )?.trackCount,
    ).toBe(4);
  });

  it("flattens nested corridor groups from earlier files on load", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = dataService.getNetzgrafikDto();
    const nested = JSON.parse(
      JSON.stringify({
        ...dto,
        topology: {corridors: [{corridorSegments: dto.topology.corridorSegments}]},
      }),
    );
    dataService.loadNetzgrafikDto(nested);
    expect(dataService.getNetzgrafikDto().topology).toEqual(dto.topology);
  });

  it("does not save endpoint positions and derives them from node centers on load", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto: NetzgrafikDto = JSON.parse(JSON.stringify(dataService.getNetzgrafikDto()));
    expect(dto.topology.corridorSegments.length).toBeGreaterThan(0);
    dto.topology.corridorSegments.forEach((segment) => {
      expect(segment.sourcePosition).toBeUndefined();
      expect(segment.targetPosition).toBeUndefined();
    });
    dataService.loadNetzgrafikDto(dto);
    const segment = dataService.getTopologyData().corridorSegments[0];
    const node = nodeService.getNodeFromId(segment.sourceNodeId);
    expect(segment.sourcePosition).toEqual({
      x: node.getPositionX() + node.getNodeWidth() / 2,
      y: node.getPositionY() + node.getNodeHeight() / 2,
    });
  });

  it("migrates a legacy grouped path into independent nested corridor segments", () => {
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
    const dto = dataService.getNetzgrafikDto();
    const resourceId = dto.topology.corridorSegments[0].resourceId;
    const legacy = JSON.parse(
      JSON.stringify({
        ...dto,
        topology: {
          corridors: [
            {
              sourceNodeId: 0,
              targetNodeId: 2,
              sourcePosition: {x: 0, y: 0},
              targetPosition: {x: 200, y: 0},
              drawNodes: [{x: 50, y: 20}],
              pathPoints: [{position: {x: 50, y: 20}}, {nodeId: 1, position: {x: 100, y: 0}}],
              resourceId,
              manual: true,
            },
          ],
        },
      }),
    );

    dataService.loadNetzgrafikDto(legacy);
    const migrated = dataService.getNetzgrafikDto();
    const segments = migrated.topology.corridorSegments;
    expect(segments.length).toBe(2);
    expect(segments[0].drawNodes).toEqual([
      jasmine.objectContaining({id: "p0", x: 50, y: 20, keepWhenUnused: true}),
    ]);
    expect(new Set(segments.map((segment) => segment.resourceId)).size).toBe(2);
    expect(
      segments.every(
        (segment) =>
          migrated.resources.find((resource) => resource.id === segment.resourceId)?.trackCount ===
          2,
      ),
    ).toBeTrue();
  });

  it("test - data.service.ensureAllResourcesLinkedToNetzgrafikObjects", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const res001 = resourceService.createAndGetResource();
    const res002 = resourceService.createAndGetResource();
    const res003 = resourceService.createAndGetResource();
    expect(res001.getId()).toBe(resourceService.getResource(res001.getId()).getId());
    expect(res002.getId()).toBe(resourceService.getResource(res002.getId()).getId());
    expect(res003.getId()).toBe(resourceService.getResource(res003.getId()).getId());
    const linkedCount =
      nodeService.getNodes().length + dataService.getTopologyData().corridorSegments.length;
    expect(linkedCount + 3).toBe(resourceService.getResources().length);
    dataService.ensureAllResourcesLinkedToNetzgrafikObjects();
    expect(linkedCount).toBe(resourceService.getResources().length);
    [res001, res002, res003].forEach((resource) =>
      expect(resourceService.getResource(resource.getId())).toBeUndefined(),
    );
  });

  it("test - delete node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodeOfInterest = nodeService.getNodes()[1];
    nodeService.deleteNode(nodeOfInterest.getId());
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.some(
          (segment) =>
            segment.sourceNodeId === nodeOfInterest.getId() ||
            segment.targetNodeId === nodeOfInterest.getId(),
        ),
    ).toBeFalse();
    expect(resourceService.getResource(nodeOfInterest.getResourceId())).toBeUndefined();
    expect(resourceService.getResources().length).toBe(
      nodeService.getNodes().length + dataService.getTopologyData().corridorSegments.length,
    );
  });
});
