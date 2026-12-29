import * as d3 from "d3";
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
import {I18nService} from "../../../core/i18n/i18n.service";
import {LogPublishersService} from "../../../logger/log.publishers.service";
import {FilterService} from "../../../services/ui/filter.service";
import {UiInteractionService} from "../../../services/ui/ui.interaction.service";
import {LoadPerlenketteService} from "../../../perlenkette/service/load-perlenkette.service";
import {EditorView} from "./editor.view";
import {EditorMainViewComponent} from "../editor-main-view.component";
import {NetzgrafikUnitTesting} from "../../../../integration-testing/netzgrafik.unit.testing";
import {TransitionsView} from "./transitions.view";
import {LevelOfDetailService} from "../../../services/ui/level.of.detail.service";
import {ViewportCullService} from "../../../services/ui/viewport.cull.service";
import {PositionTransformationService} from "../../../services/util/position.transformation.service";
import {AutoLayoutService} from "../../../services/util/auto-layout.service";
import {TransitionViewObject} from "./transitionViewObject";
import {SimpleTrainrunSectionRouter} from "../../../services/util/trainrunsection.routing";
import {ConnectionsViewObject} from "./connectionViewObject";

describe("Transitions-View", () => {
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
      logService,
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
      logService,
      new I18nService(),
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

  it("transitionsView constructor test", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    new TransitionsView(editorView);
  });

  it("shows regular transition lines outside corridor mode", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const transition = nodeService
      .getNodes()
      .flatMap((node) => node.getTransitions())
      .find((item) => item.getIsNonStopTransit());
    if (!transition) {
      throw new Error("Expected a non-stop transition in the test graph");
    }

    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    const svg = d3.select<SVGSVGElement, undefined>(svgElement);
    const view = new TransitionsView(editorView);
    view.setGroup(svg.append("g"));
    view.createTransitions([transition], null, [], false);

    expect(svg.select("path.corridor-transition-band").empty()).toBe(true);
    expect(svg.select("path.transition_line").attr("display")).toBeNull();
    svg.remove();
  });

  it("routes a real-node transition through the same virtual ports as its DrawNode section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const node = nodeService.getNodeFromId(1);
    const transition = node.getTransitions().find((item) => item.getId() === 0);
    const port1 = node.getPort(transition.getPortId1());
    const port2 = node.getPort(transition.getPortId2());
    const originalPorts = node.getPorts().map((port) => port.getDto());
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: {x: 32, y: 32},
          targetPosition: {x: 320, y: 32},
          drawNodes: [{x: 350, y: 300}],
        },
      ],
    });
    editorView.corridorView.prepareRouting(trainrunSectionService.getTrainrunSections());
    const routingPort1 = editorView.corridorView.getRoutingPort(node, port1);
    const routingPort2 = editorView.corridorView.getRoutingPort(node, port2);
    expect(routingPort1).not.toBe(port1);
    expect(routingPort1.getPositionAlignment()).not.toBe(port1.getPositionAlignment());
    expect(routingPort2).toBe(port2);
    const path = new TransitionViewObject(editorView, transition).path;
    expect(path).toEqual(
      SimpleTrainrunSectionRouter.routeTransition(node, routingPort1, routingPort2),
    );
    const sectionPath = port1.getTrainrunSection().getPath();
    const sectionEndpoint =
      port1.getTrainrunSection().getSourceNodeId() === node.getId()
        ? sectionPath[0]
        : sectionPath[sectionPath.length - 1];
    expect(sectionEndpoint).toEqual(
      SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(node, routingPort1),
    );
    expect(node.getPorts().map((port) => port.getDto())).toEqual(originalPorts);

    const topology = dataService.getTopologyData();
    topology.corridorSegments[0].drawNodes = [{id: "p", x: 100, y: 32}];
    topology.corridorSegments[0].visualPath = {drawNodeIds: ["p"]};
    topology.corridorSegments[0].visualTrainrunSectionPaths = [];
    dataService.setTopologyData(topology);
    editorView.corridorView.prepareRouting(trainrunSectionService.getTrainrunSections());
    const movedPort = editorView.corridorView.getRoutingPort(node, port1);
    expect(movedPort.getPositionAlignment()).not.toBe(routingPort1.getPositionAlignment());
    expect(new TransitionViewObject(editorView, transition).path).toEqual(
      SimpleTrainrunSectionRouter.routeTransition(node, movedPort, port2),
    );

    dataService.setTopologyData({corridorSegments: []});
    editorView.corridorView.prepareRouting(trainrunSectionService.getTrainrunSections());
    expect(editorView.corridorView.getRoutingPort(node, port1)).toBe(port1);
    expect(new TransitionViewObject(editorView, transition).path).toEqual(
      SimpleTrainrunSectionRouter.routeTransition(node, port1, port2),
    );
  });

  it("uses pasted corridor geometry for routing on the final section update", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const node = nodeService.getNodeFromId(1);
    const transition = node.getTransitions().find((item) => item.getId() === 0);
    const port = node.getPort(transition.getPortId1());
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: {x: 32, y: 32},
          targetPosition: {x: 320, y: 32},
          drawNodes: [{x: 350, y: 300}],
        },
      ],
    });
    copyService.copyCurrentVisibleNetzgrafik();
    dataService.setTopologyData({corridorSegments: []});
    const subscription = trainrunSectionService.trainrunSections.subscribe((sections) => {
      editorView.corridorView.prepareRouting(sections);
    });
    expect(editorView.corridorView.getRoutingPort(node, port)).toBe(port);
    dataService.setTopologyData({corridorSegments: []});
    const originalSectionIds = new Set(
      trainrunSectionService.getTrainrunSections().map((section) => section.getId()),
    );

    copyService.insertCopiedNetzgrafik();

    const copiedSections = trainrunSectionService
      .getTrainrunSections()
      .filter((section) => !originalSectionIds.has(section.getId()));
    expect(
      copiedSections.some(
        (section) =>
          section.getSourceNodeId() === 0 &&
          section.getTargetNodeId() === 1 &&
          section.getRoutedPath() !== null,
      ),
    ).toBeTrue();
    subscription.unsubscribe();
  });

  it("uses a single existing corridor for multiple train sections on JSON load", () => {
    const netzgrafik = NetzgrafikUnitTesting.getUnitTestNetzgrafik();
    netzgrafik.topology = JSON.parse(
      JSON.stringify({
        corridorSegments: [
          {
            sourceNodeId: 0,
            targetNodeId: 1,
            sourcePosition: {x: 32, y: 32},
            targetPosition: {x: 320, y: 32},
            drawNodes: [{x: 350, y: 300}],
          },
        ],
      }),
    );
    dataService.loadNetzgrafikDto(netzgrafik);

    editorView.corridorView.prepareRouting(trainrunSectionService.getTrainrunSections());

    const matching = dataService
      .getTopologyData()
      .corridorSegments.filter((corridor) =>
        [corridor.sourceNodeId, corridor.targetNodeId]
          .sort((a, b) => a - b)
          .every((id, i) => id === i),
      );
    expect(matching.length).toBe(1);
    expect(matching[0].drawNodes).toEqual([
      jasmine.objectContaining({id: "p0", x: 350, y: 300, trainrunSectionIds: [0, 3]}),
    ]);
    const sections = trainrunSectionService
      .getTrainrunSections()
      .filter((section) =>
        [section.getSourceNodeId(), section.getTargetNodeId()]
          .sort((a, b) => a - b)
          .every((id, i) => id === i),
      );
    expect(sections.length).toBeGreaterThan(1);
    expect(sections.every((section) => section.getRoutedPath() !== null)).toBeTrue();
  });

  it("shows trainrun transitions at full opacity in corridor mode without enabling editing", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const transitions = nodeService.getNodeFromId(1).getTransitions();
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const svg = d3.select<SVGSVGElement, undefined>(svgElement);
    const view = new TransitionsView(editorView);
    view.setGroup(svg.append("g"));
    expect(transitions.length).toBeGreaterThan(1);
    view.createTransitions(transitions, null, [], false);
    view.setCorridorMode(true);
    view.createTransitions(transitions, null, [], false);
    const lines = svg.selectAll<SVGPathElement, unknown>("path.transition_line");
    expect(lines.size()).toBeGreaterThan(1);
    lines.each(function () {
      expect(this.getAttribute("display")).toBeNull();
      expect(this.getAttribute("opacity")).toBeNull();
      expect(this.style.pointerEvents).toBe("none");
    });
    view.setCorridorMode(false);
    view.createTransitions(transitions, null, [], false);
    expect(svg.select("path.transition_line").attr("display")).toBeNull();
    expect(svg.select("path.transition_line").attr("opacity")).toBeNull();
    expect(svg.select("path.transition_line").style("pointer-events")).not.toBe("none");
  });

  it("uses the same DrawNode-aware ports for connections as for trainrun sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const node = nodeService.getNodeFromId(2);
    const connection = node.getConnections()[0];
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: {x: 320, y: 32},
          targetPosition: {x: 736, y: 64},
          drawNodes: [{x: 740, y: 400}],
        },
      ],
    });
    editorView.corridorView.prepareRouting(trainrunSectionService.getTrainrunSections());
    const port1 = node.getPort(connection.getPortId1());
    const port2 = node.getPort(connection.getPortId2());
    const routingPort1 = editorView.corridorView.getRoutingPort(node, port1);
    const routingPort2 = editorView.corridorView.getRoutingPort(node, port2);
    expect(routingPort2).not.toBe(port2);
    expect(new ConnectionsViewObject(editorView, connection, node, true, true).path).toEqual(
      SimpleTrainrunSectionRouter.routeConnection(node, routingPort1, routingPort2),
    );
  });

  it("TransitionsView.isMuted - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const v1 = TransitionsView.isMuted(t, null, undefined);
    expect(v1).toBe(false);
  });

  it("TransitionsView.isMuted - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.isMuted(t, s, []);
    expect(v1).toBe(true);
  });

  it("TransitionsView.isMuted - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.isMuted(t, s, [1, 3]);
    expect(v1).toBe(true);
  });

  it("TransitionsView.isMuted - 004", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.isMuted(t, s, [1, 2, 3]);
    expect(v1).toBe(false);
  });

  it("TransitionsView.createTrainrunClassAttribute - 001", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const v1 = TransitionsView.createTrainrunClassAttribute(t, null, undefined);
    expect(v1).toBe("transition_line Freq_20 ColorRef_S LinePatternRef_7/24");
  });

  it("TransitionsView.createTrainrunClassAttribute - 002", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.createTrainrunClassAttribute(t, s, []);
    expect(v1).toBe("transition_line Freq_20 ColorRef_S LinePatternRef_7/24 muted");
  });

  it("TransitionsView.createTrainrunClassAttribute - 003", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.createTrainrunClassAttribute(t, s, [1, 3]);
    expect(v1).toBe("transition_line Freq_20 ColorRef_S LinePatternRef_7/24 muted");
  });

  it("TransitionsView.createTrainrunClassAttribute - 004", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const t = trainrunService.getTrainrunFromId(2);
    const s = trainrunService.getTrainrunFromId(1);
    const v1 = TransitionsView.createTrainrunClassAttribute(t, s, [1, 2, 3]);
    expect(v1).toBe("transition_line Freq_20 ColorRef_S LinePatternRef_7/24");
  });
});
