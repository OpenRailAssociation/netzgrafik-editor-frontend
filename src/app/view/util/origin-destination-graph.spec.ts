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
import {OriginDestinationService} from "../../services/analytics/origin-destination/components/origin-destination.service";
import {OriginDestinationComponent} from "../../services/analytics/origin-destination/components/origin-destination.component";
import {UiInteractionService} from "../../services/ui/ui.interaction.service";
import {UndoService} from "../../services/data/undo.service";
import {SVGMouseController} from "./svg.mouse.controller";
import {TestBed} from "@angular/core/testing";
import {FormsModule} from "@angular/forms";
import {SbbRadioButtonModule} from "@sbb-esta/angular/radio-button";
import {TranslatePipe} from "../../core/i18n/translate.pipe";
import {I18nService} from "../../core/i18n/i18n.service";
import {NEVER} from "rxjs";
import {
  buildEdges,
  computeNeighbors,
  computeOptimalPaths,
  computeShortestPaths,
  Edge,
  topoSort,
  Vertex,
} from "./origin-destination-graph";

describe("Origin-destination graph", () => {
  let dataService: DataService;
  let nodeService: NodeService;
  let trainrunService: TrainrunService;
  let trainrunSectionService: TrainrunSectionService;
  let filterService: FilterService;

  beforeEach(() => {
    const baseDataService = new BaseDataService();
    const resourceService = new ResourceService();
    const logService = new LogService(new LogPublishersService());
    const labelGroupService = new LabelGroupService();
    const labelService = new LabelService(labelGroupService);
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

  it("uses the actual radio controls to recompute the matrix and independently change its colors", async () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const service = new OriginDestinationService(nodeService, dataService, trainrunService);
    const compute = spyOn(service, "originDestinationData").and.callThrough();
    // The mouse/zoom controller is outside the scope of the objective-selector test.
    spyOn(SVGMouseController.prototype, "init");
    spyOn(SVGMouseController.prototype, "getViewboxProperties");
    await TestBed.configureTestingModule({
      declarations: [OriginDestinationComponent, TranslatePipe],
      imports: [FormsModule, SbbRadioButtonModule],
      providers: [
        {provide: OriginDestinationService, useValue: service},
        {
          provide: UiInteractionService,
          useValue: {
            zoomInObservable: NEVER,
            zoomOutObservable: NEVER,
            zoomResetObservable: NEVER,
            zoomFactorChanged: () => {},
          },
        },
        {provide: UndoService, useValue: {}},
        {provide: FilterService, useValue: filterService},
        {provide: NodeService, useValue: nodeService},
        {provide: TrainrunService, useValue: trainrunService},
        {provide: TrainrunSectionService, useValue: trainrunSectionService},
        {provide: I18nService, useValue: {translate: (key: string) => key}},
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(OriginDestinationComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(compute).toHaveBeenCalledWith("totalCost");
    const verifyCells = (mode: "totalCost" | "travelTime" | "transfers") => {
      const rows = compute.calls.mostRecent().returnValue;
      const textCells = Array.from(host.querySelectorAll("#zoom-group > text"));
      expect(textCells.length).toBeGreaterThan(0);
      expect(textCells.slice(0, rows.length).map((cell) => cell.textContent)).toEqual(
        rows.map((row) => (row.found ? String(row[mode]) : "")),
      );
    };
    verifyCells("totalCost");
    for (const mode of ["travelTime", "transfers", "totalCost"] as const) {
      const input = host.querySelector<HTMLInputElement>(`sbb-radio-button[value="${mode}"] input`);
      expect(input).not.toBeNull();
      input.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(compute.calls.mostRecent().args).toEqual([mode]);
      verifyCells(mode);
    }
    const before = compute.calls.count();
    host.querySelector<HTMLInputElement>('input[name="colorBy"][value="travelTime"]').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.colorBy).toBe("travelTime");
    expect(compute.calls.count()).toBe(before);
    verifyCells("totalCost");
    fixture.destroy();
  });

  it("preserves reachability and reports consistent metrics for the existing network in all modes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodes = nodeService.getNodes();
    const penalty = 5;
    const [edges, successors, expansion] = buildEdges(
      nodes,
      nodes,
      trainrunService.getTrainruns(),
      penalty,
      trainrunService,
      16 * 60,
    );
    const neighbors = computeNeighbors(edges);
    const vertices = topoSort(neighbors);
    nodes.forEach((node) => {
      const from = node.getId();
      const total = computeOptimalPaths(
        from,
        neighbors,
        vertices,
        successors,
        "totalCost",
        expansion,
      );
      const fastest = computeOptimalPaths(
        from,
        neighbors,
        vertices,
        successors,
        "travelTime",
        expansion,
      );
      const fewest = computeOptimalPaths(
        from,
        neighbors,
        vertices,
        successors,
        "transfers",
        expansion,
      );
      expect([...fastest.keys()]).toEqual([...total.keys()]);
      expect([...fewest.keys()]).toEqual([...total.keys()]);
      total.forEach((path, destination) => {
        const fast = fastest.get(destination);
        const few = fewest.get(destination);
        expect(path[0]).toBeLessThanOrEqual(fast[0] + 1e-8);
        expect(path[0]).toBeLessThanOrEqual(few[0] + 1e-8);
        expect(fast[3]).toBeLessThanOrEqual(path[3] + 1e-8);
        expect(fast[3]).toBeLessThanOrEqual(few[3] + 1e-8);
        expect(few[1]).toBeLessThanOrEqual(path[1]);
        expect(few[1]).toBeLessThanOrEqual(fast[1]);
        [path, fast, few].forEach(([cost, transfers, , travelTime]) => {
          expect(cost).toBeCloseTo(travelTime + penalty * transfers, 8);
        });
      });
    });
  });

  it("optimizes each criterion independently while preserving all metrics", () => {
    const start = new Vertex(0, true);
    const end = new Vertex(9, false);
    const edges: Edge[] = [];
    const addJourney = (legs: [number, number][], firstId: number) => {
      let previous = start;
      let time = 0;
      legs.forEach(([ride, wait], index) => {
        const id = firstId + index;
        const departure = new Vertex(index === 0 ? 0 : index, true, time + wait, id, id);
        time += wait + ride;
        const arrival = new Vertex(index === legs.length - 1 ? 9 : index + 1, false, time, id, id);
        edges.push(new Edge(previous, departure, index === 0 ? 0 : wait + 5));
        edges.push(new Edge(departure, arrival, ride));
        previous = arrival;
      });
      edges.push(new Edge(previous, end, 0));
    };
    addJourney([[20, 0]], 10);
    addJourney(
      [
        [3, 0],
        [3, 2],
      ],
      20,
    );
    addJourney(
      [
        [1, 0],
        [1, 1],
        [2, 1],
      ],
      30,
    );

    const neighbors = computeNeighbors(edges);
    const vertices = topoSort(neighbors);
    const successors = new Map<number, number>();
    expect(computeOptimalPaths(0, neighbors, vertices, successors, "totalCost").get(9)).toEqual([
      13,
      1,
      [20, 21],
      8,
    ]);
    expect(computeOptimalPaths(0, neighbors, vertices, successors, "travelTime").get(9)).toEqual([
      16,
      2,
      [30, 31, 32],
      6,
    ]);
    expect(computeOptimalPaths(0, neighbors, vertices, successors, "transfers").get(9)).toEqual([
      20,
      0,
      [10],
      20,
    ]);
    expect(computeShortestPaths(0, neighbors, vertices, successors).get(9)).toEqual([
      13,
      1,
      [20, 21],
    ]);
  });

  it("uses elapsed time to break equal-transfer ties and transfers to break equal-time ties", () => {
    const start = new Vertex(0, true);
    const end = new Vertex(9, false);
    const directDeparture = new Vertex(0, true, 0, 1, 1);
    const directArrival = new Vertex(9, false, 6, 1, 1);
    const slowerDeparture = new Vertex(0, true, 0, 2, 2);
    const slowerArrival = new Vertex(9, false, 10, 2, 2);
    const firstDeparture = new Vertex(0, true, 0, 3, 3);
    const firstArrival = new Vertex(4, false, 2, 3, 3);
    const secondDeparture = new Vertex(4, true, 3, 4, 4);
    const secondArrival = new Vertex(9, false, 6, 4, 4);
    const neighbors = computeNeighbors([
      new Edge(start, slowerDeparture, 0),
      new Edge(slowerDeparture, slowerArrival, 10),
      new Edge(slowerArrival, end, 0),
      new Edge(start, firstDeparture, 0),
      new Edge(firstDeparture, firstArrival, 2),
      new Edge(firstArrival, secondDeparture, 6),
      new Edge(secondDeparture, secondArrival, 3),
      new Edge(secondArrival, end, 0),
      new Edge(start, directDeparture, 0),
      new Edge(directDeparture, directArrival, 6),
      new Edge(directArrival, end, 0),
    ]);
    const vertices = topoSort(neighbors);
    const successors = new Map<number, number>();
    expect(computeOptimalPaths(0, neighbors, vertices, successors, "transfers").get(9)).toEqual([
      6,
      0,
      [1],
      6,
    ]);
    expect(computeOptimalPaths(0, neighbors, vertices, successors, "travelTime").get(9)).toEqual([
      6,
      0,
      [1],
      6,
    ]);
  });
});
