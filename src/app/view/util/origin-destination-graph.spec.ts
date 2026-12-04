import {DataService} from "../../services/data/data.service";
import {NodeService} from "../../services/data/node.service";
import {ResourceService} from "../../services/data/resource.service";
import {TrainrunService} from "../../services/data/trainrun.service";
import {TrainrunSectionService} from "../../services/data/trainrunsection.service";
import {BaseDataService} from "../../services/data/basedata.service";
import {NoteService} from "../../services/data/note.service";
import {LogService} from "../../logger/log.service";
import {LogPublishersService} from "../../logger/log.publishers.service";
import {LabelGroupService} from "../../services/data/labelgroup.service";
import {LabelService} from "../../services/data/label.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {NetzgrafikUnitTestingReconnectTrainrunSection} from "../../../integration-testing/netzgrafik.unit.test.reconnect.trainrunsections";
import {FilterService} from "../../services/ui/filter.service";
import {NetzgrafikColoringService} from "../../services/data/netzgrafikColoring.service";
import {Direction} from "../../data-structures/business.data.structures";
import {
  buildEdges,
  computeNeighbors,
  computeShortestPaths,
  topoSort,
} from "./origin-destination-graph";

describe("Origin-destination graph", () => {
  let dataService: DataService;
  let nodeService: NodeService;
  let trainrunService: TrainrunService;
  let trainrunSectionService: TrainrunSectionService;

  beforeEach(() => {
    const baseDataService = new BaseDataService();
    const resourceService = new ResourceService();
    const logService = new LogService(new LogPublishersService());
    const labelGroupService = new LabelGroupService();
    const labelService = new LabelService(labelGroupService);
    const filterService = new FilterService(labelService, labelGroupService);
    trainrunService = new TrainrunService(logService, labelService, filterService);
    trainrunSectionService = new TrainrunSectionService(trainrunService, filterService);
    nodeService = new NodeService(
      resourceService,
      trainrunService,
      trainrunSectionService,
      labelService,
      filterService,
    );
    dataService = new DataService(
      resourceService,
      nodeService,
      trainrunSectionService,
      trainrunService,
      baseDataService,
      new NoteService(labelService, filterService),
      labelService,
      labelGroupService,
      filterService,
      new NetzgrafikColoringService(),
    );
  });

  afterEach(() => {
    dataService.ngOnDestroy();
  });

  function buildGraph(trainrunId: number) {
    const nodes = nodeService.getNodes();
    return buildEdges(
      nodes,
      nodes,
      [trainrunService.getTrainrunFromId(trainrunId)],
      0,
      trainrunService,
      16 * 60,
    );
  }

  function shortestPaths(from: number, trainrunId: number) {
    const [edges, successors, expansion] = buildGraph(trainrunId);
    const neighbors = computeNeighbors(edges);
    return computeShortestPaths(from, neighbors, topoSort(neighbors), successors, expansion);
  }

  it("keeps both parts reachable after deleting the middle section of a round trip", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(4);

    expect(shortestPaths(0, 2).get(1)?.[2]).toEqual([3]);
    expect(shortestPaths(1, 2).get(0)?.[2]).toEqual([3]);
    expect(shortestPaths(2, 2).get(3)?.[2]).toEqual([5]);
    expect(shortestPaths(3, 2).get(2)?.[2]).toEqual([5]);
    expect(shortestPaths(0, 2).has(3)).toBeFalse();
    expect(shortestPaths(3, 2).has(0)).toBeFalse();
  });

  it("keeps both parts reachable in the forward direction only for a one-way trainrun", () => {
    const dto = NetzgrafikUnitTesting.getUnitTestNetzgrafik();
    dto.trainruns.find((trainrun) => trainrun.id === 2).direction = Direction.ONE_WAY;
    dataService.loadNetzgrafikDto(dto);
    trainrunSectionService.deleteTrainrunSection(4);

    expect(shortestPaths(0, 2).get(1)?.[2]).toEqual([3]);
    expect(shortestPaths(2, 2).get(3)?.[2]).toEqual([5]);
    expect(shortestPaths(1, 2).has(0)).toBeFalse();
    expect(shortestPaths(3, 2).has(2)).toBeFalse();
    expect(shortestPaths(0, 2).has(3)).toBeFalse();
  });

  it("includes the independent section in the reconnect fixture without duplicating sections", () => {
    dataService.loadNetzgrafikDto(
      NetzgrafikUnitTestingReconnectTrainrunSection.getUnitTestReconnectTrainrunSectionNetzgrafik(),
    );
    const [edges, successors] = buildGraph(1);
    const sectionEdges = edges.filter(
      ({v1, v2}) =>
        v1.isDeparture &&
        !v2.isDeparture &&
        v1.trainrunSectionId !== undefined &&
        v2.trainrunSectionId !== undefined,
    );

    // Four sections, two directions, 16 departures per direction at a 60-minute interval.
    expect(sectionEdges.length).toBe(4 * 2 * 16);
    expect(sectionEdges.filter(({v1}) => v1.trainrunSectionId === 4).length).toBe(2 * 16);
    expect(successors.has(3)).toBeFalse();
    expect(Array.from(successors.values())).not.toContain(4);
    expect(shortestPaths(8, 1).get(1)?.[2]).toEqual([4]);
    expect(shortestPaths(1, 1).get(8)?.[2]).toEqual([4]);
  });

  it("preserves a connected stopping trainrun in both directions", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    expect(shortestPaths(0, 0).get(2)?.[2]).toEqual([0, 1]);
    expect(shortestPaths(2, 0).get(0)?.[2]).toEqual([1, 0]);
  });
});
