import {Direction} from "../../data-structures/business.data.structures";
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
import {LabelService} from "../data/label.service";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "../data/netzgrafikColoring.service";
import {AnalyticsService} from "./analytics.service";
import {
  buildEdges,
  computeNeighbors,
  computeShortestPaths,
  topoSort,
} from "../../view/util/origin-destination-graph";

describe("Analytics non-stop paths", () => {
  let dataService: DataService;
  let nodeService: NodeService;
  let trainrunService: TrainrunService;
  let sectionService: TrainrunSectionService;
  let analytics: AnalyticsService;

  beforeEach(() => {
    const baseDataService = new BaseDataService();
    const resourceService = new ResourceService();
    const logService = new LogService(new LogPublishersService());
    const labelGroupService = new LabelGroupService();
    const labelService = new LabelService(labelGroupService);
    const filterService = new FilterService(labelService, labelGroupService);
    trainrunService = new TrainrunService(logService, labelService, filterService);
    sectionService = new TrainrunSectionService(trainrunService, filterService);
    nodeService = new NodeService(
      resourceService,
      trainrunService,
      sectionService,
      labelService,
      filterService,
    );
    dataService = new DataService(
      resourceService,
      nodeService,
      sectionService,
      trainrunService,
      baseDataService,
      new NoteService(labelService, filterService),
      labelService,
      labelGroupService,
      filterService,
      new NetzgrafikColoringService(),
    );
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    analytics = new AnalyticsService(nodeService, sectionService, trainrunService);
  });

  afterEach(() => {
    analytics.ngOnDestroy();
    dataService.ngOnDestroy();
  });

  function reachable(sectionId: number, nodeId: number, destinationId: number): boolean {
    analytics.calculateShortestDistanceNodesFromStartingTrainrunSection(sectionId, nodeId);
    return analytics.findAllShortestDistanceNodesSubject.value.some(
      (result) => result.node.getId() === destinationId,
    );
  }

  function paths(from: number) {
    const nodes = nodeService.getNodes();
    const [edges, successors, expansion] = buildEdges(
      nodes,
      nodes,
      [trainrunService.getTrainrunFromId(2)],
      0,
      trainrunService,
      24 * 60,
    );
    const neighbors = computeNeighbors(edges);
    return computeShortestPaths(from, neighbors, topoSort(neighbors), successors, expansion);
  }

  it("constrains the first hop to the physical departure section in either direction", () => {
    spyOn(trainrunService, "getVisibleTrainruns").and.returnValue([
      trainrunService.getTrainrunFromId(2),
    ]);

    expect(reachable(3, 0, 2)).toBeTrue();
    expect(reachable(4, 2, 0)).toBeTrue();
    expect(reachable(4, 0, 2)).toBeFalse();
    expect(reachable(3, 2, 0)).toBeFalse();
  });

  it("keeps stopping services reachable from their selected departure section", () => {
    spyOn(trainrunService, "getVisibleTrainruns").and.returnValue([
      trainrunService.getTrainrunFromId(0),
    ]);
    expect(reachable(0, 0, 2)).toBeTrue();
  });

  it("reconstructs non-stop sections in travel order in both directions", () => {
    expect(paths(0).get(2)?.[2]).toEqual([3, 4]);
    expect(paths(2).get(0)?.[2]).toEqual([4, 3]);
  });

  it("preserves travel order and transfer count across a non-stop chain and a later stop", () => {
    const forward = paths(0).get(3);
    const reverse = paths(3).get(0);
    expect(forward?.[2]).toEqual([3, 4, 5]);
    expect(reverse?.[2]).toEqual([5, 4, 3]);
    expect(forward?.[1]).toBe(0);
    expect(reverse?.[1]).toBe(0);
  });

  it("does not expose intermediate non-stop nodes as departure or arrival stops", () => {
    nodeService.getNodeFromId(2).getTransitions()[0].setIsNonStopTransit(true);
    expect(paths(0).get(3)?.[2]).toEqual([3, 4, 5]);
    expect(paths(3).get(0)?.[2]).toEqual([5, 4, 3]);
    expect(paths(0).get(3)?.[1]).toBe(0);
    expect(paths(3).get(0)?.[1]).toBe(0);
    expect(paths(0).has(1)).toBeFalse();
    expect(paths(0).has(2)).toBeFalse();
    expect(paths(1).has(3)).toBeFalse();
    expect(paths(2).has(3)).toBeFalse();

    spyOn(trainrunService, "getVisibleTrainruns").and.returnValue([
      trainrunService.getTrainrunFromId(2),
    ]);
    expect(reachable(3, 0, 3)).toBeTrue();
    expect(reachable(5, 3, 0)).toBeTrue();
    expect(reachable(4, 0, 3)).toBeFalse();
    expect(reachable(4, 3, 0)).toBeFalse();
  });

  it("reconstructs a one-way non-stop chain without introducing reverse journeys", () => {
    const dto = NetzgrafikUnitTesting.getUnitTestNetzgrafik();
    dto.trainruns.find((trainrun) => trainrun.id === 2).direction = Direction.ONE_WAY;
    dataService.loadNetzgrafikDto(dto);

    expect(paths(0).get(2)?.[2]).toEqual([3, 4]);
    expect(paths(0).get(3)?.[2]).toEqual([3, 4, 5]);
    expect(paths(2).has(0)).toBeFalse();

    spyOn(trainrunService, "getVisibleTrainruns").and.returnValue([
      trainrunService.getTrainrunFromId(2),
    ]);
    expect(reachable(3, 0, 2)).toBeTrue();
    expect(reachable(4, 2, 0)).toBeFalse();
  });

  it("preserves the physical section order across a transfer to a reverse express", () => {
    spyOn(trainrunService, "getVisibleTrainruns").and.returnValue([
      trainrunService.getTrainrunFromId(2),
      trainrunService.getTrainrunFromId(3),
    ]);
    analytics.calculateShortestDistanceNodesFromStartingTrainrunSection(6, 4);
    const result = analytics.findAllShortestDistanceNodesSubject.value.find(
      (node) => node.node.getId() === 0,
    );
    expect(result?.path.map((section) => section.getId())).toEqual([6, 4, 3]);
  });
});
