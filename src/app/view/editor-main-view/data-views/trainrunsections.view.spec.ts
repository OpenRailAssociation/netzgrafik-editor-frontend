import {DataService} from "../../../services/data/data.service";
import {NodeService} from "../../../services/data/node.service";
import {ResourceService} from "../../../services/data/resource.service";
import {TrainrunService} from "../../../services/data/trainrun.service";
import {TrainrunSectionService} from "../../../services/data/trainrunsection.service";
import {BaseDataService} from "../../../services/data/basedata.service";
import {NoteService} from "../../../services/data/note.service";
import {LabelGroupService} from "../../../services/data/labelgroup.service";
import {LabelService} from "../../../services/data/label.service";
import {NetzgrafikColoringService} from "../../../services/data/netzgrafikColoring.service";
import {UndoService} from "../../../services/data/undo.service";
import {CopyService} from "../../../services/data/copy.service";
import {LogService} from "../../../logger/log.service";
import {LogPublishersService} from "../../../logger/log.publishers.service";
import {FilterService} from "../../../services/ui/filter.service";
import {UiInteractionService} from "../../../services/ui/ui.interaction.service";
import {LoadPerlenketteService} from "../../../perlenkette/service/load-perlenkette.service";
import {NetzgrafikUnitTesting} from "../../../../integration-testing/netzgrafik.unit.testing";
import {EditorView} from "./editor.view";
import {EditorMainViewComponent} from "../editor-main-view.component";
import {
  PortAlignment,
  TimeLockDto,
  TrainrunSectionText,
} from "../../../data-structures/technical.data.structures";
import {TrainrunSectionsView} from "./trainrunsections.view";
import {Vec2D} from "../../../utils/vec2D";
import {LevelOfDetailService} from "../../../services/ui/level.of.detail.service";
import {ViewportCullService} from "../../../services/ui/viewport.cull.service";
import {PositionTransformationService} from "../../../services/util/position.transformation.service";
import {AutoLayoutService} from "src/app/services/util/auto-layout.service";
import {SimpleTrainrunSectionRouter} from "../../../services/util/trainrunsection.routing";
import {NODE_PIN_SPAN} from "../../rastering/definitions";
import {createCorridorBundlePath} from "./corridor.path";
import * as d3 from "d3";
import {ConfirmationDialogParameter} from "../../dialogs/confirmation-dialog/confirmation-dialog.component";
import {TopologyDto} from "../../../data-structures/business.data.structures";

