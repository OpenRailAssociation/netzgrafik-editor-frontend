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
    expect(allNodeResourceIds.length).toBe(resourceService.getResources().length);
  });

  it("creates independent two-track resources and assigns every section to a corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = dataService.getNetzgrafikDto();
    const resourceIds = dto.topology.corridors.map((segment) => segment.resourceId);
    expect(new Set(resourceIds).size).toBe(resourceIds.length);
    dto.topology.corridors.forEach((segment) => {
      expect(dto.resources.find((resource) => resource.id === segment.resourceId)?.trackCount).toBe(
        2,
      );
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
    expect(
      dto.topology.corridors.flatMap((segment) => segment.trainrunSectionIds).sort((a, b) => a - b),
    ).toEqual(dto.trainrunSections.map((section) => section.id).sort((a, b) => a - b));
  });

  it("persists a changed track count without changing another corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const [first, second] = dataService.getTopologyData().corridors;
    dataService.setCorridorTrackCount(first.sourceNodeId, first.targetNodeId, 4);
    const dto = dataService.getNetzgrafikDto();
    expect(dto.resources.find((resource) => resource.id === first.resourceId)?.trackCount).toBe(4);
    expect(dto.resources.find((resource) => resource.id === second.resourceId)?.trackCount).toBe(2);
    dataService.loadNetzgrafikDto(dto);
    expect(dataService.getCorridorTrackCount(first.resourceId)).toBe(4);
  });

  it("test - data.service.ensureAllResourcesLinkedToNetzgrafikObjects", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const res001 = resourceService.createAndGetResource();
    const res002 = resourceService.createAndGetResource();
    const res003 = resourceService.createAndGetResource();
    expect(res001.getId()).toBe(resourceService.getResource(res001.getId()).getId());
    expect(res002.getId()).toBe(resourceService.getResource(res002.getId()).getId());
    expect(res003.getId()).toBe(resourceService.getResource(res003.getId()).getId());
    expect(nodeService.getNodes().length + 3).toBe(resourceService.getResources().length);
    dataService.ensureAllResourcesLinkedToNetzgrafikObjects();
    expect(nodeService.getNodes().length).toBe(resourceService.getResources().length);
  });

  it("test - delete node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodeOfInterest = nodeService.getNodes()[1];
    nodeService.deleteNode(nodeOfInterest.getId());
    expect(nodeService.getNodes().length).toBe(resourceService.getResources().length);
  });
});