describe("TrainrunSection-View", () => {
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
  let editorView: EditorView = null;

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

    const levelOfDetailService = new LevelOfDetailService(uiInteractionService);

    const viewportCullService = new ViewportCullService(
      uiInteractionService,
      nodeService,
      noteService,
      trainrunSectionService,
    );

    const positionTransformationService = new PositionTransformationService(
      trainrunSectionService,
      nodeService,
      noteService,
      uiInteractionService,
      viewportCullService,
    );

    const autoLayoutService = new AutoLayoutService(
      nodeService,
      uiInteractionService,
      trainrunService,
      trainrunSectionService,
      viewportCullService,
    );

    const controller = new EditorMainViewComponent(
      nodeService,
      trainrunSectionService,
      trainrunService,
      filterService,
      uiInteractionService,
      noteService,
      undefined,
      dataService,
      undoService,
      copyService,
      viewportCullService,
      levelOfDetailService,
      undefined,
      positionTransformationService,
      autoLayoutService,
    );

    new EditorView(
      controller,
      nodeService,
      trainrunService,
      trainrunSectionService,
      noteService,
      filterService,
      uiInteractionService,
      undoService,
      copyService,
      viewportCullService,
      levelOfDetailService,
      undefined,
      positionTransformationService,
      autoLayoutService,
    );

    controller.bindViewToServices();
    editorView = controller.editorView;
  });

  it("keeps node time positions on their endpoint legs while rendering a corridor route", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    SimpleTrainrunSectionRouter.setTrafficSideType("leftHand");
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const source = new Vec2D(0, 0);
    const sourceLeg = new Vec2D(0, 64);
    const targetLeg = new Vec2D(236, 200);
    const target = new Vec2D(300, 200);
    const route = [source, sourceLeg, new Vec2D(50, 200), targetLeg, target];
    const mainSegment: [Vec2D, Vec2D] = [new Vec2D(50, 200), targetLeg];

    ts.setRoutedPath(route, [source, sourceLeg, targetLeg, target], mainSegment);

    expect(ts.getPath()).toEqual([source, sourceLeg, targetLeg, target]);
    expect(ts.getRoutedPath()).toEqual(route);
    expect(ts.getDto().path.path).toEqual([
      {x: 0, y: 0},
      {x: 0, y: 64},
      {x: 236, y: 200},
      {x: 300, y: 200},
    ]);
    expect(ts.getTextPositionX(TrainrunSectionText.SourceDeparture)).toBe(12);
    expect(ts.getTextPositionY(TrainrunSectionText.SourceDeparture)).toBe(46);
    expect(ts.getTextPositionX(TrainrunSectionText.SourceArrival)).toBe(-12);
    expect(ts.getTextPositionY(TrainrunSectionText.SourceArrival)).toBe(18);
    expect(ts.getTextPositionX(TrainrunSectionText.TargetArrival)).toBe(282);
    expect(ts.getTextPositionY(TrainrunSectionText.TargetArrival)).toBe(188);
    expect(ts.getTextPositionX(TrainrunSectionText.TargetDeparture)).toBe(254);
    expect(ts.getTextPositionY(TrainrunSectionText.TargetDeparture)).toBe(212);
    expect(ts.getTextPositionX(TrainrunSectionText.TrainrunSectionTravelTime)).toBe(143);
    expect(
      TrainrunSectionsView.translateAndRotateText(
        ts,
        TrainrunSectionText.TrainrunSectionTravelTime,
      ),
    ).toContain("rotate(0, 0,0)");
    spyOn(editorView, "isTemporaryDisableFilteringOfItemsInViewEnabled").and.returnValue(true);
    expect(editorView.trainrunSectionsView["transformPath"](ts)).toEqual(route);

    ts.routeEdgeAndPlaceText();
    expect(ts.getRoutedPath()).toBeNull();
  });

  it("orders real endpoint ports to follow the adjacent DrawNode bundle", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2, 4].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const source = sections[0].getSourceNode();
    const waypointPosition = new Vec2D(source.getPositionX() + 100, source.getPositionY() - 400);
    const routes = sections.map((section, index) => ({
      section,
      waypoints: [
        {
          pointIndex: 1,
          waypoint: {
            position: waypointPosition,
            width: 96,
            height: 96,
            incomingAlignment: PortAlignment.Top,
            outgoingAlignment: PortAlignment.Right,
            incomingPortIndex: index,
            outgoingPortIndex: 2 - index,
          },
        },
      ],
      layouts: new Map(),
      useOrthogonal: false,
    }));
    const assignments = editorView.corridorView["createEndpointPortAssignments"](routes);
    const targetIndices = routes.map((route) => assignments.get(route).target.positionIndex);
    expect(targetIndices[0]).toBeGreaterThan(targetIndices[1]);
    expect(targetIndices[1]).toBeGreaterThan(targetIndices[2]);
  });

  it("uses only the trainrun paths belonging to each corridor edge", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2, 0].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    sections.forEach((section) => section.routeEdgeAndPlaceText());
    const source = sections[0].getSourceNode();
    const target = sections[0].getTargetNode();
    const sourcePosition = new Vec2D(source.getPositionX(), source.getPositionY());
    const targetPosition = new Vec2D(target.getPositionX(), target.getPositionY());
    const corridor: Parameters<(typeof editorView.corridorView)["getCorridorBandSegments"]>[0] = {
      key: "1:2",
      sourceNodeId: source.getId(),
      targetNodeId: target.getId(),
      sourcePosition: sourcePosition.toPointDto(),
      targetPosition: targetPosition.toPointDto(),
      drawNodes: [],
      points: [sourcePosition, targetPosition],
      pathNodeIds: [],
      sections,
    };
    const bands = editorView.corridorView["getCorridorBandSegments"](corridor);
    expect(bands.length).toBe(1);
    expect(bands[0].routes.length).toBe(2);
    expect(bands[0].routes).toContain(editorView.corridorView["getTrainrunRoutePath"](sections[0]));
    expect(bands[0].routes).toContain(editorView.corridorView["getTrainrunRoutePath"](sections[1]));
    expect(editorView.corridorView["getCorridorPath"](corridor)).toBe(
      createCorridorBundlePath(bands[0].routes, NODE_PIN_SPAN),
    );
  });

  it("draws an internal node connection only for a continuous corridor group", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const positions = nodes.map(
      (node) =>
        new Vec2D(
          node.getPositionX() + node.getNodeWidth() / 2,
          node.getPositionY() + node.getNodeHeight() / 2,
        ),
    );
    const corridor: Parameters<(typeof editorView.corridorView)["getCorridorNodeBands"]>[0] = {
      key: "0:1:2",
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: positions[0].toPointDto(),
      targetPosition: positions[2].toPointDto(),
      pathPoints: [{nodeId: 1, position: positions[1].toPointDto()}],
      drawNodes: [],
      points: positions,
      pathNodeIds: [1],
      sections: [],
    };
    const bands = editorView.corridorView["getCorridorNodeBands"](corridor);
    expect(bands.length).toBe(1);
    expect(bands[0].path).not.toContain("NaN");
    const separate: Parameters<(typeof editorView.corridorView)["getCorridorNodeBands"]>[0] = {
      ...corridor,
      key: "0:1",
      targetNodeId: 1,
      targetPosition: positions[1].toPointDto(),
      pathPoints: [],
      points: positions.slice(0, 2),
      pathNodeIds: [],
    };
    expect(editorView.corridorView["getCorridorNodeBands"](separate)).toEqual([]);
  });

  it("renders a separate pin at each end of every direct corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const points = nodes.map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    const corridor: Parameters<(typeof editorView.corridorView)["renderEndpoints"]>[0][number] = {
      key: "0:1:2",
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[2].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [1],
      sections: [],
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    editorView.corridorView["handleGroup"] = d3
      .select<SVGSVGElement, undefined>(svg)
      .selectAll<SVGGElement, undefined>("g")
      .data([undefined])
      .join("g");
    editorView.corridorView["renderEndpoints"]([corridor]);
    const pins = editorView.corridorView["handleGroup"]
      .selectAll<
        SVGCircleElement,
        {nodeId: number; sourcePointIndex: number; targetPointIndex: number}
      >("circle.corridor-endpoint-hit-area")
      .data();
    expect(pins.map((pin) => [pin.nodeId, pin.sourcePointIndex, pin.targetPointIndex])).toEqual([
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 2],
      [2, 1, 2],
    ]);
  });

  it("reattaches only the segment selected by an internal pin", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const nodes = [0, 1, 2, 3].map((id) => nodeService.getNodeFromId(id));
    const points = nodes
      .slice(0, 3)
      .map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    const sections = [0, 1].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const corridor: Parameters<(typeof view)["reattachSegment"]>[0] = {
      key: "0:1:2",
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[2].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [1],
      sections,
    };
    let topology: TopologyDto = {
      corridors: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: points[0].toPointDto(),
          targetPosition: points[1].toPointDto(),
          drawNodes: [],
        },
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: points[1].toPointDto(),
          targetPosition: points[2].toPointDto(),
          drawNodes: [],
        },
      ],
    };
    editorView.bindTopologyData(
      () => topology,
      (next) => (topology = next),
    );
    editorView.reconnectTrainrunSection = jasmine.createSpy("reconnect");
    spyOn(editorView, "refreshAfterCorridorChange");
    view["updateCorridors"] = () => {};
    view["renderCorridors"] = () => {};
    view["reattachSegment"](
      corridor,
      {
        key: "pin",
        corridorKey: corridor.key,
        side: "source",
        nodeId: 1,
        sourcePointIndex: 1,
        targetPointIndex: 2,
        position: points[1],
      },
      nodes[3],
    );
    expect(editorView.reconnectTrainrunSection).toHaveBeenCalledOnceWith(
      nodes[3],
      nodes[2],
      sections[1],
      false,
    );
    expect(
      topology.corridors.map(({sourceNodeId, targetNodeId}) => [sourceNodeId, targetNodeId]),
    ).toEqual([
      [0, 1],
      [3, 2],
    ]);
  });

  it("asks once before deleting occupied segments and preserves them on cancellation", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const sections = [0, 1].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const points = nodes.map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    let topology: TopologyDto = {
      corridors: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: points[0].toPointDto(),
          targetPosition: points[1].toPointDto(),
          drawNodes: [],
        },
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: points[1].toPointDto(),
          targetPosition: points[2].toPointDto(),
          drawNodes: [],
        },
      ],
    };
    editorView.bindTopologyData(
      () => topology,
      (next) => (topology = next),
    );
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"] = () => {};
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    editorView.deleteTrainrunSection = jasmine
      .createSpy("delete section")
      .and.callFake((section) => {
        view["currentTrainrunSections"] = view["currentTrainrunSections"].filter(
          (item) => item !== section,
        );
      });
    const dialogs: ConfirmationDialogParameter[] = [];
    uiInteractionService.confirmationDiagramDialog.subscribe((parameter) =>
      dialogs.push(parameter),
    );
    view["deleteCorridorEdges"](new Set(["0:1"]));
    expect(dialogs.length).toBe(1);
    dialogs[0].subject.next(false);
    expect(editorView.deleteTrainrunSection).not.toHaveBeenCalled();
    expect(topology.corridors.length).toBe(2);

    view["deleteCorridorEdges"](new Set(["0:1"]));
    expect(dialogs.length).toBe(2);
    dialogs[1].subject.next(true);
    expect(editorView.deleteTrainrunSection).toHaveBeenCalledOnceWith(sections[0]);
    expect(
      topology.corridors.map(({sourceNodeId, targetNodeId}) => [sourceNodeId, targetNodeId]),
    ).toEqual([[1, 2]]);

    view["deleteCorridorEdges"](new Set(["1:2"]));
    expect(dialogs.length).toBe(3);
    dialogs[2].subject.next(true);
    expect(topology.corridors).toEqual([]);
  });

  it("deletes all segments of a corridor group with one confirmation", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const sections = [0, 1].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const points = nodes.map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    const corridor: Parameters<(typeof view)["deleteCorridor"]>[0] = {
      key: "0:1:2",
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[2].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [1],
      sections,
    };
    let topology: TopologyDto = {
      corridors: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: points[0].toPointDto(),
          targetPosition: points[1].toPointDto(),
          drawNodes: [],
        },
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: points[1].toPointDto(),
          targetPosition: points[2].toPointDto(),
          drawNodes: [],
        },
      ],
    };
    editorView.bindTopologyData(
      () => topology,
      (next) => (topology = next),
    );
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"] = () => {};
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    editorView.deleteTrainrunSection = jasmine
      .createSpy("delete section")
      .and.callFake((section) => {
        view["currentTrainrunSections"] = view["currentTrainrunSections"].filter(
          (item) => item !== section,
        );
      });
    const dialogs: ConfirmationDialogParameter[] = [];
    uiInteractionService.confirmationDiagramDialog.subscribe((parameter) =>
      dialogs.push(parameter),
    );
    view["deleteCorridor"](corridor);
    expect(dialogs.length).toBe(1);
    dialogs[0].subject.next(true);
    expect(editorView.deleteTrainrunSection).toHaveBeenCalledTimes(2);
    expect(editorView.deleteTrainrunSection).toHaveBeenCalledWith(sections[0]);
    expect(editorView.deleteTrainrunSection).toHaveBeenCalledWith(sections[1]);
    expect(topology.corridors).toEqual([]);
  });

  it("removes all trainrun sections and topology for confirmed corridor edges using the service", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    let topology: TopologyDto = {corridors: []};
    editorView.bindTopologyData(
      () => topology,
      (next) => (topology = next),
    );
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    editorView.deleteTrainrunSection = (section) => {
      trainrunSectionService.deleteTrainrunSection(section.getId());
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    };
    const dialogs: ConfirmationDialogParameter[] = [];
    uiInteractionService.confirmationDiagramDialog.subscribe((parameter) =>
      dialogs.push(parameter),
    );
    view["deleteCorridorEdges"](new Set(["0:1", "1:2"]));
    expect(dialogs.length).toBe(1);
    dialogs[0].subject.next(true);
    expect(
      trainrunSectionService
        .getTrainrunSections()
        .some((section) =>
          ["0:1", "1:2"].includes(
            [section.getSourceNodeId(), section.getTargetNodeId()].sort((a, b) => a - b).join(":"),
          ),
        ),
    ).toBeFalse();
    expect(
      topology.corridors.some((segment) =>
        ["0:1", "1:2"].includes(
          [segment.sourceNodeId, segment.targetNodeId].sort((a, b) => a - b).join(":"),
        ),
      ),
    ).toBeFalse();
    expect(trainrunSectionService.getTrainrunSections().length).toBeGreaterThan(0);
  });

  it("undoes consecutive corridor edits with Ctrl+Z and ignores text inputs and readonly variants", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(true);
    const segment: TopologyDto["corridors"][number] = {
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 0},
      drawNodes: [],
    };
    dataService.setTopologyData({corridors: [segment]});
    editorView.refreshAfterCorridorChange();
    dataService.setTopologyData({corridors: [{...segment, drawNodes: [{x: 50, y: 20}]}]});
    editorView.refreshAfterCorridorChange();

    view.setActive(true);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent("keydown", {code: "KeyZ", ctrlKey: true, bubbles: true}));
    expect(dataService.getTopologyData().corridors[0].drawNodes.length).toBe(1);
    input.remove();
    writable.and.returnValue(false);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyZ", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridors[0].drawNodes.length).toBe(1);
    writable.and.returnValue(true);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyZ", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridors[0].drawNodes).toEqual([]);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyZ", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridors).toEqual([]);
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("undoes a corridor deletion and all its trainrun sections in one step", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    view["renderCorridors"] = () => {};
    undoService.recordCurrentVersion();
    const originalSections = trainrunSectionService.getDtos().map((section) => section.id);
    const originalTopology = structuredClone(dataService.getTopologyData());
    editorView.deleteTrainrunSection = (section) => {
      trainrunSectionService.deleteTrainrunSection(section.getId());
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    };
    const dialogs: ConfirmationDialogParameter[] = [];
    uiInteractionService.confirmationDiagramDialog.subscribe((parameter) =>
      dialogs.push(parameter),
    );
    view["deleteCorridorEdges"](new Set(["0:1", "1:2"]));
    dialogs[0].subject.next(true);
    expect(trainrunSectionService.getDtos().length).toBeLessThan(originalSections.length);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    view.setActive(true);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyZ", ctrlKey: true, bubbles: true}),
    );
    expect(trainrunSectionService.getDtos().map((section) => section.id)).toEqual(originalSections);
    expect(dataService.getTopologyData()).toEqual(originalTopology);
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("TrainrunSectionsView.translateAndRotateText - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.TrainrunSectionName,
    );
    expect(text).toBe("translate(576,116) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    expect(text).toBe("translate(576,116) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(text).toBe("translate(576,140) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.TrainrunSectionName,
    );
    expect(text).toBe("translate(576,116) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - SourceArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(ts, TrainrunSectionText.SourceArrival);
    expect(text).toBe("translate(436,124) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - TargetArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(ts, TrainrunSectionText.TargetArrival);
    expect(text).toBe("translate(716,132) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - SourceDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    expect(text).toBe("translate(464,100) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.translateAndRotateText - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const text = TrainrunSectionsView.translateAndRotateText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    expect(text).toBe("translate(688,156) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.isMuted - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const flag = TrainrunSectionsView.isMuted(ts, trainrunService.getTrainrunFromId(1), [1]);
    expect(flag).toBe(true);
  });

  it("TrainrunSectionsView.isMuted - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const flag = TrainrunSectionsView.isMuted(ts, trainrunService.getTrainrunFromId(1), undefined);
    expect(flag).toBe(true);
  });

  it("TrainrunSectionsView.isMuted - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const flag = TrainrunSectionsView.isMuted(ts, trainrunService.getTrainrunFromId(2), undefined);
    expect(flag).toBe(false);
  });

  it("TrainrunSectionsView.isMuted - 004", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const flag = TrainrunSectionsView.isMuted(ts, trainrunService.getTrainrunFromId(2), [
      ts.getTrainrunId(),
    ]);
    expect(flag).toBe(false);
  });

  it("TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const str = TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
      ts,
      trainrunService.getTrainrunFromId(2),
      [ts.getTrainrunId()],
    );
    expect(str).toBe(" Freq_20 ColorRef_S LinePatternRef_7/24");
  });

  it("TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const str = TrainrunSectionsView.createTrainrunSectionFrequencyClassAttribute(
      ts,
      trainrunService.getTrainrunFromId(4),
      undefined,
    );
    expect(str).toBe(" Freq_20 ColorRef_S LinePatternRef_7/24 muted");
  });

  it("TrainrunSectionsView.createSemicircle - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const str = TrainrunSectionsView.createSemicircle(ts, new Vec2D(100, 25));
    expect(str).toBe("M0,-4A4,4,0,1,1,0,4L0,0Z");
  });

  it("TrainrunSectionsView.createSemicircle - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const str = TrainrunSectionsView.createSemicircle(ts, ts.getPath()[3]);
    expect(str).toBe("M0,4A4,4,0,1,1,0,-4L0,0Z");
  });

  it("TrainrunSectionsView.getPosition - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v = TrainrunSectionsView.getPosition(ts, false);
    expect(v.getX()).toBe(734);
    expect(v.getY()).toBe(144);
  });

  it("TrainrunSectionsView.getPosition - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v = TrainrunSectionsView.getPosition(ts, true);
    expect(v.getX()).toBe(418);
    expect(v.getY()).toBe(112);
  });

  it("TrainrunSectionsView.getNode - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v = TrainrunSectionsView.getNode(ts, false);
    expect(v.getId()).toBe(2);
  });

  it("TrainrunSectionsView.getNode - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v = TrainrunSectionsView.getNode(ts, true);
    expect(v.getId()).toBe(1);
  });

  it("TrainrunSectionsView.hasWarning - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    const v2 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    const v4 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.hasWarning(ts, undefined);

    expect(v1).toBe(false);
    expect(v2).toBe(false);
    expect(v3).toBe(false);
    expect(v4).toBe(false);
    expect(v5).toBe(false);
    expect(v6).toBe(false);
  });

  it("TrainrunSectionsView.hasWarning - SourceDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v11 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    ts.setSourceDepartureWarning("warning", "warn me");
    const v12 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    const v2 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    const v4 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.hasWarning(ts, undefined);

    expect(v11).toBe(false);
    expect(v12).toBe(true);
    expect(v2).toBe(false);
    expect(v3).toBe(false);
    expect(v4).toBe(false);
    expect(v5).toBe(false);
    expect(v6).toBe(false);
  });

  it("TrainrunSectionsView.hasWarning - SourceArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    const v21 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    ts.setSourceArrivalWarning("warning", "warn me");
    const v22 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    const v4 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.hasWarning(ts, undefined);

    expect(v1).toBe(false);
    expect(v21).toBe(false);
    expect(v22).toBe(true);
    expect(v3).toBe(false);
    expect(v4).toBe(false);
    expect(v5).toBe(false);
    expect(v6).toBe(false);
  });

  it("TrainrunSectionsView.hasWarning - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    const v2 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    const v31 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    ts.setTargetDepartureWarning("warning", "warn me");
    const v32 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    const v4 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.hasWarning(ts, undefined);

    expect(v1).toBe(false);
    expect(v2).toBe(false);
    expect(v31).toBe(false);
    expect(v32).toBe(true);
    expect(v4).toBe(false);
    expect(v5).toBe(false);
    expect(v6).toBe(false);
  });

  it("TrainrunSectionsView.hasWarning - TargetArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceDeparture);
    const v2 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetDeparture);
    const v41 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    ts.setTargetArrivalWarning("warning", "warn me");
    const v42 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.hasWarning(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.hasWarning(ts, undefined);

    expect(v1).toBe(false);
    expect(v2).toBe(false);
    expect(v3).toBe(false);
    expect(v41).toBe(false);
    expect(v42).toBe(true);
    expect(v5).toBe(false);
    expect(v6).toBe(false);
  });

  it("TrainrunSectionsView.getTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.getTime(ts, TrainrunSectionText.SourceDeparture);
    const v2 = TrainrunSectionsView.getTime(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getTime(ts, TrainrunSectionText.TargetDeparture);
    const v4 = TrainrunSectionsView.getTime(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getTime(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    const v6 = TrainrunSectionsView.getTime(ts, undefined);

    expect(v1).toBe(39);
    expect(v2).toBe(21);
    expect(v3).toBe(11);
    expect(v4).toBe(49);
    expect(v5).toBe(10);
    expect(v6).toBe(0);
  });

  it("TrainrunSectionsView.getFormattedDisplayText - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTravelTimeDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayText(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe("10");
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayText - TargetArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTargetArrivalDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayText(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe("10");
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayText - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTargetDepartureDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayText(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe("10");
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayText - SourceArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setSourceArrivalDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayText(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe("10");
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayText - SourceDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setSourceDepartureDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.SourceArrival);
    const v3 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayText(ts, TrainrunSectionText.TargetArrival);
    const v5 = TrainrunSectionsView.getFormattedDisplayText(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayText(ts, undefined);
    expect(v1).toBe("10");
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);

    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth - SourceDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setSourceDepartureDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);
    expect(v1).toBe(20);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth - SourceArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setSourceArrivalDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(20);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTargetArrivalDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(20);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth - TargetArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTargetArrivalDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(20);
    expect(v5).toBe(undefined);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.getFormattedDisplayTextWidth - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const timeLockDto: TimeLockDto = {
      time: 10,
      consecutiveTime: -125,
      lock: true,
      warning: {
        title: "test warning",
        description: "just for test",
      },
      timeFormatter: {
        colorRef: null,
        stylePattern: "{{time}}",
        textWidth: 20,
        htmlStyle: undefined,
      },
    };
    ts.setTravelTimeDto(timeLockDto);

    const v1 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    const v2 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    const v3 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    const v4 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    const v5 = TrainrunSectionsView.getFormattedDisplayTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    const v6 = TrainrunSectionsView.getFormattedDisplayTextWidth(ts, undefined);
    expect(v1).toBe(undefined);
    expect(v2).toBe(undefined);
    expect(v3).toBe(undefined);
    expect(v4).toBe(undefined);
    expect(v5).toBe(20);
    expect(v6).toBe(undefined);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, false);
    expect(v1).toBe(false);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, true);
    expect(v1).toBe(true);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, false);
    expect(v1).toBe(false);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 004", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, true);
    expect(v1).toBe(true);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 005", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(6);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, true);
    expect(v1).toBe(false);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 006", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(6);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, false);
    expect(v1).toBe(true);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 007", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(7);
    ts.getPath()[1].setY(-1);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, true);
    expect(v1).toBe(true);
  });

  it("TrainrunSectionsView.enforceStartTextAnchor - 008", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(7);
    ts.getPath()[3].setX(ts.getPath()[2].getX());
    ts.getPath()[3].setY(ts.getPath()[2].getY() + 1000);
    const v1 = TrainrunSectionsView.enforceStartTextAnchor(ts, false);
    expect(v1).toBe(true);
  });

  it("TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue(ts, true);
    expect(v1).toBe("translate(498,80) rotate(0)");
  });

  it("TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue(ts, false);
    expect(v1).toBe("translate(654,112) rotate(0)");
  });

  it("TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(6);
    ts.getPath()[3].setX(ts.getPath()[2].getX());
    ts.getPath()[3].setY(ts.getPath()[2].getY() + 1000);
    const v1 = TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue(ts, false);
    expect(v1).toBe("translate(898,96) rotate(-90)");
  });

  it("TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(6);
    ts.getPath()[1].setX(ts.getPath()[0].getX());
    ts.getPath()[1].setY(ts.getPath()[0].getY());
    const v1 = TrainrunSectionsView.getAdditionTextCloseToNodePositioningValue(ts, true);
    expect(v1).toBe("translate(1054,272) rotate(-90)");
  });

  it("TrainrunSectionsView.getPositionX - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(ts, TrainrunSectionText.TrainrunSectionName);
    expect(v1).toBe(-8);
  });

  it("TrainrunSectionsView.getPositionX - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    expect(v1).toBe(8);
  });

  it("TrainrunSectionsView.getPositionX - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(ts, TrainrunSectionText.TargetDeparture);
    expect(v1).toBe(688);
  });

  it("TrainrunSectionsView.getPositionX - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe(0);
  });

  it("TrainrunSectionsView.getPositionY - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionY(ts, TrainrunSectionText.TrainrunSectionName);
    expect(v1).toBe(0);
  });

  it("TrainrunSectionsView.getPositionY - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(ts, TrainrunSectionText.TrainrunSectionName);
    expect(v1).toBe(-8);
  });

  it("TrainrunSectionsView.getPositionY - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionX(ts, TrainrunSectionText.TrainrunSectionTravelTime);
    expect(v1).toBe(8);
  });

  it("TrainrunSectionsView.getPositionY - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionY(ts, TrainrunSectionText.TargetDeparture);
    expect(v1).toBe(124);
  });

  it("TrainrunSectionsView.getPositionY - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getPositionY(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe(0);
  });

  it("TrainrunSectionsView.getAdditionPositioningAttr - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const v1 = TrainrunSectionsView.getAdditionPositioningAttr(
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    expect(v1).toBe("transform");
  });

  it("TrainrunSectionsView.getAdditionPositioningAttr - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const v1 = TrainrunSectionsView.getAdditionPositioningAttr(TrainrunSectionText.TargetDeparture);
    expect(v1).toBe("dy");
  });

  it("TrainrunSectionsView.getAdditionPositioningAttr - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const v1 = TrainrunSectionsView.getAdditionPositioningAttr(
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe("");
  });

  it("TrainrunSectionsView.getAdditionPositioningValue - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getAdditionPositioningValue(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    expect(v1).toBe("translate(576,84) rotate(9.659893078442336, 0,0) ");
  });

  it("TrainrunSectionsView.getAdditionPositioningValue - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getAdditionPositioningValue(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    expect(v1).toBe(1.5);
  });

  it("TrainrunSectionsView.getAdditionPositioningValue - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getAdditionPositioningValue(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe(0);
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(1);
    t.setTrainrunFrequency(dataService.getTrainrunFrequency(4));
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(10, t);
    expect(v1).toBe("");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(1);
    t.setTrainrunFrequency(dataService.getTrainrunFrequency(4));
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(180, t);
    expect(v1).toBe(" OddFrequency");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(1);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementOddOffsetTag(10, t);
    expect(v1).toBe("");
  });

  it("TrainrunSectionsView.formatTime - 001", () => {
    const v1 = TrainrunSectionsView.formatTime(2504.1978, 0);
    expect(v1).toBe(2504);
  });

  it("TrainrunSectionsView.formatTime - 002", () => {
    const v1 = TrainrunSectionsView.formatTime(2504.1978, 1);
    expect(v1).toBe(2504.2);
  });

  it("TrainrunSectionsView.formatTime - 003", () => {
    const v1 = TrainrunSectionsView.formatTime(2504.1978, 2);
    expect(v1).toBe(2504.2);
  });

  it("TrainrunSectionsView.formatTime - 004", () => {
    const v1 = TrainrunSectionsView.formatTime(2504.1978, 3);
    expect(v1).toBe(2504.198);
  });

  it("TrainrunSectionsView.formatTime - 005", () => {
    const v1 = TrainrunSectionsView.formatTime(2504.1978, 4);
    expect(v1).toBe(2504.1978);
  });

  it("TrainrunSectionsView.isBothSideNonStop - 005", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.isBothSideNonStop(ts);
    expect(v1).toBe(false);
  });

  it("TrainrunSectionsView.extractTrainrunName - 005", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.extractTrainrunName(ts);
    expect(v1).toBe("S1");
  });

  it("TrainrunSectionsView.extractTrainrunName - 005", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    const v0 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(0),
      editorView,
      "sourceToTarget",
    );
    expect(v0).toBe("10'");

    const v1 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(1),
      editorView,
      "sourceToTarget",
    );
    expect(v1).toBe("10'");

    const v2 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(2),
      editorView,
      "sourceToTarget",
    );
    expect(v2).toBe("20'");

    const v3 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(3),
      editorView,
      "sourceToTarget",
    );
    expect(v3).toBe("49' (39')");

    const v4 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(4),
      editorView,
      "sourceToTarget",
    );
    expect(v4).toBe("49' (10')");

    const v5 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(5),
      editorView,
      "sourceToTarget",
    );
    expect(v5).toBe("51'");

    const v6 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(6),
      editorView,
      "sourceToTarget",
    );
    expect(v6).toBe("10'");

    const v7 = TrainrunSectionsView.extractTravelTime(
      trainrunSectionService.getTrainrunSectionFromId(7),
      editorView,
      "sourceToTarget",
    );
    expect(v7).toBe("10'");
  });

  it("TrainrunSectionsView.extractTrainrunName - 006", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(4);
    const n1 = ts.getSourceNode();
    const n2 = ts.getTargetNode();
    const t1 = n1.getTransition(ts.getId());
    const t2 = n2.getTransition(ts.getId());
    t1.setIsNonStopTransit(true);
    t2.setIsNonStopTransit(true);
    const v0 = TrainrunSectionsView.extractTravelTime(ts, editorView, "sourceToTarget");
    expect(v0).toBe("(10')");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - TrainrunSectionNumberOfStops", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
      ts.getTrainrun(),
      [ts.getTrainrunId()],
    );
    expect(v1).toBe(undefined);
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - TrainrunSectionName", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.TrainrunSectionName,
      ts.getTrainrun(),
      [ts.getTrainrunId()],
    );
    expect(v1).toBe(
      "edge_text Freq_30 ColorRef_S LinePatternRef_7/24 TrainrunSectionName ColorRef_S",
    );
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - SourceArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.SourceArrival,
      trainrunService.getTrainrunFromId(1),
      undefined,
    );
    expect(v1).toBe("edge_text SourceArrival  ColorRef_S");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - SourceDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.SourceDeparture,
      trainrunService.getTrainrunFromId(1),
      [0, 1, 2],
    );
    expect(v1).toBe("edge_text SourceDeparture  ColorRef_S");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - TargetDeparture", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.TargetDeparture,
      trainrunService.getTrainrunFromId(1),
      [0, 1, 2],
    );
    expect(v1).toBe("edge_text TargetDeparture  ColorRef_S");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - TargetArrival", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.TargetArrival,
      trainrunService.getTrainrunFromId(1),
      [0, 1, 2],
    );
    expect(v1).toBe("edge_text TargetArrival  ColorRef_S");
  });

  it("TrainrunSectionsView.getTrainrunSectionTimeElementClass - TrainrunSectionTravelTime", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionTimeElementClass(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
      trainrunService.getTrainrunFromId(1),
      [0, 1, 2],
    );
    expect(v1).toBe("edge_text TrainrunSectionTravelTime  ColorRef_S");
  });

  it("TrainrunSectionsView.getTrainrunSectionValueToShow - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());

    const v0 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.TrainrunSectionNumberOfStops,
      editorView,
    );
    expect(v0).toBe(undefined);

    const v1 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.TrainrunSectionName,
      editorView,
    );
    expect(v1).toBe("IC1");

    const v2 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.TargetDeparture,
      editorView,
    );
    expect(v2).toBe(50);

    const v3 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.TargetArrival,
      editorView,
    );
    expect(v3).toBe(10);

    const v4 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.SourceDeparture,
      editorView,
    );
    expect(v4).toBe(0);

    const v5 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.SourceArrival,
      editorView,
    );
    expect(v5).toBe(0);

    const v6 = TrainrunSectionsView.getTrainrunSectionValueToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      TrainrunSectionText.TrainrunSectionTravelTime,
      editorView,
    );
    expect(v6).toBe("10'");
  });

  it("TrainrunSectionsView.getTrainrunSectionValueTextWidth - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe(20);
    const v2 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionName,
    );
    expect(v2).toBe(20);
    const v3 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    expect(v3).toBe(20);
    const v4 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    expect(v4).toBe(20);
    const v5 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    expect(v5).toBe(20);
    const v6 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    expect(v6).toBe(20);
    const v7 = TrainrunSectionsView.getTrainrunSectionValueTextWidth(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    expect(v7).toBe(20);
  });

  it("TrainrunSectionsView.getTrainrunSectionValueHtmlStyle - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const ts = trainrunSectionService.getTrainrunSectionFromId(2);
    const v1 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.TrainrunSectionNumberOfStops,
    );
    expect(v1).toBe(undefined);
    const v2 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.TrainrunSectionName,
    );
    expect(v2).toBe(undefined);
    const v3 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.SourceArrival,
    );
    expect(v3).toBe(undefined);
    const v4 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.SourceDeparture,
    );
    expect(v4).toBe(undefined);
    const v5 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.TargetArrival,
    );
    expect(v5).toBe(undefined);
    const v6 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.TargetDeparture,
    );
    expect(v6).toBe(undefined);
    const v7 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(
      ts,
      TrainrunSectionText.TrainrunSectionTravelTime,
    );
    expect(v7).toBe(undefined);
    const v8 = TrainrunSectionsView.getTrainrunSectionValueHtmlStyle(ts, undefined);
    expect(v8).toBe(undefined);
  });

  it("TrainrunSectionsView.getTrainrunSectionNextAndDestinationNodeToShow - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const v0 = TrainrunSectionsView.getTrainrunSectionNextAndDestinationNodeToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      editorView,
      false,
    );
    expect(v0).toBe("BN");
    const v1 = TrainrunSectionsView.getTrainrunSectionNextAndDestinationNodeToShow(
      trainrunSectionService.getTrainrunSectionFromId(0),
      editorView,
      true,
    );
    expect(v1).toBe("ZUE");
  });
});
