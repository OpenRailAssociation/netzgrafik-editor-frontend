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
import {LogNotificationToastComponent} from "../../../logger/log-notification-toast.component";
import {SbbNotificationToast} from "@sbb-esta/angular/notification-toast";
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
import {Trainrun} from "../../../models/trainrun.model";
import {Vec2D} from "../../../utils/vec2D";
import {LevelOfDetail, LevelOfDetailService} from "../../../services/ui/level.of.detail.service";
import {ViewportCullService} from "../../../services/ui/viewport.cull.service";
import {PositionTransformationService} from "../../../services/util/position.transformation.service";
import {AutoLayoutService} from "src/app/services/util/auto-layout.service";
import {SimpleTrainrunSectionRouter} from "../../../services/util/trainrunsection.routing";
import {CorridorRouter} from "../../../services/util/corridor.routing";
import {
  NODE_MIN_WIDTH,
  NODE_MIN_HEIGHT,
  NODE_PIN_SPAN,
  NODE_POSITION_BASIC_RASTER,
  NODE_ROUND_EDGE_SIZE,
} from "../../rastering/definitions";
import {
  createCorridorBundleFillPath,
  createCorridorBundlePath,
  distanceToSegment,
} from "./corridor.path";
import * as d3 from "d3";
import {ConfirmationDialogParameter} from "../../dialogs/confirmation-dialog/confirmation-dialog.component";
import {
  CorridorSegmentTopologyDto,
  LinePatternRefs,
} from "../../../data-structures/business.data.structures";
import {EditorMode} from "../../editor-menu/editor-mode";
import {D3Utils} from "./d3.utils";
import {TrainrunSectionTabComponent} from "../../dialogs/trainrun-and-section-dialog/trainrunsection-tab/trainrun-section-tab.component";
import {TrainrunSectionTimesService} from "../../../services/data/trainrun-section-times.service";
import {DragTransitionInfo, PreviewLineMode} from "./trainrunsection.previewline.view";
import {ThemeFach} from "../../themes/theme-fach";
import {ThemeFachDark} from "../../themes/theme-fach-dark";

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
  let viewportCullService: ViewportCullService;
  let i18nService: I18nService;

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

    viewportCullService = new ViewportCullService(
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

    i18nService = new I18nService();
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
      i18nService,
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
    uiInteractionService.setViewboxProperties(EditorView.svgName, {
      ...uiInteractionService.getDefaultViewProperties(),
      panZoomLeft: -10000,
      panZoomTop: -10000,
      panZoomWidth: 20000,
      panZoomHeight: 20000,
    });
  });

  it("places corridor bands behind train lines while keeping interaction controls above them", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);

    editorView.initView();

    const trainGroup = root.select<SVGGElement>("g.TrainrunSectionsView").node();
    const drawNodeGroup = root.select<SVGGElement>("g.corridor-editor-drawnodes").node();
    const pinGroup = root.select<SVGGElement>("g.corridor-editor-drawnode-pins").node();
    const bandGroup = root.select<SVGGElement>("g.corridor-editor-background").node();
    const interactionGroup = root.select<SVGGElement>("g.corridor-editor-interaction").node();
    const trackGroup = root.select<SVGGElement>("g.corridor-editor-track-controls").node();
    expect(
      drawNodeGroup.compareDocumentPosition(trainGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trainGroup.compareDocumentPosition(pinGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      bandGroup.compareDocumentPosition(drawNodeGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      bandGroup.compareDocumentPosition(trainGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(bandGroup.getAttribute("pointer-events")).toBe("none");
    expect(
      bandGroup.compareDocumentPosition(interactionGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trainGroup.compareDocumentPosition(trackGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows a viewport-sized grid behind the editor only while dragging", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    editorView.initView();
    const grid = root.select<SVGRectElement>(".editor-drag-grid");
    expect(grid.attr("display")).toBe("none");
    editorView.setDragGridVisible(true);
    expect(grid.attr("display")).toBeNull();
    editorView.showDragSnapOutline(32, 64, 96, 64);
    const outline = root.select<SVGRectElement>(".editor-drag-snap-outline");
    expect(outline.attr("x")).toBe("32");
    expect(outline.attr("display")).toBeNull();
    expect(grid.attr("x")).toBe("-10000");
    expect(grid.attr("width")).toBe("20000");
    editorView.setDragGridVisible(false);
    expect(grid.attr("display")).toBe("none");
    expect(outline.attr("display")).toBe("none");
  });

  it("shows corridor-colored bands without train or annotation layers in both editor modes", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = structuredClone(dataService.getTopologyData());
    const segment = topology.corridorSegments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === 1,
    );
    segment.drawNodes = [{id: "p", x: 210, y: 180}];
    segment.visualPath = null;
    segment.visualTrainrunSectionPaths = [{trainrunSectionId: 0, drawNodeIds: ["p"]}];
    dataService.setTopologyData(topology);
    const sections = trainrunSectionService.getTrainrunSections();
    const view = editorView.corridorView;
    view.prepareRouting(sections);
    const dataBefore = structuredClone(dataService.getNetzgrafikDto().trainrunSections);
    filterService.setCorridorOnly(true);

    [EditorMode.NetzgrafikEditing, EditorMode.CorridorEditing].forEach((mode) => {
      editorView.editorMode = mode;
      view.setActive(mode === EditorMode.CorridorEditing);
      editorView.trainrunSectionsView.displayTrainrunSection(sections);
      view.display(sections, true);
      expect(root.select("g.corridor-editor-background").attr("display")).not.toBe("none");
      expect(root.selectAll("path.corridor-band").size()).toBeGreaterThan(0);
      expect(root.select("path.corridor-band").attr("fill")).toBeTruthy();
      expect(root.select("g.TrainrunSectionsView").attr("display")).toBe("none");
      expect(root.select("g.TransitionsView").attr("display")).toBe("none");
      expect(root.select("g.ConnectionsView").attr("display")).toBe("none");
      expect(root.select("g.NotesView").attr("display")).toBe("none");
      expect(root.select("g.NodesView").attr("display")).not.toBe("none");
      expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
      filterService.setFilterDrawNodes(true);
      view.display(sections, true);
      expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
      expect(root.selectAll("path.corridor-band").size()).toBeGreaterThan(0);
      filterService.setFilterDrawNodes(false);
    });

    filterService.setCorridorOnly(false);
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    view.setActive(false);
    view.display(sections, true);
    expect(root.select("g.corridor-editor-background").attr("display")).toBe("none");
    expect(root.select("g.TrainrunSectionsView").attr("display")).not.toBe("none");
    expect(dataService.getNetzgrafikDto().trainrunSections).toEqual(dataBefore);
  });

  it("hides DrawNodes in corridor-only mode without losing their geometry or selection rules", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const point = {x: 400, y: 200, shared: true, retainWhenEmpty: true};
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: view["nodeCenter"](source).toPointDto(),
          targetPosition: view["nodeCenter"](target).toPointDto(),
          drawNodes: [point],
          manual: true,
        },
      ],
    });
    const sections = trainrunSectionService.getTrainrunSections();
    editorView.editorMode = EditorMode.MultiNodeMoving;
    view.display(sections);
    expect(view.selectDrawNodesInBox(new Vec2D(350, 150), new Vec2D(450, 250))).toBeTrue();

    filterService.setCorridorOnly(true);
    view.display(sections);
    expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
    expect(root.selectAll("g.corridor-drawnode-pins").size()).toBe(0);
    expect(view.hasSelectedDrawNodes()).toBeFalse();
    expect(view.selectDrawNodesInBox(new Vec2D(350, 150), new Vec2D(450, 250))).toBeFalse();

    view.startNodeDrag();
    nodeService.changeNodePosition(
      source.getId(),
      source.getPositionX() + 40,
      source.getPositionY() + 32,
      false,
      false,
    );
    nodeService.changeNodePosition(
      target.getId(),
      target.getPositionX() + 40,
      target.getPositionY() + 32,
      false,
      false,
    );
    view.updateMovedNodes();
    view.endNodeDrag();
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0]).toEqual(
      jasmine.objectContaining({...point, x: point.x + 40, y: point.y + 32}),
    );

    editorView.editorMode = EditorMode.CorridorEditing;
    view.setActive(true);
    view.display(sections);
    expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
    filterService.setFilterDrawNodes(true);
    filterService.setCorridorOnly(false);
    view.display(sections);
    expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
    filterService.setFilterDrawNodes(false);
    view.display(sections);
    expect(root.selectAll("g.corridor-drawnode").size()).toBeGreaterThan(0);
    view.setActive(false);
  });

  it("fills DrawNode areas in corridor color with and without filters or trains", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    const cull = spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView, "filterTrainrunsection").and.returnValue(false);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const sections = trainrunSectionService
      .getTrainrunSections()
      .filter(
        (section) =>
          [section.getSourceNodeId(), section.getTargetNodeId()].sort().join(":") === "0:1",
      );
    expect(sections.length).toBeGreaterThan(0);
    [sections, []].forEach((currentSections) => {
      editorView.editorMode = EditorMode.CorridorEditing;
      view.setActive(true);
      filterService.setFilterDrawNodes(true);
      filterService.setCorridorOnly(false);
      dataService.setTopologyData({
        corridorSegments: [
          {
            sourceNodeId: source.getId(),
            targetNodeId: target.getId(),
            sourcePosition: view["nodeCenter"](source).toPointDto(),
            targetPosition: view["nodeCenter"](target).toPointDto(),
            drawNodes: [{x: 400, y: 200, shared: true, retainWhenEmpty: true}],
            manual: true,
          },
        ],
      });
      view.prepareRouting(currentSections);
      view.display(currentSections, true);
      const corridor = [...view["corridors"].values()].find((item) => item.key === "0:1");
      const links = view["getCorridorBandSegments"](corridor);
      expect(links.length).toBe(2);
      const endOfFirstLink = links[0].routes[0].at(-1);
      const startOfSecondLink = links[1].routes[0][0];
      expect(Vec2D.equal(endOfFirstLink, startOfSecondLink)).toBeFalse();
      const continuous = view["getCorridorBandSegments"](corridor, true);
      expect(continuous.length).toBe(1);
      const route = continuous[0].routes[0];
      const firstIndex = route.findIndex((point) => Vec2D.equal(point, endOfFirstLink));
      const secondIndex = route.findIndex((point) => Vec2D.equal(point, startOfSecondLink));
      expect(firstIndex).toBeGreaterThanOrEqual(0);
      expect(secondIndex).toBeGreaterThan(firstIndex);
      const path = root.select<SVGPathElement>("path.corridor-band").node();
      expect(path.getAttribute("d")).toContain(
        createCorridorBundlePath(continuous[0].routes, NODE_PIN_SPAN) +
          (continuous[0].sharedRoutes ?? []).map(createCorridorBundleFillPath).join(""),
      );
      const midpoint = Vec2D.scale(Vec2D.add(route[firstIndex], route[firstIndex + 1]), 0.5);
      expect(path.isPointInFill(new DOMPoint(midpoint.getX(), midpoint.getY()))).toBeTrue();
      const layout = view["drawNodeLayouts"].get(`${corridor.key}:1`);
      const center = corridor.points[1];
      const width = layout?.width ?? 32;
      const height = layout?.height ?? 32;
      const fill = path.getAttribute("fill");
      const expectAreaFilled = () => {
        const band = root.select<SVGPathElement>("path.corridor-band").node();
        const gaps: string[] = [];
        for (let x = center.getX() - width / 2 + 2; x < center.getX() + width / 2; x += 4) {
          for (let y = center.getY() - height / 2 + 2; y < center.getY() + height / 2; y += 4) {
            if (!band.isPointInFill(new DOMPoint(x, y))) gaps.push(`${x},${y}`);
          }
        }
        expect(gaps.length)
          .withContext(`DrawNode gaps: ${gaps.slice(0, 5)}`)
          .toBe(0);
        expect(band.getAttribute("fill")).toBe(fill);
      };
      expectAreaFilled();

      filterService.setFilterDrawNodes(false);
      view.display(currentSections, true);
      expect(root.selectAll("g.corridor-drawnode").size()).toBeGreaterThan(0);
      expectAreaFilled();

      filterService.setCorridorOnly(true);
      editorView.editorMode = EditorMode.NetzgrafikEditing;
      view.setActive(false);
      view.display(currentSections, true);
      expect(root.selectAll("g.corridor-drawnode").size()).toBe(0);
      expectAreaFilled();

      cull.and.callFake(
        (positions) =>
          positions.length === 2 &&
          positions[0].getX() === center.getX() - width / 2 &&
          positions[0].getY() === center.getY() - height / 2 &&
          positions[1].getX() === center.getX() + width / 2 &&
          positions[1].getY() === center.getY() + height / 2,
      );
      view.display(currentSections, true);
      expectAreaFilled();
      cull.and.returnValue(true);
    });
    view.setActive(false);
    svg.remove();
  });

  it("only fills between trains sharing the same hidden DrawNode route", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const sections = [0, 3].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const setRoute = (trainrunSectionIds: number[]) =>
      dataService.setTopologyData({
        corridorSegments: [
          {
            sourceNodeId: source.getId(),
            targetNodeId: target.getId(),
            sourcePosition: view["nodeCenter"](source).toPointDto(),
            targetPosition: view["nodeCenter"](target).toPointDto(),
            drawNodes: [{x: 400, y: 200, shared: false, trainrunSectionIds}],
            manual: true,
          },
        ],
      });

    setRoute([0, 3]);
    view.prepareRouting(sections);
    let corridor = view["findCorridorForEdge"](0, 1);
    let band = view["getCorridorBandSegments"](corridor, true)[0];
    expect(band.sharedRoutes.map((routes) => routes.length)).toEqual([2]);
    expect(createCorridorBundleFillPath(band.sharedRoutes[0])).not.toBe("");

    setRoute([0]);
    view.prepareRouting(sections);
    corridor = view["findCorridorForEdge"](0, 1);
    band = view["getCorridorBandSegments"](corridor, true)[0];
    expect(band.sharedRoutes.map((routes) => routes.length)).toEqual([1, 1]);
    expect(band.sharedRoutes.map(createCorridorBundleFillPath)).toEqual(["", ""]);
  });

  it("prepares routes once per section update and reuses band geometry during rendering", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = structuredClone(dataService.getTopologyData());
    const segment = topology.corridorSegments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === 1,
    );
    segment.drawNodes = [{id: "p", x: 210, y: 180}];
    segment.visualPath = null;
    segment.visualTrainrunSectionPaths = [{trainrunSectionId: 0, drawNodeIds: ["p"]}];
    dataService.setTopologyData(topology);
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    editorView.editorMode = EditorMode.CorridorEditing;
    view.setActive(true);

    const updateCorridors = jasmine
      .createSpy("updateCorridors")
      .and.callFake(view["updateCorridors"].bind(view));
    const applyRoutes = jasmine
      .createSpy("applyCorridorRoutes")
      .and.callFake(view["applyCorridorRoutes"].bind(view));
    const calculateBands = jasmine
      .createSpy("getCorridorBandSegments")
      .and.callFake(view["getCorridorBandSegments"].bind(view));
    view["updateCorridors"] = updateCorridors;
    view["applyCorridorRoutes"] = applyRoutes;
    view["getCorridorBandSegments"] = calculateBands;
    const refreshTransitions = spyOn(editorView.transitionsView, "refreshRoutes").and.callThrough();
    const refreshConnections = spyOn(editorView.connectionsView, "refreshRoutes").and.callThrough();

    try {
      editorView.trainrunSectionsView.displayTrainrunSection(sections);
      view.display(sections, true);
      expect(updateCorridors).toHaveBeenCalledTimes(1);
      expect(applyRoutes).toHaveBeenCalledTimes(1);
      expect(refreshTransitions).toHaveBeenCalledTimes(1);
      expect(refreshConnections).toHaveBeenCalledTimes(1);
      const bandCalculations =
        view["corridors"].size +
        [...view["corridors"].values()].filter((corridor) => corridor.pathNodeIds.includes(null))
          .length;
      expect(calculateBands).toHaveBeenCalledTimes(bandCalculations);
      const routes = sections.map((section) =>
        D3Utils.getPathAsSVGString(section.getRoutedPath() ?? section.getPath()),
      );
      const bands = Array.from(svg.querySelectorAll<SVGPathElement>("path.corridor-band")).map(
        (band) => band.getAttribute("d"),
      );

      view.display(sections);
      expect(updateCorridors).toHaveBeenCalledTimes(2);
      expect(applyRoutes).toHaveBeenCalledTimes(2);
      expect(calculateBands).toHaveBeenCalledTimes(bandCalculations * 2);
      expect(
        sections.map((section) =>
          D3Utils.getPathAsSVGString(section.getRoutedPath() ?? section.getPath()),
        ),
      ).toEqual(routes);
      expect(
        Array.from(svg.querySelectorAll<SVGPathElement>("path.corridor-band")).map((band) =>
          band.getAttribute("d"),
        ),
      ).toEqual(bands);
    } finally {
      view.setActive(false);
    }
  });

  it("renders the reconnected section immediately after undocking a transition", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const node = nodeService.getNodeFromId(1);
    const transition = node.getTransitions()[0];
    const first = node.getPort(transition.getPortId1()).getTrainrunSection();
    const second = node.getPort(transition.getPortId2()).getTrainrunSection();
    const sectionsSubscription = trainrunSectionService.trainrunSections.subscribe((sections) => {
      editorView.trainrunSectionsView.displayTrainrunSection(sections);
      editorView.corridorView.display(sections);
    });
    const transitionSubscription = nodeService.transitions.subscribe((transitions) =>
      editorView.transitionsView.displayTransitions(transitions),
    );
    const preview = editorView.trainrunSectionPreviewLineView;
    preview["mode"] = PreviewLineMode.DragTransition;
    preview["dragTransitionInfo"] = new DragTransitionInfo(
      node,
      first,
      second,
      transition,
      false,
      svg,
    );
    editorView.onGraphContainerMouseup(new MouseEvent("mouseup"), new Vec2D(0, 0), false);

    const renderedPaths = () =>
      Array.from(svg.querySelectorAll<SVGPathElement>("g.root_container_edges path.edge_line"))
        .map((path) => path.getAttribute("d"))
        .sort();
    expect(trainrunSectionService.getTrainrunSectionFromId(second.getId())).toBeUndefined();
    expect(svg.querySelector(`g.root_container_edges[id="${second.getId()}"]`)).toBeNull();
    expect(
      svg
        .querySelector(`g.root_container_edges[id="${first.getId()}"] path.edge_line`)
        .getAttribute("d"),
    ).toBe(D3Utils.getPathAsSVGString(editorView.trainrunSectionsView["transformPath"](first)));
    const afterDrop = renderedPaths();
    expect(afterDrop.length).toBeGreaterThan(0);
    trainrunSectionService.trainrunSectionsUpdated();
    expect(renderedPaths()).toEqual(afterDrop);
    transitionSubscription.unsubscribe();
    sectionsSubscription.unsubscribe();
    svg.remove();
  });

  it("does not reroute a connection removed before the connection update is emitted", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const node = nodeService.getNodeFromId(2);
    const connections = node.getConnections();
    editorView.connectionsView.displayConnections(connections);
    node.removeConnection(connections[0].getId());

    expect(() => editorView.connectionsView.refreshRoutes()).not.toThrow();
    expect(editorView.connectionsView["lastConnections"]).toEqual(node.getConnections());
  });

  it("keeps corridor bands and controls usable in special editing without enabling train interaction", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "graphContainer";
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    const background = root.append("g");
    editorView.corridorView.setBackgroundGroup(background);
    const band = background.append("path").attr("class", "corridor-band corridor-drawnode-dimmed");
    const train = background.append("path").attr("class", "edge_line");
    editorView.transitionsView.setGroup(root.append("g"));
    const nodeBand = editorView.transitionsView.transitionsGroup
      .append("path")
      .attr("class", "corridor-node-band")
      .attr("pointer-events", "none");
    const other = root.append("path").attr("class", "other");
    const trackControls = root.append("g");
    editorView.corridorView.setTrackControlGroup(trackControls);
    const trackButton = trackControls.append("text").attr("class", "corridor-track-button");

    try {
      D3Utils.enableSpecialEditing(false);
      expect(band.classed("enforce_disable_all_pointer_events")).toBeTrue();
      expect(nodeBand.classed("enforce_disable_all_pointer_events")).toBeTrue();
      expect(trackButton.classed("enforce_disable_all_pointer_events")).toBeTrue();
      editorView.corridorView.enablePointerEvents();
      expect(band.classed("enforce_disable_all_pointer_events")).toBeFalse();
      expect(nodeBand.classed("enforce_disable_all_pointer_events")).toBeFalse();
      expect(trackButton.classed("enforce_disable_all_pointer_events")).toBeFalse();
      expect(band.classed("corridor-drawnode-dimmed")).toBeTrue();
      expect(other.classed("enforce_disable_all_pointer_events")).toBeTrue();
      expect(getComputedStyle(train.node()).pointerEvents).toBe("none");
      expect(nodeBand.attr("pointer-events")).toBe("none");
    } finally {
      D3Utils.disableSpecialEditing();
      svg.remove();
    }
  });

  it("uses the actual editor section view for routed corridors and updates it while dragging", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [0, 4].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const section = sections[0];
    spyOn(section, "getFrequencyLinePatternRef").and.returnValue(LinePatternRefs.Freq15);
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView, "isFilterArrivalDepartureTimeEnabled").and.returnValue(true);
    spyOn(editorView.trainrunSectionsView, "filterTrainrunSectionToDisplay").and.returnValue(true);
    const cull = spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    const corridorView = editorView.corridorView;
    corridorView.setBackgroundGroup(root.append("g"));
    corridorView.setInteractionGroup(root.append("g"));
    corridorView.setHandleGroup(root.append("g"));
    corridorView.setTrackControlGroup(root.append("g"));
    editorView.transitionsView.setGroup(root.append("g"));
    editorView.trainrunSectionsView.setGroup(root.append("g"));
    corridorView["currentTrainrunSections"] = sections;
    corridorView["updateCorridors"](sections);
    const corridor = corridorView["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    corridor.points.splice(1, 0, new Vec2D(200, 200));
    corridor.pathNodeIds.splice(0, 0, null);
    corridorView["selectedCorridorKey"] = corridor.key;
    editorView.editorMode = EditorMode.CorridorEditing;
    editorView.trainrunSectionsView.setCorridorMode(true);
    const renderSections = spyOn(
      editorView.trainrunSectionsView,
      "renderRoutedTrainrunSections",
    ).and.callThrough();

    corridorView["renderCorridors"]();
    expect(svg.querySelector(".corridor-endpoint-hit-area")).toBeNull();
    expect(svg.querySelector(".corridor-transition-pin-hit-area")).toBeNull();
    const band = svg.querySelector<SVGPathElement>("path.corridor-band");
    const segment = corridorView["getCorridorBandSegments"](corridor, true)[0];
    expect(band.getAttribute("fill-opacity")).toBe("0.58");
    expect(band.getAttribute("d")).toContain(
      createCorridorBundlePath(segment.routes, NODE_PIN_SPAN),
    );
    const originalStyles = document.documentElement.style.cssText;
    try {
      new ThemeFach();
      expect(band.classList.contains("selected")).toBeTrue();
      expect(band.getAttribute("fill")).toContain("COLOR_CORRIDOR_");
      expect(band.getAttribute("stroke")).toBe("none");
      band.classList.remove("selected");
      const lightFill = d3.color(getComputedStyle(band).fill).rgb();
      const lightColors = [1, 2, 4].map((count) =>
        d3
          .color(document.documentElement.style.getPropertyValue(`--COLOR_CORRIDOR_${count}`))
          .rgb(),
      );
      new ThemeFachDark();
      const darkFill = d3.color(getComputedStyle(band).fill).rgb();
      const darkColors = [1, 2, 4].map((count) =>
        d3
          .color(document.documentElement.style.getPropertyValue(`--COLOR_CORRIDOR_${count}`))
          .rgb(),
      );
      expect(darkFill.r + darkFill.g + darkFill.b).toBeLessThan(
        (lightFill.r + lightFill.g + lightFill.b) * 0.6,
      );
      expect(new Set(darkColors.map((color) => color.toString())).size).toBe(3);
      darkColors.forEach((color, index) => {
        expect(color.r + color.g + color.b).toBeLessThan(
          (lightColors[index].r + lightColors[index].g + lightColors[index].b) * 0.6,
        );
      });
      new ThemeFach();
      expect(getComputedStyle(band).fill).toBe(lightFill.toString());
    } finally {
      document.documentElement.style.cssText = originalStyles;
      band.classList.add("selected");
    }
    const sectionElement = svg.querySelector<SVGGElement>(
      `g.root_container_edges[id="${section.getId()}"]`,
    );
    const paths = sectionElement.querySelectorAll<SVGPathElement>("g.Lines > path.edge_line");
    expect(svg.querySelector(".corridor-trainrun")).toBeNull();
    const drawNodeArea = svg.querySelector<SVGRectElement>("g.corridor-drawnode rect");
    const layout = corridorView["drawNodeLayouts"].get(`${corridor.key}:1`);
    expect(+drawNodeArea.getAttribute("width")).toBe(layout.width);
    expect(+drawNodeArea.getAttribute("height")).toBe(layout.height);
    expect(paths.length).toBe(4);
    expect(paths[0].getAttribute("d")).toBe(
      D3Utils.getPathAsSVGString(editorView.trainrunSectionsView["transformPath"](section)),
    );
    expect(cull).toHaveBeenCalledWith(section.getRoutedPath());
    expect(getComputedStyle(paths[0]).pointerEvents).toBe("none");
    expect(sectionElement.querySelector("text.TrainrunSectionName")).not.toBeNull();
    expect(
      sectionElement.querySelectorAll("path.edge_line_stop_arcs:not(.hidden)").length,
    ).toBeGreaterThan(0);
    const beforeDrag = paths[0].getAttribute("d");
    corridorView["renderCorridors"]();
    expect(renderSections).toHaveBeenCalledTimes(1);

    corridorView["draggedDrawNodeSegment"] = {
      corridorKey: corridor.key,
      key: corridorView["corridorKey"](section.getSourceNodeId(), section.getTargetNodeId()),
      nodeIds: [section.getSourceNodeId(), section.getTargetNodeId()],
    };
    corridor.points[1].setData(300, 240);
    corridorView["renderCorridors"]();
    expect(renderSections).toHaveBeenCalledTimes(2);
    const movedSection = svg.querySelector<SVGGElement>(
      `g.root_container_edges[id="${section.getId()}"]`,
    );
    expect(movedSection.querySelector("path.edge_line").getAttribute("d")).not.toBe(beforeDrag);
    expect(movedSection.classList.contains("corridor-drawnode-dimmed")).toBeFalse();
    expect(
      svg
        .querySelector(`g.root_container_edges[id="${sections[1].getId()}"]`)
        .classList.contains("corridor-drawnode-dimmed"),
    ).toBeTrue();

    const normalMarkup = movedSection.innerHTML;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    editorView.trainrunSectionsView.setCorridorMode(false);
    expect(movedSection.classList.contains("corridor-drawnode-dimmed")).toBeFalse();
    expect(editorView.trainrunSectionsView.trainrunSectionGroup.attr("pointer-events")).toBeNull();
    expect(movedSection.innerHTML).toBe(normalMarkup);
    editorView.trainrunSectionsView.renderRoutedTrainrunSections(sections);
    expect(svg.querySelector("path.edge_line_stop_arcs")).toBeNull();
    cull.and.returnValue(false);
    editorView.trainrunSectionsView.renderRoutedTrainrunSections(sections);
    expect(svg.querySelector("g.root_container_edges")).toBeNull();
    svg.remove();
  });

  it("updates the train name when only the routed main segment changes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(4);
    const route = [new Vec2D(0, 0), new Vec2D(50, 0), new Vec2D(150, 0), new Vec2D(200, 0)];
    const endpoints: [Vec2D, Vec2D, Vec2D, Vec2D] = [route[0], route[1], route[2], route[3]];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    editorView.trainrunSectionsView.setGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionsView, "filterTrainrunSectionToDisplay").and.returnValue(true);
    section.setRoutedPath(route, endpoints, [route[1], route[2]]);
    editorView.trainrunSectionsView.renderRoutedTrainrunSections([section]);
    const transform = svg.querySelector("text.TrainrunSectionName").getAttribute("transform");

    section.setRoutedPath(route, endpoints, [new Vec2D(25, 0), new Vec2D(125, 0)]);
    editorView.trainrunSectionsView.renderRoutedTrainrunSections([section]);
    expect(svg.querySelector("text.TrainrunSectionName").getAttribute("transform")).not.toBe(
      transform,
    );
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

  it("orients one-way arrows along each routed endpoint leg in the direction of travel", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(4);
    const view = editorView.trainrunSectionsView;
    const path = spyOn(section, "getPath");
    spyOn(section, "getRoutedPath").and.returnValue(null);

    path.and.returnValue([
      new Vec2D(0, 0),
      new Vec2D(0, 64),
      new Vec2D(236, 200),
      new Vec2D(300, 200),
    ]);
    expect(view.translateAndRotateArrow(section, "BEGINNING", "DIRECTION")).toBe(
      "translate(0,20) rotate(90)",
    );
    expect(view.translateAndRotateArrow(section, "ENDING", "DIRECTION")).toBe(
      "translate(256,200) rotate(0)",
    );

    path.and.returnValue([
      new Vec2D(300, 200),
      new Vec2D(236, 200),
      new Vec2D(0, 64),
      new Vec2D(0, 0),
    ]);
    expect(view.translateAndRotateArrow(section, "BEGINNING", "DIRECTION")).toBe(
      "translate(280,200) rotate(180)",
    );
    expect(view.translateAndRotateArrow(section, "ENDING", "DIRECTION")).toBe(
      "translate(0,44) rotate(-90)",
    );
  });

  it("uses the routed path when an endpoint leg has zero length", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(4);
    const start = new Vec2D(0, 0);
    const target = new Vec2D(100, 200);
    spyOn(section, "getPath").and.returnValue([start, start, target, target]);
    spyOn(section, "getRoutedPath").and.returnValue([
      start,
      new Vec2D(0, 100),
      new Vec2D(100, 100),
      target,
    ]);

    expect(
      editorView.trainrunSectionsView.translateAndRotateArrow(section, "BEGINNING", "DIRECTION"),
    ).toBe("translate(0,20) rotate(90)");
    expect(
      editorView.trainrunSectionsView.translateAndRotateArrow(section, "ENDING", "DIRECTION"),
    ).toBe("translate(100,156) rotate(90)");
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

  it("uses individual DrawNode positions to order visual ports without changing saved ports", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    const node = sections[0].getSourceNode();
    const before = structuredClone(node.getDto());
    const center = view["nodeCenter"](node);
    const routes = sections.map((section, index) => ({
      section,
      waypoints: [
        {
          pointIndex: index + 1,
          waypoint: {
            position: new Vec2D(center.getX() + 300, center.getY() + index * 64),
            width: 32,
            height: 32,
            incomingAlignment: PortAlignment.Left,
            outgoingAlignment: PortAlignment.Right,
            incomingPortIndex: 0,
            outgoingPortIndex: 0,
          },
        },
      ],
      useOrthogonal: false,
    }));
    const first = view["createEndpointPortAssignments"](routes);
    expect(first.get(routes[0]).source.positionIndex).toBeLessThan(
      first.get(routes[1]).source.positionIndex,
    );
    routes[0].waypoints[0].waypoint.position.setData(center.getX() + 300, center.getY() + 128);
    const reordered = view["createEndpointPortAssignments"](routes);
    expect(reordered.get(routes[0]).source.positionIndex).toBeGreaterThan(
      reordered.get(routes[1]).source.positionIndex,
    );
    expect(node.getDto()).toEqual(before);
  });

  it("renders and roundtrips independently ordered and empty visual paths", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = dataService.getTopologyData();
    const segment = topology.corridorSegments.find((item) => item.trainrunSectionIds.length >= 3);
    expect(segment).toBeDefined();
    const [firstId, secondId, emptyId] = segment.trainrunSectionIds;
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const saved = dto.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    saved.visualElements.drawNodes = [
      {id: "p1", x: 100, y: 80},
      {id: "p2", x: 200, y: 80},
    ];
    saved.visualElements.visualPath = {drawNodeIds: ["p1", "p2"]};
    saved.visualElements.visualTrainrunSectionPaths = [
      {trainrunSectionId: secondId, drawNodeIds: ["p2", "p1"]},
      {trainrunSectionId: emptyId, drawNodeIds: []},
    ];
    const view = editorView.corridorView;
    const verify = () => {
      view.prepareRouting(trainrunSectionService.getTrainrunSections());
      const corridor = view["findCorridorForEdge"](segment.sourceNodeId, segment.targetNodeId);
      const idsFor = (id: number) => {
        const section = trainrunSectionService.getTrainrunSectionFromId(id);
        const ids = view["sectionPointIndices"](corridor, section)
          .slice(1, -1)
          .map((index) => view["drawNodeMembership"].get(corridor.points[index]).id);
        return section.getSourceNodeId() === segment.sourceNodeId ? ids : ids.reverse();
      };
      expect(idsFor(firstId)).toEqual(["p1", "p2"]);
      expect(idsFor(secondId)).toEqual(["p2", "p1"]);
      expect(idsFor(emptyId)).toEqual([]);
      expect(
        view["trainrunDisplayPaths"].get(firstId).filter((part) => part.kind === "transition"),
      ).toHaveSize(2);
      expect(
        view["trainrunDisplayPaths"].get(secondId).filter((part) => part.kind === "transition"),
      ).toHaveSize(2);
      expect(
        (view["trainrunDisplayPaths"].get(emptyId) ?? []).filter(
          (part) => part.kind === "transition",
        ),
      ).toHaveSize(0);
    };

    dataService.loadNetzgrafikDto(dto);
    verify();
    const exported = structuredClone(dataService.getNetzgrafikDto());
    const exportedSegment = exported.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    expect(exportedSegment.visualElements.visualPath).toEqual({drawNodeIds: ["p1", "p2"]});
    expect(exportedSegment.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: secondId, drawNodeIds: ["p2", "p1"]},
      {trainrunSectionId: emptyId, drawNodeIds: []},
    ]);
    expect("manual" in exportedSegment).toBeFalse();
    expect("trainrunSectionIds" in exportedSegment).toBeFalse();
    exportedSegment.visualElements.drawNodes.forEach((point) => {
      expect("shared" in point).toBeFalse();
      expect("trainrunSectionIds" in point).toBeFalse();
      expect("retainWhenEmpty" in point).toBeFalse();
    });
    dataService.loadNetzgrafikDto(exported);
    verify();
  });

  it("reverses each explicit path when normalizing reversed segment endpoints", () => {
    const normalized = editorView.corridorView["normalizeCorridor"]({
      sourceNodeId: 20,
      targetNodeId: 10,
      sourcePosition: {x: 20, y: 0},
      targetPosition: {x: 10, y: 0},
      drawNodes: [
        {id: "a", x: 18, y: 0},
        {id: "b", x: 12, y: 0},
      ],
      visualPath: {drawNodeIds: ["a", "b"]},
      visualTrainrunSectionPaths: [{trainrunSectionId: 1, drawNodeIds: ["b", "a"]}],
    });
    expect(normalized.visualPath).toEqual({drawNodeIds: ["b", "a"]});
    expect(normalized.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 1, drawNodeIds: ["a", "b"]},
    ]);
  });

  it("inserts a section point in its own path order and restores it on undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = dataService.getTopologyData();
    const segment = topology.corridorSegments.find((item) => item.trainrunSectionIds.length >= 2);
    const [firstId, secondId] = segment.trainrunSectionIds;
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const saved = dto.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    saved.visualElements.drawNodes = [
      {id: "p1", x: 450, y: 200},
      {id: "p2", x: 650, y: 200},
    ];
    saved.visualElements.visualPath = {drawNodeIds: ["p1", "p2"]};
    saved.visualElements.visualTrainrunSectionPaths = [
      {trainrunSectionId: secondId, drawNodeIds: ["p2", "p1"]},
    ];
    dataService.loadNetzgrafikDto(dto);
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    view["findNodeContainingPosition"] = () => null;
    view["snapDrawNodeToRaster"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() =>
      undoService.recordCurrentVersion(),
    );
    undoService.recordCurrentVersion();

    const section = trainrunSectionService.getTrainrunSectionFromId(secondId);
    view.beginSectionDrawNodeDrag(section, new Vec2D(550, 200));
    view.endSectionDrawNodeDrag(new Vec2D(550, 400));
    const edited = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    const point = edited.visualElements.drawNodes.find((item) => item.x === 550 && item.y === 400);
    expect(point).toBeDefined();
    expect(edited.visualElements.visualPath.drawNodeIds).toEqual(["p1", "p2"]);
    expect(
      edited.visualElements.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === secondId,
      ).drawNodeIds,
    ).toEqual(["p2", point.id, "p1"]);
    expect(
      edited.visualElements.visualTrainrunSectionPaths.find(
        (path) => path.trainrunSectionId === firstId,
      ),
    ).toBeUndefined();

    undoService.undo();
    const restored = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    expect(restored.visualElements.visualPath.drawNodeIds).toEqual(["p1", "p2"]);
    expect(restored.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: secondId, drawNodeIds: ["p2", "p1"]},
    ]);
    expect(restored.visualElements.drawNodes.some((item) => item.id === point.id)).toBeFalse();
  });

  it("adds a common point without changing explicit individual paths", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.trainrunSectionIds.length >= 3);
    const [, individualId, emptyId] = segment.trainrunSectionIds;
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const saved = dto.topology.corridorSegments.find(
      (item) =>
        item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
    );
    saved.visualElements.drawNodes = [
      {id: "p1", x: 450, y: 200},
      {id: "p2", x: 650, y: 200},
    ];
    saved.visualElements.visualPath = {drawNodeIds: ["p1", "p2"]};
    saved.visualElements.visualTrainrunSectionPaths = [
      {trainrunSectionId: individualId, drawNodeIds: ["p2", "p1"]},
      {trainrunSectionId: emptyId, drawNodeIds: []},
    ];
    dataService.loadNetzgrafikDto(dto);
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    view["snapDrawNodeToRaster"] = () => {};
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");

    const corridor = view["findCorridorForEdge"](segment.sourceNodeId, segment.targetNodeId);
    view["insertDrawNode"](corridor, new Vec2D(550, 200));
    const result = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) =>
          item.sourceNodeId === segment.sourceNodeId && item.targetNodeId === segment.targetNodeId,
      );
    const point = result.visualElements.drawNodes.find((item) => item.x === 550 && item.y === 200);
    expect(result.visualElements.visualPath.drawNodeIds).toEqual(["p1", point.id, "p2"]);
    expect(result.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: individualId, drawNodeIds: ["p2", "p1"]},
      {trainrunSectionId: emptyId, drawNodeIds: []},
    ]);
  });

  it("merges point identities without collapsing two visits in one visual path", () => {
    const view = editorView.corridorView;
    const first = new Vec2D(40, 20);
    const second = new Vec2D(80, 20);
    const paths: {
      visualPath: {drawNodeIds: string[]} | null;
      visualTrainrunSectionPaths: {trainrunSectionId: number; drawNodeIds: string[]}[];
    } = {
      visualPath: {drawNodeIds: ["a", "b"]},
      visualTrainrunSectionPaths: [],
    };
    const corridor: Parameters<(typeof view)["mergeDrawNodes"]>[0]["corridor"] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 0},
      drawNodes: [],
      points: [new Vec2D(0, 0), first, second, new Vec2D(100, 0)],
      pathNodeIds: [null, null],
      sections: [],
      visualPaths: new Map([["0:1", paths]]),
    };
    view["drawNodeMembership"].set(first, {id: "a", shared: false, trainrunSectionIds: [1]});
    view["drawNodeMembership"].set(second, {id: "b", shared: false, trainrunSectionIds: [2]});
    expect(view["canMergeDrawNodes"](corridor, first, second)).toBeFalse();
    paths.visualPath = null;
    paths.visualTrainrunSectionPaths = [
      {trainrunSectionId: 1, drawNodeIds: ["a"]},
      {trainrunSectionId: 2, drawNodeIds: ["b"]},
    ];
    expect(view["canMergeDrawNodes"](corridor, first, second)).toBeTrue();
    view["mergeDrawNodes"]({corridor, source: first, target: second});
    expect(paths.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 1, drawNodeIds: ["b"]},
      {trainrunSectionId: 2, drawNodeIds: ["b"]},
    ]);
    expect(corridor.points).not.toContain(first);
    expect(view["getDrawNodeMembership"](second).trainrunSectionIds).toEqual([2, 1]);
  });

  it("preserves and reorients a planned visual path when its endpoint is reattached", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const newNode = editorView.addNode(1400, 400);
    const topology = dataService.getTopologyData();
    topology.corridorSegments.push({
      sourceNodeId: 0,
      targetNodeId: 2,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 0},
      drawNodes: [
        {id: "a", x: 200, y: 200, keepWhenUnused: true},
        {id: "b", x: 400, y: 200, keepWhenUnused: true},
      ],
      keepWhenUnused: true,
      manual: true,
      visualPath: {drawNodeIds: ["b", "a"]},
      visualTrainrunSectionPaths: [],
    });
    dataService.setTopologyData(topology);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    const corridor = view["findCorridorForEdge"](0, 2);
    const index = corridor.sourceNodeId === 0 ? 0 : corridor.points.length - 1;
    expect(view["reattachPathNode"](corridor, index, newNode)).toBeTrue();
    const moved = dataService
      .getNetzgrafikDto()
      .topology.corridorSegments.find(
        (item) => item.sourceNodeId === 2 && item.targetNodeId === newNode.getId(),
      );
    expect(moved.visualElements.visualPath).toEqual({drawNodeIds: ["a", "b"]});
    expect(moved.visualElements.drawNodes.map((point) => point.id).sort()).toEqual(["a", "b"]);
  });

  it("preserves independently ordered visual paths when converting a point to a real node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const dto = structuredClone(dataService.getNetzgrafikDto());
    const segment = dto.topology.corridorSegments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === 1,
    );
    segment.visualElements.drawNodes = [
      {id: "a", x: 150, y: 100},
      {id: "x", x: 210, y: 180},
      {id: "b", x: 270, y: 100},
    ];
    segment.visualElements.visualPath = null;
    segment.visualElements.visualTrainrunSectionPaths = [
      {trainrunSectionId: 0, drawNodeIds: ["b", "x", "a"]},
      {trainrunSectionId: 3, drawNodeIds: ["a", "b"]},
    ];
    dataService.loadNetzgrafikDto(dto);
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    spyOn(editorView, "refreshAfterCorridorChange");
    const corridor = view["findCorridorForEdge"](0, 1);
    view["convertDrawNodeToNode"](`${corridor.key}:2`);

    const nodeId = nodeService.getSelectedNode().getId();
    const newSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(0)
      .find((section) => section.getSourceNodeId() === nodeId);
    const segments = dataService.getNetzgrafikDto().topology.corridorSegments;
    const left = segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === nodeId);
    const right = segments.find((item) => item.sourceNodeId === 1 && item.targetNodeId === nodeId);
    const direct = segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    expect(left.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 0, drawNodeIds: ["b"]},
    ]);
    expect(right.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: newSection.getId(), drawNodeIds: ["a"]},
    ]);
    expect(direct.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 3, drawNodeIds: ["a", "b"]},
    ]);
    expect(left.visualElements.drawNodes.map((point) => point.id)).toEqual(["b"]);
    expect(right.visualElements.drawNodes.map((point) => point.id)).toEqual(["a"]);
  });

  it("preserves planned common path order and remaps point IDs when merging segments", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const topology = dataService.getTopologyData();
    const segment01 = topology.corridorSegments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === 1,
    );
    const segment12 = topology.corridorSegments.find(
      (item) => item.sourceNodeId === 1 && item.targetNodeId === 2,
    );
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment01,
          keepWhenUnused: true,
          drawNodes: [
            {id: "a", x: 10, y: 200},
            {id: "b", x: 20, y: 200},
          ],
          visualPath: {drawNodeIds: ["b", "a"]},
          visualTrainrunSectionPaths: [],
        },
        {
          ...segment12,
          keepWhenUnused: true,
          drawNodes: [
            {id: "a", x: 30, y: 200},
            {id: "b", x: 40, y: 200},
          ],
          visualPath: {drawNodeIds: ["a", "b"]},
          visualTrainrunSectionPaths: [],
        },
      ],
    });
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    const corridor = view["findCorridorForEdge"](0, 1);
    const nodeIndex = corridor.pathNodeIds.indexOf(1) + 1;
    view["mergePathNode"](corridor, nodeIndex);
    const merged = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 2);
    const points = new Map(merged.drawNodes.map((point) => [point.id, point.x]));
    expect(merged.visualPath.drawNodeIds.map((id) => points.get(id))).toEqual([20, 10, 30, 40]);
    expect(new Set(merged.drawNodes.map((point) => point.id)).size).toBe(4);
  });

  it("keeps identically named DrawNodes on different segments independent", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segments = dataService.getTopologyData().corridorSegments;
    const first = segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    const second = segments.find((item) => item.sourceNodeId === 1 && item.targetNodeId === 2);
    dataService.setTopologyData({
      corridorSegments: [first, second].map(
        (segment, index): CorridorSegmentTopologyDto["corridorSegments"][number] => ({
          ...segment,
          drawNodes: [{id: "p", x: 100 + index * 100, y: 200}],
          visualPath: {drawNodeIds: ["p"]},
          visualTrainrunSectionPaths: [],
        }),
      ),
    });
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["findCorridorForEdge"](0, 1);
    const point = corridor.points.find((item) => item.getX() === 100 && item.getY() === 200);

    point.setData(150, 250);
    view["persistTopology"]();

    const result = dataService.getNetzgrafikDto().topology.corridorSegments;
    expect(
      result.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1).visualElements
        .drawNodes,
    ).toEqual([jasmine.objectContaining({id: "p", x: 150, y: 250})]);
    expect(
      result.find((item) => item.sourceNodeId === 1 && item.targetNodeId === 2).visualElements
        .drawNodes,
    ).toEqual([jasmine.objectContaining({id: "p", x: 200, y: 200})]);
  });

  it("preserves individual section paths when merging through a node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(2, false);
    const node = nodeService.getNodeFromId(1);
    const transition = node.getTransitions().find((item) => {
      const first = node.getPort(item.getPortId1()).getTrainrunSection();
      const second = node.getPort(item.getPortId2()).getTrainrunSection();
      return (
        ([first.getSourceNodeId(), first.getTargetNodeId()].includes(0) &&
          [second.getSourceNodeId(), second.getTargetNodeId()].includes(2)) ||
        ([first.getSourceNodeId(), first.getTargetNodeId()].includes(2) &&
          [second.getSourceNodeId(), second.getTargetNodeId()].includes(0))
      );
    });
    const retained = node.getPort(transition.getPortId1()).getTrainrunSection();
    const removed = node.getPort(transition.getPortId2()).getTrainrunSection();
    const left = [retained, removed].find((section) =>
      [section.getSourceNodeId(), section.getTargetNodeId()].includes(0),
    );
    const right = left === retained ? removed : retained;
    const segments = dataService.getTopologyData().corridorSegments;
    dataService.setTopologyData({
      corridorSegments: segments.map((segment) => {
        if (segment.sourceNodeId === 0 && segment.targetNodeId === 1) {
          return {
            ...segment,
            drawNodes: [
              {id: "a", x: 10, y: 120},
              {id: "b", x: 20, y: 120},
            ],
            visualPath: {drawNodeIds: ["b", "a"]},
            visualTrainrunSectionPaths: [
              {trainrunSectionId: left.getId(), drawNodeIds: ["a", "b"]},
            ],
          };
        }
        if (segment.sourceNodeId === 1 && segment.targetNodeId === 2) {
          return {
            ...segment,
            drawNodes: [{id: "a", x: 30, y: 220}],
            visualPath: {drawNodeIds: ["a"]},
            visualTrainrunSectionPaths: [{trainrunSectionId: right.getId(), drawNodeIds: []}],
          };
        }
        return segment;
      }),
    });
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["corridors"].get("0:1:2");
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() => {
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
      view["updateCorridors"](view["currentTrainrunSections"]);
    });

    view["mergePathNode"](corridor, corridor.pathNodeIds.indexOf(1) + 1);

    const merged = dataService
      .getTopologyData()
      .corridorSegments.find((segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 2);
    const coordinates = new Map(merged.drawNodes.map((point) => [point.id, point.x]));
    const override = merged.visualTrainrunSectionPaths.find(
      (path) => path.trainrunSectionId === retained.getId(),
    );
    expect(override.drawNodeIds.map((id) => coordinates.get(id))).toEqual([10, 20]);
    expect(merged.visualPath.drawNodeIds.map((id) => coordinates.get(id))).toEqual([20, 10, 30]);
  });

  it("splits selected sections at their own ordered paths and keeps the unselected direct segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const at = (fraction: number) => ({
      x: source.getX() + (target.getX() - source.getX()) * fraction,
      y: source.getY() + (target.getY() - source.getY()) * fraction,
    });
    const length = Math.hypot(target.getX() - source.getX(), target.getY() - source.getY());
    const offset = {
      x: ((source.getY() - target.getY()) * 60) / length,
      y: ((target.getX() - source.getX()) * 60) / length,
    };
    const shifted = (fraction: number) => ({
      x: at(fraction).x + offset.x,
      y: at(fraction).y + offset.y,
    });
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          keepWhenUnused: true,
          manual: true,
          drawNodes: [
            {id: "a", ...shifted(0.2)},
            {id: "b", ...shifted(0.8)},
            {id: "planned", x: source.getX() + 100, y: source.getY() + 150, keepWhenUnused: true},
          ],
          visualPath: {drawNodeIds: ["a", "b"]},
          visualTrainrunSectionPaths: [
            {trainrunSectionId: 0, drawNodeIds: ["b", "a"]},
            {trainrunSectionId: 3, drawNodeIds: []},
          ],
        },
      ],
    });
    const node = editorView.addNode(shifted(0.5).x, shifted(0.5).y);
    node.setPosition(
      shifted(0.5).x - node.getNodeWidth() / 2,
      shifted(0.5).y - node.getNodeHeight() / 2,
    );
    view.insertNodesIntoCorridors([
      {node, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0], splitAtMiddle: true},
    ]);
    const result = dataService.getNetzgrafikDto().topology.corridorSegments;
    const left = result.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === node.getId(),
    );
    const right = result.find(
      (item) => item.sourceNodeId === 1 && item.targetNodeId === node.getId(),
    );
    const direct = result.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    const newSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(0)
      .find((item) => item.getSourceNodeId() === node.getId());
    expect(left.visualElements.visualPath).toEqual({drawNodeIds: ["a"]});
    expect(right.visualElements.visualPath).toEqual({drawNodeIds: ["b"]});
    expect(left.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 0, drawNodeIds: ["b"]},
    ]);
    expect(right.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: newSection.getId(), drawNodeIds: ["a"]},
    ]);
    expect(direct.visualElements.visualPath).toEqual({drawNodeIds: ["a", "b"]});
    expect(direct.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 3, drawNodeIds: []},
    ]);
    expect(left.visualElements.drawNodes.map((point) => point.id)).toEqual(["a", "b"]);
    expect(right.visualElements.drawNodes.map((point) => point.id)).toEqual(["a", "b"]);
    expect([left, right, direct].every((item) => item.keepWhenUnused)).toBeTrue();
    expect(new Set([left.resourceId, right.resourceId, direct.resourceId]).size).toBe(3);
    expect(trainrunSectionService.getTrainrunSectionFromId(3).getTargetNodeId()).toBe(1);
  });

  it("supports different selected subsets and independent node order in one batch", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const dx = target.getX() - source.getX();
    const dy = target.getY() - source.getY();
    const length = Math.hypot(dx, dy);
    const point = (fraction: number) => ({
      x: source.getX() + dx * fraction - (dy * 60) / length,
      y: source.getY() + dy * fraction + (dx * 60) / length,
    });
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "a", ...point(0.2)},
            {id: "b", ...point(0.8)},
          ],
          visualPath: {drawNodeIds: ["a", "b"]},
          visualTrainrunSectionPaths: [
            {trainrunSectionId: 0, drawNodeIds: ["b", "a"]},
            {trainrunSectionId: 3, drawNodeIds: []},
          ],
        },
      ],
    });
    const nodeAt = (fraction: number) => {
      const position = point(fraction);
      const node = editorView.addNode(position.x, position.y);
      node.setPosition(position.x - node.getNodeWidth() / 2, position.y - node.getNodeHeight() / 2);
      return node;
    };
    const first = nodeAt(0.35);
    const second = nodeAt(0.65);
    view.insertNodesIntoCorridors([
      {node: first, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0]},
      {node: second, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0, 3]},
    ]);
    const firstTrain = trainrunSectionService.getTrainrunSectionFromId(0);
    expect(firstTrain.getTargetNodeId()).toBe(second.getId());
    const firstPieces = trainrunSectionService.getAllTrainrunSectionsForTrainrun(
      firstTrain.getTrainrunId(),
    );
    const middle = firstPieces.find(
      (item) =>
        item.getSourceNodeId() === second.getId() && item.getTargetNodeId() === first.getId(),
    );
    const last = firstPieces.find(
      (item) => item.getSourceNodeId() === first.getId() && item.getTargetNodeId() === 1,
    );
    expect(middle).toBeDefined();
    expect(last).toBeDefined();
    const secondTrain = trainrunSectionService.getTrainrunSectionFromId(3);
    expect(secondTrain.getTargetNodeId()).toBe(second.getId());
    const segments = dataService.getNetzgrafikDto().topology.corridorSegments;
    const shared = segments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === second.getId(),
    );
    expect(shared.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 0, drawNodeIds: ["b"]},
      {trainrunSectionId: 3, drawNodeIds: []},
    ]);
    const between = segments.find(
      (item) => item.sourceNodeId === first.getId() && item.targetNodeId === second.getId(),
    );
    expect(between.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: middle.getId(), drawNodeIds: []},
    ]);
    expect(segments.some((item) => item.sourceNodeId === 0 && item.targetNodeId === 1)).toBeFalse();
  });

  it("splits independent routes without inventing a common path between their nodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const dx = target.getX() - source.getX();
    const dy = target.getY() - source.getY();
    const length = Math.hypot(dx, dy);
    const point = (fraction: number, offset: number) => ({
      x: source.getX() + dx * fraction - (dy * offset) / length,
      y: source.getY() + dy * fraction + (dx * offset) / length,
    });
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "a", ...point(0.2, 80)},
            {id: "b", ...point(0.8, 80)},
            {id: "c", ...point(0.2, -80)},
            {id: "d", ...point(0.8, -80)},
          ],
          visualPath: null,
          visualTrainrunSectionPaths: [
            {trainrunSectionId: 0, drawNodeIds: ["a", "b"]},
            {trainrunSectionId: 3, drawNodeIds: ["c", "d"]},
          ],
        },
      ],
    });
    const nodeAt = (offset: number) => {
      const position = point(0.5, offset);
      const node = editorView.addNode(position.x, position.y);
      node.setPosition(position.x - node.getNodeWidth() / 2, position.y - node.getNodeHeight() / 2);
      return node;
    };
    const first = nodeAt(80);
    const second = nodeAt(-80);
    view.insertNodesIntoCorridors([
      {node: first, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0]},
      {node: second, sourceNodeId: 0, targetNodeId: 1, sectionIds: [3]},
    ]);
    const segments = dataService.getNetzgrafikDto().topology.corridorSegments;
    expect(
      segments.some(
        (item) => item.sourceNodeId === first.getId() && item.targetNodeId === second.getId(),
      ),
    ).toBeFalse();
    expect(
      segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === first.getId())
        .visualElements.visualTrainrunSectionPaths,
    ).toEqual([{trainrunSectionId: 0, drawNodeIds: ["a"]}]);
    expect(
      segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === second.getId())
        .visualElements.visualTrainrunSectionPaths,
    ).toEqual([{trainrunSectionId: 3, drawNodeIds: ["c"]}]);
  });

  it("rejects ambiguous insertions without changing topology or sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const midpoint = {
      x: (source.getX() + target.getX()) / 2,
      y: (source.getY() + target.getY()) / 2,
    };
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [{id: "middle", ...midpoint}],
          visualPath: {drawNodeIds: ["middle"]},
          visualTrainrunSectionPaths: [],
        },
      ],
    });
    const node = editorView.addNode(midpoint.x, midpoint.y);
    node.setPosition(midpoint.x - node.getNodeWidth() / 2, midpoint.y - node.getNodeHeight() / 2);
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const before = structuredClone(dataService.getNetzgrafikDto());
    expect(() =>
      view.insertNodesIntoCorridors([{node, sourceNodeId: 0, targetNodeId: 1}]),
    ).toThrowError(/Ambiguous insertion/);
    expect(dataService.getNetzgrafikDto()).toEqual(before);
    const warning = spyOn(editorView.controller, "showWarning");
    view.insertNodeOnCorridor(node);
    expect(warning).toHaveBeenCalled();
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("splits only the keyboard-selected section and remaps its new section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(0);
    const before = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    const keyEvents = editorView.editorKeyEvents;
    const source = editorView.corridorView["nodeCenter"](nodeService.getNodeFromId(0));
    const target = editorView.corridorView["nodeCenter"](nodeService.getNodeFromId(1));
    spyOn(keyEvents, "calculateAveragePosition" as never).and.returnValue({
      x: (source.getX() + target.getX()) / 2,
      y: (source.getY() + target.getY()) / 2,
    } as never);
    const original = structuredClone(dataService.getNetzgrafikDto());
    const [node] = keyEvents["insertStopNodes"](new Map([["0-1", [section]]]));
    const newSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(section.getTrainrunId())
      .find((item) => item.getSourceNodeId() === node.getId());
    expect(section.getTargetNodeId()).toBe(node.getId());
    expect(newSection.getTargetNodeId()).toBe(1);
    const segments = dataService.getTopologyData().corridorSegments;
    const direct = segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    expect(direct.trainrunSectionIds).toEqual(
      before.trainrunSectionIds.filter((id) => id !== section.getId()),
    );
    expect(
      segments.some((item) => item.sourceNodeId === 0 && item.targetNodeId === node.getId()),
    ).toBeTrue();
    expect(
      segments.some((item) => item.sourceNodeId === 1 && item.targetNodeId === node.getId()),
    ).toBeTrue();
    undoService.undo();
    expect(dataService.getNetzgrafikDto()).toEqual(original);
  });

  it("preflights keyboard splits before creating a node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(0);
    const keyEvents = editorView.editorKeyEvents;
    const aligned = NodeService.alginNodeToRaster(new Vec2D(500, 300));
    const position = {
      x: aligned.getX() + NODE_MIN_WIDTH / 2,
      y: aligned.getY() + NODE_MIN_HEIGHT / 2,
    };
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [{id: "middle", ...position}],
          visualPath: {drawNodeIds: ["middle"]},
          visualTrainrunSectionPaths: [],
        },
      ],
    });
    spyOn(keyEvents, "calculateAveragePosition" as never).and.returnValue({
      x: 500,
      y: 300,
    } as never);
    const before = structuredClone(dataService.getNetzgrafikDto());
    const warning = spyOn(editorView.controller, "showWarning");
    expect(keyEvents["insertStopNodes"](new Map([["0-1", [section]]]))).toEqual([]);
    expect(warning).toHaveBeenCalled();
    expect(dataService.getNetzgrafikDto()).toEqual(before);
  });

  it("remaps reversed trainrun section IDs to the correct split sides", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const section = trainrunSectionService.getTrainrunSectionFromId(6);
    expect(section.getSourceNodeId()).toBe(4);
    const source = view["nodeCenter"](nodeService.getNodeFromId(2));
    const target = view["nodeCenter"](nodeService.getNodeFromId(4));
    const length = Math.hypot(target.getX() - source.getX(), target.getY() - source.getY());
    const point = (fraction: number) => ({
      x:
        source.getX() +
        (target.getX() - source.getX()) * fraction +
        ((source.getY() - target.getY()) * 50) / length,
      y:
        source.getY() +
        (target.getY() - source.getY()) * fraction +
        ((target.getX() - source.getX()) * 50) / length,
    });
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 2 && item.targetNodeId === 4);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [
            {id: "a", ...point(0.2)},
            {id: "b", ...point(0.8)},
          ],
          visualPath: null,
          visualTrainrunSectionPaths: [{trainrunSectionId: 6, drawNodeIds: ["b", "a"]}],
        },
      ],
    });
    const node = editorView.addNode(point(0.5).x, point(0.5).y);
    node.setPosition(
      point(0.5).x - node.getNodeWidth() / 2,
      point(0.5).y - node.getNodeHeight() / 2,
    );
    view.insertNodesIntoCorridors([{node, sourceNodeId: 2, targetNodeId: 4, sectionIds: [6]}]);
    const newSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(section.getTrainrunId())
      .find((item) => item.getSourceNodeId() === node.getId() && item.getTargetNodeId() === 2);
    const segments = dataService.getNetzgrafikDto().topology.corridorSegments;
    const left = segments.find(
      (item) => item.sourceNodeId === 2 && item.targetNodeId === node.getId(),
    );
    const right = segments.find(
      (item) => item.sourceNodeId === 4 && item.targetNodeId === node.getId(),
    );
    expect(left.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: newSection.getId(), drawNodeIds: ["b"]},
    ]);
    expect(right.visualElements.visualTrainrunSectionPaths).toEqual([
      {trainrunSectionId: 6, drawNodeIds: ["a"]},
    ]);
    expect(section.getTargetNodeId()).toBe(node.getId());
  });

  it("splits all sections when inserting a real node on a corridor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          ...segment,
          drawNodes: [],
          visualPath: null,
          visualTrainrunSectionPaths: [{trainrunSectionId: 0, drawNodeIds: []}],
        },
      ],
    });
    const sections = trainrunSectionService
      .getTrainrunSections()
      .filter(
        (item) => view["corridorKey"](item.getSourceNodeId(), item.getTargetNodeId()) === "0:1",
      );
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["findCorridorForEdge"](0, 1);
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const node = editorView.addNode(
      (source.getX() + target.getX()) / 2,
      (source.getY() + target.getY()) / 2,
    );
    spyOn(view, "findNearestCorridorSegment" as never).and.returnValue({
      corridor,
      segmentIndex: 0,
      distance: 0,
    } as never);
    spyOn(editorView, "refreshAfterCorridorChange");
    view.insertNodeOnCorridor(node);
    const segments = dataService.getNetzgrafikDto().topology.corridorSegments;
    expect(segments.some((item) => item.sourceNodeId === 0 && item.targetNodeId === 1)).toBeFalse();
    expect(sections.every((section) => section.getTargetNodeId() === node.getId())).toBeTrue();
    const left = segments.find(
      (item) => item.sourceNodeId === 0 && item.targetNodeId === node.getId(),
    );
    expect(left.visualElements.visualTrainrunSectionPaths).toContain({
      trainrunSectionId: 0,
      drawNodeIds: [],
    });
  });

  it("splits multiple nodes on the same corridor in path order and remaps every new section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(0));
    const target = view["nodeCenter"](nodeService.getNodeFromId(1));
    const position = (fraction: number) => ({
      x: source.getX() + (target.getX() - source.getX()) * fraction,
      y: source.getY() + (target.getY() - source.getY()) * fraction,
    });

    const nodeAt = (fraction: number) => {
      const point = position(fraction);
      const node = editorView.addNode(point.x, point.y);
      node.setPosition(point.x - node.getNodeWidth() / 2, point.y - node.getNodeHeight() / 2);
      return node;
    };
    const first = nodeAt(0.3);
    const second = nodeAt(0.7);
    view.insertNodesIntoCorridors([
      {node: second, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0]},
      {node: first, sourceNodeId: 0, targetNodeId: 1, sectionIds: [0]},
    ]);
    const sections = trainrunSectionService.getAllTrainrunSectionsForTrainrun(0);
    const initial = sections.find((item) => item.getId() === 0);
    const middle = sections.find(
      (item) =>
        item.getSourceNodeId() === first.getId() && item.getTargetNodeId() === second.getId(),
    );
    const last = sections.find(
      (item) => item.getSourceNodeId() === second.getId() && item.getTargetNodeId() === 1,
    );
    expect(initial.getTargetNodeId()).toBe(first.getId());
    expect(middle).toBeDefined();
    expect(last).toBeDefined();
    const segments = dataService.getTopologyData().corridorSegments;
    const between = segments.find(
      (item) => item.sourceNodeId === first.getId() && item.targetNodeId === second.getId(),
    );
    expect(between.trainrunSectionIds).toEqual([middle.getId()]);
    expect(
      segments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 1)
        .trainrunSectionIds,
    ).toContain(3);
  });

  it("remaps every piece of a reversed section split at multiple nodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = view["nodeCenter"](nodeService.getNodeFromId(2));
    const target = view["nodeCenter"](nodeService.getNodeFromId(4));
    const nodeAt = (fraction: number) => {
      const x = source.getX() + (target.getX() - source.getX()) * fraction;
      const y = source.getY() + (target.getY() - source.getY()) * fraction;
      const node = editorView.addNode(x, y);
      node.setPosition(x - node.getNodeWidth() / 2, y - node.getNodeHeight() / 2);
      return node;
    };
    const first = nodeAt(0.3);
    const second = nodeAt(0.7);
    const section = trainrunSectionService.getTrainrunSectionFromId(6);
    const trainId = section.getTrainrunId();
    view.insertNodesIntoCorridors([
      {node: first, sourceNodeId: 2, targetNodeId: 4, sectionIds: [6]},
      {node: second, sourceNodeId: 2, targetNodeId: 4, sectionIds: [6]},
    ]);
    const sections = trainrunSectionService.getAllTrainrunSectionsForTrainrun(trainId);
    expect(section.getSourceNodeId()).toBe(4);
    expect(section.getTargetNodeId()).toBe(second.getId());
    const middle = sections.find(
      (item) =>
        item.getSourceNodeId() === second.getId() && item.getTargetNodeId() === first.getId(),
    );
    const last = sections.find(
      (item) => item.getSourceNodeId() === first.getId() && item.getTargetNodeId() === 2,
    );
    expect(middle).toBeDefined();
    expect(last).toBeDefined();
    const segments = dataService.getTopologyData().corridorSegments;
    expect(
      segments.find(
        (item) => item.sourceNodeId === first.getId() && item.targetNodeId === second.getId(),
      ).trainrunSectionIds,
    ).toEqual([middle.getId()]);
    expect(
      segments.find((item) => item.sourceNodeId === 2 && item.targetNodeId === first.getId())
        .trainrunSectionIds,
    ).toEqual([last.getId()]);
  });

  it("sizes real nodes for routed DrawNode ports without changing their saved data", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const node = nodeService.getNodeFromId(1);
    const original = structuredClone(node.getDto());
    const originalWidth = node.getNodeWidth();
    const originalHeight = node.getNodeHeight();
    const center = view["nodeCenter"](node);
    const others = [0, 2].map((id) => nodeService.getNodeFromId(id));
    const setDrawNodes = (x: number, y: number) =>
      dataService.setTopologyData({
        corridorSegments: others.map((other) => ({
          sourceNodeId: node.getId(),
          targetNodeId: other.getId(),
          sourcePosition: center.toPointDto(),
          targetPosition: view["nodeCenter"](other).toPointDto(),
          drawNodes: [{x, y}],
          manual: true,
        })),
      });
    setDrawNodes(center.getX(), center.getY() + 500);

    view.prepareRouting(trainrunSectionService.getTrainrunSections());

    const sections = [0, 1, 2, 3, 4].map((id) =>
      trainrunSectionService.getTrainrunSectionFromId(id),
    );
    const ports = sections.map((section) => {
      const portId =
        section.getSourceNodeId() === node.getId()
          ? section.getSourcePortId()
          : section.getTargetPortId();
      return view.getRoutingPort(node, node.getPort(portId));
    });
    expect(ports.every((port) => port.getPositionAlignment() === PortAlignment.Bottom)).toBeTrue();
    expect(node.getNodeWidth()).toBeGreaterThan(originalWidth);
    ports.forEach((port, index) => {
      const point = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
        node,
        port,
      );
      expect(point.getX()).toBeGreaterThan(node.getPositionX());
      expect(point.getX()).toBeLessThan(node.getPositionX() + node.getNodeWidth());
      const section = sections[index];
      const path = section.getRoutedPath();
      const endpoint = section.getSourceNodeId() === node.getId() ? path[0] : path[path.length - 1];
      expect(endpoint.toPointDto()).toEqual(point.toPointDto());
    });
    expect(+root.select<SVGRectElement>(`rect.node_root[id="${node.getId()}"]`).attr("width")).toBe(
      node.getNodeWidth(),
    );
    expect(node.getDto()).toEqual(original);

    setDrawNodes(center.getX() + 500, center.getY());
    view.prepareRouting(trainrunSectionService.getTrainrunSections());
    expect(node.getNodeWidth()).toBe(originalWidth);
    expect(node.getNodeHeight()).toBeGreaterThan(originalHeight);
    sections.forEach((section) => {
      const portId =
        section.getSourceNodeId() === node.getId()
          ? section.getSourcePortId()
          : section.getTargetPortId();
      const port = view.getRoutingPort(node, node.getPort(portId));
      expect(port.getPositionAlignment()).toBe(PortAlignment.Right);
      const point = SimpleTrainrunSectionRouter.getPortPositionForTrainrunSectionRouting(
        node,
        port,
      );
      expect(point.getY()).toBeLessThan(
        node.getPositionY() + node.getNodeHeight() - node.getNodeTextAreaHeight(),
      );
    });
    expect(
      +root.select<SVGRectElement>(`rect.node_root[id="${node.getId()}"]`).attr("height"),
    ).toBe(node.getNodeHeight());
    expect(node.getDto()).toEqual(original);

    dataService.setTopologyData({corridorSegments: []});
    view.prepareRouting(trainrunSectionService.getTrainrunSections());
    expect(node.getNodeWidth()).toBe(originalWidth);
    expect(+root.select<SVGRectElement>(`rect.node_root[id="${node.getId()}"]`).attr("width")).toBe(
      originalWidth,
    );
    expect(node.getNodeHeight()).toBe(originalHeight);
    expect(node.getDto()).toEqual(original);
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

  it("shows synchronized track controls at both ends, aligned with the corridor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 1, new Vec2D(0, 0), new Vec2D(200, 0));
    corridor.sections = [trainrunSectionService.getTrainrunSectionFromId(0)];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const group = d3.select<SVGSVGElement, undefined>(svg).append("g");
    view.setTrackControlGroup(group);
    const handles = d3.select<SVGSVGElement, undefined>(svg).append("g");
    view.setHandleGroup(handles);
    d3.select<SVGSVGElement, undefined>(svg).append("g").attr("class", "other-layer");
    const points = [new Vec2D(0, 0), new Vec2D(200, 0)];
    view["getCorridorBandSegments"] = () => [
      {key: "0:1:0", corridorKey: corridor.key, points, routes: [points]},
    ];
    const change = jasmine.createSpy("changeTrackCount");
    view["changeTrackCount"] = change;
    view["renderTrackControls"]([corridor]);
    const controls = svg.querySelectorAll<SVGGElement>(".corridor-track-control");
    expect(controls.length).toBe(2);
    expect(svg.lastElementChild).toBe(handles.node());
    expect(group.node().nextElementSibling).toBe(handles.node());
    controls.forEach((control) => {
      expect(control.firstElementChild.tagName.toLowerCase()).toBe("title");
      expect(control.querySelector("title").textContent).toBe("Max tracks on the segment");
      expect(control.children[1].tagName.toLowerCase()).toBe("rect");
    });
    const expectControlsClearOfNodes = () => {
      controls.forEach((control) => {
        const transform = control.transform.baseVal.consolidate().matrix;
        const background = control.querySelector<SVGRectElement>(".corridor-track-background");
        const left = transform.e + background.x.baseVal.value;
        const top = transform.f + background.y.baseVal.value;
        const right = left + background.width.baseVal.value;
        const bottom = top + background.height.baseVal.value;
        expect(
          Math.max(background.width.baseVal.value, background.height.baseVal.value),
        ).toBeLessThanOrEqual(64);
        editorView.getNodes().forEach((node) => {
          expect(
            right <= node.getPositionX() - 12 ||
              left >= node.getPositionX() + node.getNodeWidth() + 12 ||
              bottom <= node.getPositionY() - 12 ||
              top >= node.getPositionY() + node.getNodeHeight() + 12,
          ).toBeTrue();
        });
      });
    };
    expectControlsClearOfNodes();
    expect(controls[0].querySelectorAll(".corridor-track-button").length).toBe(3);
    expect(
      controls[1].querySelector('.corridor-track-button[aria-pressed="true"]').textContent,
    ).toBe("2");
    expect(controls[0].querySelector(".corridor-track-button").getAttribute("aria-label")).toBe(
      "Set the track count of this segment to 1",
    );
    const horizontalButtons =
      controls[0].querySelectorAll<SVGTextElement>(".corridor-track-button");
    expect(horizontalButtons[0].getAttribute("y")).toBe(horizontalButtons[1].getAttribute("y"));
    horizontalButtons[2].dispatchEvent(new MouseEvent("click", {bubbles: true}));
    expect(change).toHaveBeenCalledWith(
      jasmine.objectContaining({sourceNodeId: 0, targetNodeId: 1}),
      4,
    );

    const node = editorView.getNodeFromId(0);
    points[0].setData(node.getPositionX() + node.getNodeWidth(), node.getPositionY() + 10);
    points[1].setData(points[0].getX() + 200, points[0].getY());
    view["renderTrackControls"]([corridor]);
    controls.forEach((control) => {
      expect(control.querySelectorAll("title").length).toBe(1);
      expect(control.querySelector("title").textContent).toBe("Max tracks on the segment");
    });
    expect(controls[0].transform.baseVal.consolidate().matrix.f).toBe(
      points[0].getY() - NODE_PIN_SPAN / 2 + 11.25,
    );

    points[0].setData(
      node.getPositionX() + node.getNodeWidth() / 2,
      node.getPositionY() + node.getNodeHeight(),
    );
    points[1].setData(points[0].getX(), points[0].getY() + 200);
    view["renderTrackControls"]([corridor]);
    expectControlsClearOfNodes();
    const verticalButtons = controls[0].querySelectorAll<SVGTextElement>(".corridor-track-button");
    expect(verticalButtons[0].getAttribute("x")).toBe(verticalButtons[1].getAttribute("x"));
    expect(verticalButtons[0].getAttribute("y")).not.toBe(verticalButtons[1].getAttribute("y"));
    expect(controls[0].transform.baseVal.consolidate().matrix.e).toBe(
      points[0].getX() - NODE_PIN_SPAN / 2 + 11.25,
    );

    corridor.sections = [];
    points[0].setData(
      node.getPositionX() + node.getNodeWidth(),
      node.getPositionY() + node.getNodeHeight() / 2,
    );
    points[1].setData(points[0].getX() + 200, points[0].getY() + 100);
    view["renderTrackControls"]([corridor]);
    const matrix = controls[0].transform.baseVal.consolidate().matrix;
    expect(Math.atan2(matrix.b, matrix.a)).toBeCloseTo(Math.atan2(100, 200));
    expect((matrix.e - points[0].getX()) * 100).toBeCloseTo((matrix.f - points[0].getY()) * 200);
  });

  it("updates existing corridor and DrawNode labels when the language changes", async () => {
    const originalLanguage = i18nService.language;
    const originalStoredLanguage = localStorage.getItem("i18nLng");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    try {
      await i18nService.setLanguage("en");
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const view = editorView.corridorView;
      const corridor = view["createCorridor"](0, 1, new Vec2D(0, 0), new Vec2D(200, 0));
      corridor.sections = [trainrunSectionService.getTrainrunSectionFromId(0)];
      const root = d3.select<SVGSVGElement, undefined>(svg);
      view.setInteractionGroup(root.append("g"));
      view.setDrawNodePinGroup(root.append("g"));
      view.setTrackControlGroup(root.append("g"));
      view["renderTrackControls"]([corridor]);

      const pinGroup = root.select("g.corridor-editor-drawnode-pins");
      const pin = pinGroup
        .append("circle")
        .datum({section: corridor.sections[0], position: new Vec2D()})
        .attr("class", "corridor-drawnode-section-pin");
      pin.append("title");
      const move = pinGroup.append("g").attr("class", "corridor-drawnode-move");
      move.append("title");
      const convert = pinGroup.append("g").attr("class", "corridor-drawnode-convert");
      convert.append("title");
      const position = new Vec2D(100, 0);
      corridor.points.splice(1, 0, position);
      corridor.pathNodeIds.splice(0, 0, null);
      view["corridors"].set(corridor.key, corridor);
      view["hoveredDrawNodeKey"] = `${corridor.key}:1`;
      spyOn(editorView, "filterTrainrunsection").and.returnValue(false);
      const warning = pinGroup
        .append("text")
        .attr("class", "corridor-drawnode-filter-warning")
        .datum({
          key: `${corridor.key}:1`,
          corridorKey: corridor.key,
          index: 1,
          position,
          width: 20,
          height: 20,
        });
      warning.append("tspan").attr("class", "corridor-drawnode-filter-heading");
      warning.append("tspan").attr("class", "corridor-drawnode-filter-detail");
      view["selectedCorridorKey"] = corridor.key;
      view.refreshLocalizedLabels();
      const button = svg.querySelector<SVGTextElement>(".corridor-track-button");
      button.focus();
      expect(button.getAttribute("aria-label")).toBe("Set the track count of this segment to 1");
      expect(svg.querySelector(".corridor-track-scope-label").textContent).toBe(
        "Tracks: this segment",
      );
      expect(warning.select("tspan.corridor-drawnode-filter-heading").text()).toBe(
        "Move · trains: 1 · filtered: 1",
      );

      await i18nService.setLanguage("de");
      expect(svg.querySelector(".corridor-track-button")).toBe(button);
      expect(document.activeElement).toBe(button);
      expect(button.getAttribute("aria-label")).toBe("Gleiszahl dieses Segments auf 1 setzen");
      expect(svg.querySelector(".corridor-track-scope-label").textContent).toBe(
        "Gleise: dieses Segment",
      );
      expect(move.select("title").text()).toContain("ausgefilterte Züge");
      expect(convert.attr("aria-label")).toBe("In Knoten umwandeln (S)");
      expect(pin.select("title").text()).toContain("Pin ziehen");
      expect(warning.select("tspan.corridor-drawnode-filter-detail").text()).toBe(
        "Punkt entfernen · Züge: 1 · ausgefiltert: 1",
      );

      await Promise.all([i18nService.setLanguage("en"), i18nService.setLanguage("fr")]);
      expect(button.getAttribute("aria-label")).toBe(
        "Définir à 1 le nombre de voies de ce segment",
      );
      expect(convert.attr("aria-label")).toBe("Convertir en nœud (S)");
      expect(warning.select("tspan.corridor-drawnode-filter-heading").text()).toBe(
        "Déplacer · trains : 1 · filtrés : 1",
      );
    } finally {
      editorView.controller.ngOnDestroy();
      await i18nService.setLanguage(originalLanguage);
      if (originalStoredLanguage === null) {
        localStorage.removeItem("i18nLng");
      } else {
        localStorage.setItem("i18nLng", originalStoredLanguage);
      }
      svg.remove();
    }
  });

  it("marks track controls disabled and does not change tracks in read-only mode", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(false);
    const setCounts = spyOn(editorView, "setCorridorTrackCounts");
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 1, new Vec2D(0, 0), new Vec2D(200, 0));
    corridor.sections = [trainrunSectionService.getTrainrunSectionFromId(0)];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    view.setTrackControlGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["renderTrackControls"]([corridor]);
    const button = svg.querySelector<SVGTextElement>(".corridor-track-button");

    expect(button.getAttribute("aria-disabled")).toBe("true");
    button.dispatchEvent(new MouseEvent("click", {bubbles: true}));
    button.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
    expect(setCounts).not.toHaveBeenCalled();

    writable.and.returnValue(true);
    view["renderTrackControls"]([corridor]);
    expect(button.getAttribute("aria-disabled")).toBe("false");
  });

  it("shows only the hovered segment's track controls and keeps them usable on pointer entry", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const first = view["createCorridor"](0, 1, new Vec2D(0, 10), new Vec2D(200, 10));
    const second = view["createCorridor"](1, 2, new Vec2D(200, 10), new Vec2D(400, 10));
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    const svg = d3.select<SVGSVGElement, undefined>(svgElement);
    view.setBackgroundGroup(svg.append("g"));
    view.setInteractionGroup(svg.append("g"));
    view.setTrackControlGroup(svg.append("g"));
    editorView.transitionsView.setGroup(svg.append("g"));
    const firstBand = svg
      .select("g.corridor-editor-background")
      .append("path")
      .datum({key: `${first.key}:0`, corridorKey: first.key})
      .attr("class", "corridor-band");
    const secondBand = svg
      .select("g.corridor-editor-background")
      .append("path")
      .datum({key: `${second.key}:0`, corridorKey: second.key})
      .attr("class", "corridor-band");
    view["getCorridorBandSegments"] = (corridor) => [
      {
        key: `${corridor.key}:0`,
        corridorKey: corridor.key,
        points: corridor.points,
        routes: [corridor.points],
      },
    ];
    view["renderInteractionPaths"]([first, second]);
    view["renderTrackControls"]([first, second]);
    const controls = [...svgElement.querySelectorAll<SVGGElement>(".corridor-track-control")];
    const paths = svgElement.querySelectorAll<SVGPathElement>(".corridor-hit-area");
    const origin = svgElement.getBoundingClientRect();
    const mouse = (type: string, x: number) =>
      new MouseEvent(type, {bubbles: true, clientX: origin.x + x, clientY: origin.y + 10});
    expect(controls.every((control) => !control.classList.contains("visible"))).toBeTrue();

    jasmine.clock().install();
    try {
      paths[0].dispatchEvent(mouse("mouseover", 100));
      expect(controls.map((control) => control.classList.contains("visible"))).toEqual([
        true,
        true,
        false,
        false,
      ]);
      paths[0].dispatchEvent(mouse("mouseout", 100));
      controls[0].dispatchEvent(mouse("mouseenter", 100));
      jasmine.clock().tick(500);
      expect(controls[0].classList.contains("visible")).toBeTrue();
      expect(controls[0].querySelector(".corridor-track-scope-label").textContent).toBe(
        "Tracks: this segment",
      );
      expect(firstBand.classed("track-scope")).toBeTrue();
      expect(secondBand.classed("track-scope")).toBeFalse();

      controls[0].dispatchEvent(mouse("mouseleave", 100));
      expect(firstBand.classed("track-scope")).toBeFalse();
      const focusedButton = controls[0].querySelector<SVGTextElement>(".corridor-track-button");
      focusedButton.focus();
      expect(firstBand.classed("track-scope")).toBeTrue();
      controls[0].dispatchEvent(mouse("mouseleave", 100));
      expect(firstBand.classed("track-scope")).toBeTrue();
      focusedButton.blur();
      expect(firstBand.classed("track-scope")).toBeFalse();
      jasmine.clock().tick(99);
      expect(controls[0].classList.contains("visible")).toBeTrue();
      jasmine.clock().tick(1);
      expect(controls.every((control) => !control.classList.contains("visible"))).toBeTrue();

      paths[1].dispatchEvent(mouse("mouseover", 300));
      expect(controls.map((control) => control.classList.contains("visible"))).toEqual([
        false,
        false,
        true,
        true,
      ]);
    } finally {
      view["setHoveredTrackSegment"](null);
      jasmine.clock().uninstall();
      svgElement.remove();
    }
  });

  it("splits corridor groups where adjacent segments have different track counts", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segments = dataService
      .getTopologyData()
      .corridorSegments.filter(
        (segment) =>
          (segment.sourceNodeId === 0 && segment.targetNodeId === 1) ||
          (segment.sourceNodeId === 1 && segment.targetNodeId === 2),
      );
    expect(segments.length).toBe(2);
    dataService.setTopologyData({
      corridorSegments: segments.map((segment) => ({...segment, manual: true})),
    });
    const view = editorView.corridorView;
    view["updateCorridors"]([]);
    expect([...view["corridors"].values()].map((corridor) => corridor.key)).toEqual(["0:1:2"]);
    dataService.setCorridorTrackCount(1, 2, 4);
    view["updateCorridors"]([]);
    expect([...view["corridors"].values()].map((corridor) => corridor.key).sort()).toEqual([
      "0:1",
      "1:2",
    ]);
  });

  it("does not render corridor node bands when DrawNodes update in the normal editor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const segments = dataService
      .getTopologyData()
      .corridorSegments.filter(
        (segment) =>
          (segment.sourceNodeId === 0 && segment.targetNodeId === 1) ||
          (segment.sourceNodeId === 1 && segment.targetNodeId === 2),
      );
    dataService.setTopologyData({
      corridorSegments: segments.map((segment) => ({...segment, manual: true})),
    });
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    const view = editorView.corridorView;
    view.setBackgroundGroup(root.append("g"));
    view.setInteractionGroup(root.append("g"));
    view.setHandleGroup(root.append("g"));
    view.setTrackControlGroup(root.append("g"));
    editorView.transitionsView.setGroup(root.append("g"));
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);

    editorView.editorMode = EditorMode.CorridorEditing;
    view["renderCorridors"]();
    expect(svg.querySelector("path.corridor-node-band")).not.toBeNull();

    editorView.editorMode = EditorMode.NetzgrafikEditing;
    view["renderCorridors"]();
    expect(svg.querySelector("path.corridor-node-band")).toBeNull();
    view["renderCorridors"]();
    expect(svg.querySelector("path.corridor-node-band")).toBeNull();
  });

  it("changes only the chosen segment even when its corridor is selected", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const segments = dataService
      .getTopologyData()
      .corridorSegments.filter(
        (segment) =>
          (segment.sourceNodeId === 0 && segment.targetNodeId === 1) ||
          (segment.sourceNodeId === 1 && segment.targetNodeId === 2),
      )
      .map((segment) => ({...segment, manual: true}));
    dataService.setTopologyData({corridorSegments: segments});
    const view = editorView.corridorView;
    view["updateCorridors"]([]);
    const corridor = view["corridors"].get("0:1:2");
    view["selectedCorridorKey"] = corridor.key;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const background = d3.select<SVGSVGElement, undefined>(svg).append("g");
    view.setBackgroundGroup(background);
    const bands = ["0:1:0", "1:2:0", "2:3:0"].map((key) =>
      background
        .append("path")
        .datum({key, corridorKey: key === "2:3:0" ? "2:3" : corridor.key})
        .attr("class", "corridor-band"),
    );
    view.setTrackControlGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["renderTrackControls"]([corridor]);
    const controls = [...svg.querySelectorAll<SVGGElement>(".corridor-track-control")];
    expect(controls.length).toBe(4);
    expect(controls.every((control) => control.classList.contains("visible"))).toBeTrue();
    expect(controls[0].querySelector("title").textContent).toBe("Max tracks on the segment");
    expect(controls[0].querySelector(".corridor-track-button").getAttribute("aria-label")).toBe(
      "Set the track count of this segment to 1",
    );
    controls[0].dispatchEvent(new MouseEvent("mouseenter"));
    expect(controls[0].querySelector(".corridor-track-scope-label").textContent).toBe(
      "Tracks: this segment",
    );
    expect(bands.map((band) => band.classed("track-scope"))).toEqual([true, false, false]);
    expect(svg.querySelector(".corridor-track-scope-switch")).toBeNull();

    view["updateCorridors"] = jasmine.createSpy("updateCorridors");
    view["renderCorridors"] = jasmine.createSpy("renderCorridors");
    const refresh = spyOn(editorView, "refreshAfterCorridorChange");
    controls[0]
      .querySelectorAll<SVGTextElement>(".corridor-track-button")[2]
      .dispatchEvent(new MouseEvent("click", {bubbles: true}));
    expect(
      segments.map((segment) => dataService.getCorridorTrackCount(segment.resourceId)),
    ).toEqual([4, 2]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the merged corridor selected after changing a selected corridor's track count", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const segments = dataService
      .getTopologyData()
      .corridorSegments.filter(
        (segment) =>
          (segment.sourceNodeId === 0 && segment.targetNodeId === 1) ||
          (segment.sourceNodeId === 1 && segment.targetNodeId === 2),
      )
      .map((segment) => ({...segment, manual: true}));
    dataService.setTopologyData({corridorSegments: segments});
    dataService.setCorridorTrackCount(1, 2, 4);
    const view = editorView.corridorView;
    view["updateCorridors"]([]);
    const first = view["corridors"].get("0:1");
    view["selectedCorridorKey"] = first.key;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    view.setTrackControlGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["renderTrackControls"]([first]);
    view["renderCorridors"] = jasmine.createSpy("renderCorridors");
    spyOn(editorView, "refreshAfterCorridorChange");

    svg
      .querySelectorAll<SVGTextElement>(".corridor-track-button")[2]
      .dispatchEvent(new MouseEvent("click", {bubbles: true}));

    expect(view["selectedCorridorKey"]).toBe("0:1:2");
    expect(dataService.getCorridorTrackCount(segments[0].resourceId)).toBe(4);
    expect(dataService.getCorridorTrackCount(segments[1].resourceId)).toBe(4);
  });

  it("keeps track controls for segments sharing a node side separately clickable", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const node = editorView.getNodeFromId(1);
    const shared = new Vec2D(node.getPositionX(), node.getPositionY() + 10);
    const firstPoints = [new Vec2D(shared.getX() - 200, shared.getY()), shared];
    const secondPoints = [shared, new Vec2D(shared.getX() - 200, shared.getY() + 40)];
    const first = view["createCorridor"](0, 1, firstPoints[0], firstPoints[1]);
    const second = view["createCorridor"](1, 2, secondPoints[0], secondPoints[1]);
    first.sections = [trainrunSectionService.getTrainrunSectionFromId(0)];
    second.sections = [trainrunSectionService.getTrainrunSectionFromId(1)];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    view.setTrackControlGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["getCorridorBandSegments"] = (corridor) =>
      corridor === first
        ? [{key: "0:1:0", corridorKey: first.key, points: firstPoints, routes: [firstPoints]}]
        : [{key: "1:2:0", corridorKey: second.key, points: secondPoints, routes: [secondPoints]}];
    const change = jasmine.createSpy("changeTrackCount");
    view["changeTrackCount"] = change;
    view["renderTrackControls"]([first, second]);
    const controls = [...svg.querySelectorAll<SVGGElement>(".corridor-track-control")];
    const atNode = (key: string) =>
      controls.find(
        (element) => d3.select<SVGGElement, {key: string}>(element).datum().key === key,
      );
    const firstControl = atNode("0:1:1");
    const secondControl = atNode("1:2:0");
    expect(firstControl).toBeDefined();
    expect(secondControl).toBeDefined();
    const firstBox = firstControl.transform.baseVal.consolidate().matrix;
    const secondBox = secondControl.transform.baseVal.consolidate().matrix;
    const secondHalfWidth = 32 * Math.abs(secondBox.a) + 11.25 * Math.abs(secondBox.c);
    const secondHalfHeight = 32 * Math.abs(secondBox.b) + 11.25 * Math.abs(secondBox.d);
    expect(
      Math.abs(firstBox.e - secondBox.e) >= 32 + secondHalfWidth ||
        Math.abs(firstBox.f - secondBox.f) >= 11.25 + secondHalfHeight,
    ).toBeTrue();
    expect(secondBox.f).toBeGreaterThan(firstBox.f);
    expect(secondBox.b).toBe(0);
    firstControl
      .querySelectorAll<SVGTextElement>(".corridor-track-button")[0]
      .dispatchEvent(new MouseEvent("click"));
    secondControl
      .querySelectorAll<SVGTextElement>(".corridor-track-button")[2]
      .dispatchEvent(new MouseEvent("click"));
    expect(change).toHaveBeenCalledWith(
      jasmine.objectContaining({sourceNodeId: 0, targetNodeId: 1}),
      1,
    );
    expect(change).toHaveBeenCalledWith(
      jasmine.objectContaining({sourceNodeId: 1, targetNodeId: 2}),
      4,
    );
  });

  it("culls corridor links by their full bundle and restores all links for export", () => {
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 1, new Vec2D(0, 0), new Vec2D(1, 1));
    const crossing = [new Vec2D(-200, 50), new Vec2D(300, 50)];
    const outside = [new Vec2D(1000, 1000), new Vec2D(1100, 1000)];
    const segments = [
      {key: "crossing", corridorKey: corridor.key, points: crossing, routes: [crossing]},
      {key: "outside", corridorKey: corridor.key, points: outside, routes: [outside]},
      {
        key: "wide-bundle",
        corridorKey: corridor.key,
        points: outside,
        routes: [outside, crossing],
      },
    ];
    view["getCorridorBandSegments"] = () => segments;
    const viewport = {
      ...uiInteractionService.getDefaultViewProperties(),
      panZoomLeft: 0,
      panZoomTop: 0,
      panZoomWidth: 100,
      panZoomHeight: 100,
    };
    uiInteractionService.setViewboxProperties(EditorView.svgName, viewport);
    expect(view["getVisibleCorridorBandSegments"](corridor).map((segment) => segment.key)).toEqual([
      "crossing",
      "wide-bundle",
    ]);
    expect(view["getCorridorPath"](corridor)).toBe(
      createCorridorBundlePath(segments[0].routes, NODE_PIN_SPAN) +
        createCorridorBundlePath(segments[2].routes, NODE_PIN_SPAN),
    );

    uiInteractionService.setViewboxProperties(EditorView.svgName, {
      ...viewport,
      panZoomLeft: 1000,
      panZoomTop: 1000,
    });
    expect(view["getVisibleCorridorBandSegments"](corridor).map((segment) => segment.key)).toEqual([
      "outside",
      "wide-bundle",
    ]);
    expect(view["getCorridorPath"](corridor)).toBe(
      createCorridorBundlePath(segments[1].routes, NODE_PIN_SPAN) +
        createCorridorBundlePath(segments[2].routes, NODE_PIN_SPAN),
    );
    viewportCullService.onViewportChangeUpdateRendering(false);
    expect(view["getVisibleCorridorBandSegments"](corridor)).toEqual(segments);
  });

  it("stretches horizontal and vertical corridor links separately when moving nodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const sourcePosition = view["nodeCenter"](source);
    nodeService.changeNodePosition(
      target.getId(),
      source.getPositionX() + 400,
      source.getPositionY() + 300,
      false,
      false,
    );
    const targetPosition = view["nodeCenter"](target);
    const middleY = (sourcePosition.getY() + targetPosition.getY()) / 2;
    const first = new Vec2D(sourcePosition.getX(), middleY);
    const second = new Vec2D(targetPosition.getX(), middleY);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: sourcePosition.toPointDto(),
          targetPosition: targetPosition.toPointDto(),
          drawNodes: [first.toPointDto(), second.toPointDto()],
          manual: true,
        },
      ],
    });

    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    dataService.getNetzgrafikDto();
    const before = structuredClone(dataService.getTopologyData());
    const sourceX = source.getPositionX();
    const sourceY = source.getPositionY();
    const targetX = target.getPositionX();
    const targetY = target.getPositionY();
    view.startNodeDrag();

    nodeService.changeNodePosition(source.getId(), sourceX - 80, sourceY, false, false);
    view.updateMovedNodes();
    let moved = dataService.getTopologyData().corridorSegments[0].drawNodes;
    expect(moved[0]).toEqual(jasmine.objectContaining({x: first.getX() - 80, y: first.getY()}));
    expect(moved[1]).toEqual(jasmine.objectContaining(second.toPointDto()));

    nodeService.changeNodePosition(source.getId(), sourceX, sourceY + 60, false, false);
    view.updateMovedNodes();
    moved = dataService.getTopologyData().corridorSegments[0].drawNodes;
    expect(moved[0].x).toBeCloseTo(first.getX());
    expect(moved[1].x).toBeCloseTo(second.getX());
    expect(moved[0].y).toBeCloseTo(first.getY() + 30);
    expect(moved[1].y).toBeCloseTo(second.getY() + 30);

    nodeService.changeNodePosition(source.getId(), sourceX + 64, sourceY - 32, false, false);
    nodeService.changeNodePosition(target.getId(), targetX + 64, targetY - 32, false, false);
    view.updateMovedNodes();
    moved = dataService.getTopologyData().corridorSegments[0].drawNodes;
    expect(moved[0].x).toBeCloseTo(first.getX() + 64);
    expect(moved[0].y).toBeCloseTo(first.getY() - 32);
    expect(moved[1].x).toBeCloseTo(second.getX() + 64);
    expect(moved[1].y).toBeCloseTo(second.getY() - 32);
    view.endNodeDrag();
    undoService.undo();
    expect(dataService.getTopologyData()).toEqual(before);
    expect(nodeService.getNodeFromId(source.getId()).getPositionX()).toBe(sourceX);
    expect(nodeService.getNodeFromId(target.getId()).getPositionX()).toBe(targetX);
  });

  it("scales draw nodes with both endpoints and restores them on undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const [source, target] = [0, 1].map((id) => nodeService.getNodeFromId(id));
    nodeService.changeNodePosition(target.getId(), 600, 400, false, false);
    const start = view["nodeCenter"](source);
    const end = view["nodeCenter"](target);
    const point = {
      x: (start.getX() + end.getX()) / 2,
      y: (start.getY() + end.getY()) / 2 + 40,
      shared: true,
      retainWhenEmpty: true,
    };
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: start.toPointDto(),
          targetPosition: end.toPointDto(),
          drawNodes: [point],
          manual: true,
        },
      ],
    });
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    dataService.getNetzgrafikDto();
    const before = structuredClone(dataService.getTopologyData());
    editorView.onScaleNetzgrafik(2, new Vec2D(0, 0));
    const scaled = dataService.getTopologyData().corridorSegments[0].drawNodes[0];
    const movedStart = view["nodeCenter"](source);
    const movedEnd = view["nodeCenter"](target);
    expect(scaled.x).toBeCloseTo((movedStart.getX() + movedEnd.getX()) / 2);
    expect(scaled.y).toBeCloseTo((movedStart.getY() + movedEnd.getY()) / 2 + 80);
    expect(scaled.shared).toBeTrue();
    expect(scaled.retainWhenEmpty).toBeTrue();
    undoService.undo();
    expect(dataService.getTopologyData()).toEqual(before);
  });

  it("selects visible DrawNodes in a box and moves them rigidly with selected nodes, with undo", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const sourcePosition = view["nodeCenter"](source);
    const targetPosition = view["nodeCenter"](target);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: sourcePosition.toPointDto(),
          targetPosition: targetPosition.toPointDto(),
          drawNodes: [
            {x: 400, y: 200},
            {x: 600, y: 300},
          ],
          manual: true,
        },
      ],
    });
    editorView.editorMode = EditorMode.MultiNodeMoving;
    view.display([]);
    expect(view.selectDrawNodesInBox(new Vec2D(350, 150), new Vec2D(450, 250))).toBeTrue();
    expect(root.selectAll("g.corridor-drawnode.selected").size()).toBe(1);
    nodeService.selectNode(source.getId(), false);
    dataService.getNetzgrafikDto();
    const before = structuredClone(dataService.getTopologyData());
    const x = source.getPositionX();
    const y = source.getPositionY();
    view.startNodeDrag();
    nodeService.moveSelectedNodes(45, 28, 1, false);
    view.updateMovedNodes(new Vec2D(45, 28));
    view.endNodeDrag();
    const moved = dataService.getTopologyData().corridorSegments[0].drawNodes;
    expect(moved[0]).toEqual(jasmine.objectContaining({x: 445, y: 228}));
    expect(source.getPositionX()).toBe(x + 45);
    expect(source.getPositionY()).toBe(y + 28);
    undoService.undo();
    expect(dataService.getTopologyData()).toEqual(before);
    expect(nodeService.getNodeFromId(source.getId()).getPositionX()).toBe(x);
    expect(nodeService.getNodeFromId(source.getId()).getPositionY()).toBe(y);
  });

  it("drags a multi-selected DrawNode together with a selected node", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: view["nodeCenter"](source).toPointDto(),
          targetPosition: view["nodeCenter"](target).toPointDto(),
          drawNodes: [{x: 400, y: 200}],
          manual: true,
        },
      ],
    });
    editorView.editorMode = EditorMode.MultiNodeMoving;
    view.display([]);
    view.selectDrawNodesInBox(new Vec2D(350, 150), new Vec2D(450, 250));
    nodeService.selectNode(source.getId(), false);
    dataService.getNetzgrafikDto();
    const before = structuredClone(dataService.getTopologyData());
    const x = source.getPositionX();
    const y = source.getPositionY();
    root
      .select<SVGGElement>("g.corridor-drawnode")
      .node()
      .dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: 400,
          clientY: 200,
          button: 0,
          view: window,
        }),
      );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 445,
        clientY: 228,
        buttons: 1,
        view: window,
      }),
    );
    expect(source.getPositionX()).toBe(x + 45);
    expect(source.getPositionY()).toBe(y + 28);
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0]).toEqual(
      jasmine.objectContaining({x: 445, y: 228}),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: 445,
        clientY: 228,
        button: 0,
        view: window,
      }),
    );
    expect(source.getPositionX()).toBe(x + 32);
    expect(source.getPositionY()).toBe(y + 40);
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0]).toEqual(
      jasmine.objectContaining({x: 432, y: 240}),
    );
    undoService.undo();
    expect(dataService.getTopologyData()).toEqual(before);
    svg.remove();
  });

  it("aligns selected DrawNodes and real nodes at all four outer edges", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
    spyOn(editorView.svgMouseController, "init").and.returnValue(root);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    editorView.initView();
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: view["nodeCenter"](source).toPointDto(),
          targetPosition: view["nodeCenter"](target).toPointDto(),
          drawNodes: [
            {x: 400, y: 200},
            {x: 600, y: 300},
          ],
          manual: true,
        },
      ],
    });
    editorView.editorMode = EditorMode.MultiNodeMoving;
    view.display([]);
    view.selectDrawNodesInBox(new Vec2D(300, 100), new Vec2D(700, 400));
    nodeService.selectNode(source.getId(), false);
    const transform = editorView["positionTransformationService"];
    const actions = [
      () => editorView.editorKeyEvents["onArrowLeft"](),
      () => transform.alignSelectedElementsToRightBorder(),
      () => transform.alignSelectedElementsToTopBorder(),
      () => transform.alignSelectedElementsToBottomBorder(),
    ];
    actions.forEach((action, index) => {
      action();
      view.display([]);
      const selected = view.getSelectedDrawNodesForAlignment();
      expect(selected.length).toBe(2);
      const nodeEdge = [
        source.getPositionX(),
        source.getPositionX() + source.getNodeWidth(),
        source.getPositionY(),
        source.getPositionY() + source.getNodeHeight(),
      ][index];
      selected.forEach((item) => {
        const edge = [item.x, item.x + item.width, item.y, item.y + item.height][index];
        expect(edge).toBeCloseTo(nodeEdge);
      });
    });
  });

  it("deforms a partially selected corridor while keeping its other endpoint fixed", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const [source, target, other] = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    nodeService.changeNodePosition(target.getId(), 600, 400, false, false);
    const start = view["nodeCenter"](source);
    const end = view["nodeCenter"](target);
    const middleY = (start.getY() + end.getY()) / 2;
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: start.toPointDto(),
          targetPosition: end.toPointDto(),
          drawNodes: [
            {x: start.getX(), y: middleY},
            {x: end.getX(), y: middleY},
          ],
          manual: true,
        },
      ],
    });
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    nodeService.selectNode(source.getId());
    nodeService.selectNode(other.getId());
    editorView.onScaleNetzgrafik(2, new Vec2D(0, 0));
    const points = dataService.getTopologyData().corridorSegments[0].drawNodes;
    const movedStart = view["nodeCenter"](source);
    expect(view["nodeCenter"](target).toPointDto()).toEqual(end.toPointDto());
    expect(points[0].x).toBeCloseTo(movedStart.getX());
    expect(points[1].x).toBeCloseTo(end.getX());
    expect(points[0].y).toBeCloseTo(points[1].y);
  });

  it("scales a selected corridor around a fixed focal node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const [source, target] = [0, 1].map((id) => nodeService.getNodeFromId(id));
    nodeService.changeNodePosition(target.getId(), 600, 400, false, false);
    const start = view["nodeCenter"](source);
    const end = view["nodeCenter"](target);
    const point = {x: (start.getX() + end.getX()) / 2, y: (start.getY() + end.getY()) / 2};
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: start.toPointDto(),
          targetPosition: end.toPointDto(),
          drawNodes: [point],
          manual: true,
        },
      ],
    });
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    nodeService.selectNode(source.getId());
    nodeService.selectNode(target.getId());
    const focus = new Vec2D(
      (source.getPositionX() + 10 + 10000) / 20000,
      (source.getPositionY() + 10 + 10000) / 20000,
    );
    editorView.onScaleNetzgrafik(2, focus);
    const scaled = dataService.getTopologyData().corridorSegments[0].drawNodes[0];
    const movedStart = view["nodeCenter"](source);
    const movedEnd = view["nodeCenter"](target);
    expect(movedStart.toPointDto()).toEqual(start.toPointDto());
    expect(scaled.x).toBeCloseTo((movedStart.getX() + movedEnd.getX()) / 2);
    expect(scaled.y).toBeCloseTo((movedStart.getY() + movedEnd.getY()) / 2);
  });

  it("updates corridor geometry after the auto-layout shortcut", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const sourcePosition = view["nodeCenter"](source);
    const targetPosition = view["nodeCenter"](target);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: sourcePosition.toPointDto(),
          targetPosition: targetPosition.toPointDto(),
          drawNodes: [sourcePosition.toPointDto()],
          manual: true,
        },
      ],
    });
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    spyOn(editorView, "refreshTrainrunSections");
    spyOn(editorView["autoLayoutService"], "optimizeLayout").and.callFake(() => {
      source.setPosition(source.getPositionX() + 64, source.getPositionY());
      target.setPosition(target.getPositionX() + 64, target.getPositionY());
    });
    editorView.editorKeyEvents.activateMousekeyDownHandler(EditorMode.NetzgrafikEditing);
    document.body.dispatchEvent(new KeyboardEvent("keydown", {code: "KeyL", bubbles: true}));
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0].x).toBe(
      sourcePosition.getX() + 64,
    );
    editorView.editorKeyEvents.deactivateMousekeyDownHandler();
  });

  it("adjusts both corridor segments when their shared node moves", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const [a, b, c] = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    nodeService.changeNodePosition(
      b.getId(),
      a.getPositionX() + 400,
      a.getPositionY() + 200,
      false,
      false,
    );
    nodeService.changeNodePosition(
      c.getId(),
      a.getPositionX() + 800,
      a.getPositionY(),
      false,
      false,
    );
    const [pa, pb, pc] = [a, b, c].map((node) => view["nodeCenter"](node).toPointDto());
    const first = {x: pa.x, y: pb.y};
    const second = {x: pb.x, y: pc.y};
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: a.getId(),
          targetNodeId: b.getId(),
          sourcePosition: pa,
          targetPosition: pb,
          drawNodes: [first],
          manual: true,
        },
        {
          sourceNodeId: b.getId(),
          targetNodeId: c.getId(),
          sourcePosition: pb,
          targetPosition: pc,
          drawNodes: [second],
          manual: true,
        },
      ],
    });
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    view.startNodeDrag();
    nodeService.changeNodePosition(
      b.getId(),
      b.getPositionX() + 40,
      b.getPositionY() + 60,
      false,
      false,
    );
    view.updateMovedNodes();
    const segments = dataService.getTopologyData().corridorSegments;
    expect(segments.find((segment) => segment.sourceNodeId === a.getId()).drawNodes[0]).toEqual(
      jasmine.objectContaining({x: first.x, y: first.y + 60}),
    );
    expect(segments.find((segment) => segment.sourceNodeId === b.getId()).drawNodes[0]).toEqual(
      jasmine.objectContaining({x: second.x + 40, y: second.y}),
    );
    view.endNodeDrag();
  });

  it("removes an automatic corridor only after its last trainrun section is removed", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    dataService.setTopologyData({corridorSegments: []});

    view["updateCorridors"](sections);
    expect(dataService.getTopologyData().corridorSegments.length).toBe(1);
    expect(dataService.getTopologyData().corridorSegments[0].manual).not.toBeTrue();
    view["updateCorridors"]([sections[0]]);
    expect(dataService.getTopologyData().corridorSegments.length).toBe(1);
    view["updateCorridors"]([]);
    expect(dataService.getTopologyData().corridorSegments).toEqual([]);
  });

  it("separates segments at a train end while retaining their separate lifetimes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const shared = section.getTargetNode();
    const other = nodeService
      .getNodes()
      .find(
        (node) => node.getId() !== shared.getId() && node.getId() !== section.getSourceNodeId(),
      );
    const [sourceNodeId, targetNodeId] = [shared.getId(), other.getId()].sort((a, b) => b - a);
    spyOn(shared, "isEndNode").and.returnValue(true);
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId,
          targetNodeId,
          sourcePosition: {x: 100, y: 100},
          targetPosition: {x: 300, y: 100},
          drawNodes: [{x: 200, y: 150}],
          manual: true,
        },
      ],
    });

    const view = editorView.corridorView;
    view["updateCorridors"]([section]);
    expect(view["corridors"].size).toBe(2);
    const segments = dataService.getTopologyData().corridorSegments;
    expect(segments.length).toBe(2);
    expect(segments.filter((segment) => segment.manual)).toHaveSize(1);
    expect(segments.find((segment) => segment.manual).drawNodes).toEqual([
      jasmine.objectContaining({x: 200, y: 150}),
    ]);

    view["updateCorridors"]([]);
    expect(view["corridors"].size).toBe(1);
    expect(dataService.getTopologyData().corridorSegments).toHaveSize(1);
    expect(dataService.getTopologyData().corridorSegments[0].manual).toBeTrue();
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes).toEqual([
      jasmine.objectContaining({x: 200, y: 150}),
    ]);
  });

  it("does not reroute a deleted section still referenced by the open train dialog", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const times = jasmine.createSpyObj<TrainrunSectionTimesService>("times", [
      "setOffset",
      "getOffsetTransformationActive",
    ]);
    const dialog = new TrainrunSectionTabComponent(
      dataService,
      trainrunService,
      trainrunSectionService,
      undefined,
      times,
      undefined,
    );
    dialog.selectedTrainrunSection = section;
    const route = spyOn(section, "routeEdgeAndPlaceText");
    trainrunSectionService.deleteTrainrunSection(section.getId(), false);
    trainrunSectionService.trainrunSectionsUpdated();
    expect(dialog.selectedTrainrunSection).toBeNull();
    expect(route).not.toHaveBeenCalled();
    dialog.ngOnDestroy();
  });

  it("keeps a drawn corridor without duplicating it when trains use the same node pair", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    dataService.setTopologyData({corridorSegments: []});
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    view["previewStartNodeId"] = section.getSourceNodeId();
    view.finishPreviewLine(section.getTargetNode());

    expect(dataService.getTopologyData().corridorSegments.length).toBe(1);
    expect(dataService.getTopologyData().corridorSegments[0].manual).toBeTrue();
    view["updateCorridors"]([]);
    expect(dataService.getTopologyData().corridorSegments.length).toBe(1);
    expect(dataService.getTopologyData().corridorSegments[0].manual).toBeTrue();
  });

  it("preserves an edited automatic segment but removes unedited legacy segments", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    const source = section.getSourceNode();
    const target = section.getTargetNode();
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: {x: source.getPositionX(), y: source.getPositionY()},
          targetPosition: {x: target.getPositionX(), y: target.getPositionY()},
          drawNodes: [],
        },
      ],
    });
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](source.getId(), target.getId());
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    view["insertDrawNode"](corridor, new Vec2D(100, 100));
    view["updateCorridors"]([]);
    expect(dataService.getTopologyData().corridorSegments.length).toBe(1);
    expect(dataService.getTopologyData().corridorSegments[0].manual).toBeTrue();
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes).toEqual([
      jasmine.objectContaining({x: 112, y: 112}),
    ]);

    const planned = {...dataService.getTopologyData().corridorSegments[0]};
    delete planned.manual;
    dataService.setTopologyData({corridorSegments: [planned]});
    view["updateCorridors"]([]);
    expect(dataService.getTopologyData().corridorSegments).toHaveSize(1);

    const legacy = {...dataService.getTopologyData().corridorSegments[0]};
    delete legacy.manual;
    delete legacy.keepWhenUnused;
    delete legacy.visualPath;
    delete legacy.visualTrainrunSectionPaths;
    legacy.drawNodes = legacy.drawNodes.map(
      ({x, y, trainrunSectionIds, shared, retainWhenEmpty}) => ({
        x,
        y,
        trainrunSectionIds,
        shared,
        retainWhenEmpty,
      }),
    );
    dataService.setTopologyData({corridorSegments: [legacy]});
    view["updateCorridors"]([]);
    expect(dataService.getTopologyData().corridorSegments).toEqual([]);
  });

  it("preserves manual origin when splitting a segment and removes it when a node is deleted", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 2);
    view["corridors"].set(corridor.key, corridor);
    view["manualCorridorEdges"].add("0:2");
    view["insertPathNode"](corridor, 0, nodeService.getNodeFromId(1));
    view["persistTopology"]();
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.map((segment) => [
          segment.sourceNodeId,
          segment.targetNodeId,
          segment.manual,
        ]),
    ).toEqual([
      [0, 1, true],
      [1, 2, true],
    ]);

    nodeService.deleteNode(0, false);
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.map((segment) => [
          segment.sourceNodeId,
          segment.targetNodeId,
          segment.manual,
        ]),
    ).toEqual([[1, 2, true]]);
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
    svg.style.setProperty("--COLOR_Edit", "rgb(10, 20, 30)");
    document.body.appendChild(svg);
    editorView.corridorView["handleGroup"] = d3
      .select<SVGSVGElement, undefined>(svg)
      .selectAll<SVGGElement, undefined>("g")
      .data([undefined])
      .join("g");
    editorView.corridorView["renderEndpoints"]([corridor]);
    expect(svg.querySelectorAll("rect.corridor-endpoint-hit-area").length).toBe(0);
    editorView.corridorView["selectedCorridorKey"] = corridor.key;
    editorView.corridorView["renderEndpoints"]([corridor]);
    const pins = editorView.corridorView["handleGroup"]
      .selectAll<
        SVGRectElement,
        {nodeId: number; sourcePointIndex: number; targetPointIndex: number}
      >("rect.corridor-endpoint-hit-area")
      .data();
    expect(pins.map((pin) => [pin.nodeId, pin.sourcePointIndex, pin.targetPointIndex])).toEqual([
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 2],
      [2, 1, 2],
    ]);
    const handles = Array.from(svg.querySelectorAll("rect.corridor-endpoint"));
    expect(handles.length).toBe(4);
    expect(
      handles.every(
        (handle) =>
          Math.max(+handle.getAttribute("width"), +handle.getAttribute("height")) === NODE_PIN_SPAN,
      ),
    ).toBeTrue();
    expect(
      handles.every((handle) => handle.getAttribute("fill") === "var(--COLOR_GRAYEDOUT)"),
    ).toBeTrue();
    expect(getComputedStyle(handles[0]).stroke).toBe("rgb(10, 20, 30)");
    svg.style.setProperty("--COLOR_Edit", "rgb(40, 50, 60)");
    expect(getComputedStyle(handles[0]).stroke).toBe("rgb(40, 50, 60)");
    svg.remove();
  });

  it("sizes endpoint handles to routed lanes, including reversed sections and distinct node sides", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const [first, reversed] = [1, 2].map((id) =>
      trainrunSectionService.getTrainrunSectionFromId(id),
    );
    const source = first.getSourceNode();
    const target = first.getTargetNode();
    const sourcePort = reversed.getSourcePortId();
    const targetPort = reversed.getTargetPortId();
    source.getPort(first.getSourcePortId()).setPositionAlignment(PortAlignment.Right);
    source.getPort(sourcePort).setPositionAlignment(PortAlignment.Right);
    target.getPort(first.getTargetPortId()).setPositionAlignment(PortAlignment.Top);
    target.getPort(targetPort).setPositionAlignment(PortAlignment.Top);
    spyOn(first, "getRoutedPath").and.returnValue([new Vec2D(100, 10), new Vec2D(200, 300)]);
    const reversedPath = spyOn(reversed, "getRoutedPath").and.returnValue([
      new Vec2D(264, 300),
      new Vec2D(100, 74),
    ]);
    spyOn(reversed, "getSourceNodeId").and.returnValue(target.getId());
    spyOn(reversed, "getTargetNodeId").and.returnValue(source.getId());
    spyOn(reversed, "getSourceNode").and.returnValue(target);
    spyOn(reversed, "getTargetNode").and.returnValue(source);
    spyOn(reversed, "getSourcePortId").and.returnValue(targetPort);
    spyOn(reversed, "getTargetPortId").and.returnValue(sourcePort);
    const points = [new Vec2D(100, 10), new Vec2D(200, 300)];
    const view = editorView.corridorView;
    const corridor: Parameters<(typeof view)["renderEndpoints"]>[0][number] = {
      key: "bundle",
      sourceNodeId: source.getId(),
      targetNodeId: target.getId(),
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[1].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [],
      sections: [first, reversed],
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    view["handleGroup"] = d3
      .select<SVGSVGElement, undefined>(svg)
      .selectAll<SVGGElement, undefined>("g")
      .data([undefined])
      .join("g");
    view["selectedCorridorKey"] = corridor.key;
    view["renderEndpoints"]([corridor]);
    const handles = Array.from(svg.querySelectorAll("rect.corridor-endpoint"));
    const hitAreas = Array.from(svg.querySelectorAll("rect.corridor-endpoint-hit-area"));
    expect(
      handles.map((handle) => [+handle.getAttribute("width"), +handle.getAttribute("height")]),
    ).toEqual([
      [10, 74],
      [74, 10],
    ]);
    expect(handles.map((handle) => [+handle.getAttribute("x"), +handle.getAttribute("y")])).toEqual(
      [
        [95, 5],
        [195, 295],
      ],
    );
    expect(
      hitAreas.map((handle) => [+handle.getAttribute("width"), +handle.getAttribute("height")]),
    ).toEqual([
      [24, 88],
      [88, 24],
    ]);

    view["endpointRoutingPorts"].set(`${source.getId()}:${sourcePort}`, {
      getPositionAlignment: () => PortAlignment.Top,
      getPositionIndex: () => 0,
    });
    reversedPath.and.returnValue([new Vec2D(264, 300), new Vec2D(140, 0)]);
    view["renderEndpoints"]([corridor]);
    expect(svg.querySelectorAll("rect.corridor-endpoint").length).toBe(3);
    expect(
      view["getCorridorEndpointGeometries"](corridor, 0, 1, source.getId()).map(
        (geometry) => geometry.alignment,
      ),
    ).toEqual([PortAlignment.Top, PortAlignment.Right]);
  });

  it("keeps handles in place, restores the corridor on return, and snaps inside a node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(trainrunSectionService, "getTrainrunSections").and.returnValue([]);
    const nodes = [
      nodeService.getNodeFromId(0),
      nodeService.getNodeFromId(1),
      nodeService.addNodeWithPosition(1600, 1000, "C", "C", [], false),
    ];
    const points = nodes
      .slice(0, 2)
      .map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    const view = editorView.corridorView;
    const corridor: Parameters<(typeof view)["renderEndpoints"]>[0][number] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[1].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [],
      sections: [],
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    view["handleGroup"] = d3
      .select<SVGSVGElement, undefined>(svg)
      .selectAll<SVGGElement, undefined>("g")
      .data([undefined])
      .join("g");
    view["corridors"].set(corridor.key, corridor);
    view["selectedCorridorKey"] = corridor.key;
    d3.select(svg).append("g").attr("class", "preview_line_root");
    view["renderCorridors"] = () => view["renderEndpoints"]([corridor]);
    spyOn(D3Utils, "updateTrainrunSectionPreviewLine");
    const containingNode = jasmine
      .createSpy<(typeof view)["findNodeContainingPosition"]>()
      .and.returnValue(null);
    const findNode = jasmine
      .createSpy<(typeof view)["findNearestNode"]>()
      .and.returnValue(nodes[2]);
    const reattach = jasmine.createSpy<(typeof view)["reattachSegment"]>();
    view["findNodeContainingPosition"] = containingNode;
    view["findNearestNode"] = findNode;
    view["reattachSegment"] = reattach;
    view["renderEndpoints"]([corridor]);
    const hit = svg.querySelector<SVGRectElement>("rect.corridor-endpoint-hit-area");
    const pin = svg.querySelector<SVGRectElement>("rect.corridor-endpoint");
    const originalX = +pin.getAttribute("x");
    const originalY = +pin.getAttribute("y");
    const bounds = hit.getBoundingClientRect();
    const startX = bounds.left + bounds.width / 2;
    const startY = bounds.bottom - 8;
    hit.dispatchEvent(
      new MouseEvent("mousedown", {bubbles: true, view: window, clientX: startX, clientY: startY}),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {bubbles: true, view: window, clientX: startX, clientY: startY}),
    );
    expect(reattach).not.toHaveBeenCalled();
    expect(findNode).not.toHaveBeenCalled();
    hit.dispatchEvent(
      new MouseEvent("mousedown", {bubbles: true, view: window, clientX: startX, clientY: startY}),
    );
    expect(view["isDraggedCorridorSegment"](corridor, "0:1:0")).toBeFalse();
    expect(svg.querySelector("path.preview_line").getAttribute("display")).toBe("none");
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        view: window,
        clientX: startX + 30,
        clientY: startY + 10,
      }),
    );
    expect(view["isDraggedCorridorSegment"](corridor, "0:1:0")).toBeTrue();
    expect(view["isDraggedCorridorSegment"](corridor, "1:2:0")).toBeFalse();
    expect(svg.querySelector("path.preview_line").hasAttribute("display")).toBeFalse();
    expect(+pin.getAttribute("x")).toBe(originalX);
    expect(+pin.getAttribute("y")).toBe(originalY);
    containingNode.and.returnValue(nodes[0]);
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        view: window,
        clientX: startX,
        clientY: startY,
      }),
    );
    expect(view["isDraggedCorridorSegment"](corridor, "0:1:0")).toBeFalse();
    expect(svg.querySelector("path.preview_line").getAttribute("display")).toBe("none");
    containingNode.and.returnValue(nodes[2]);
    const mouseup = new MouseEvent("mouseup", {
      bubbles: true,
      view: window,
      clientX: startX + 30,
      clientY: startY + 10,
    });
    const expectedPointer = d3.pointer(mouseup, view["handleGroup"].node());
    window.dispatchEvent(mouseup);
    const pointer = containingNode.calls.mostRecent().args[0];
    expect(pointer.getX()).toBeCloseTo(expectedPointer[0]);
    expect(pointer.getY()).toBeCloseTo(expectedPointer[1]);
    expect(findNode).not.toHaveBeenCalled();
    expect(reattach.calls.mostRecent().args[2]).toBe(nodes[2]);
    expect(svg.querySelector("path.preview_line")).toBeNull();
    containingNode.and.returnValue(null);
    findNode.and.returnValue(null);
    hit.dispatchEvent(
      new MouseEvent("mousedown", {bubbles: true, view: window, clientX: startX, clientY: startY}),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        view: window,
        clientX: startX + 1,
        clientY: startY,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        view: window,
        clientX: startX + 1,
        clientY: startY,
      }),
    );
    expect(reattach.calls.mostRecent().args[2]).toBe(nodes[0]);
    svg.remove();
  });

  it("shows endpoint and hexagon handles for a selected empty corridor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(trainrunSectionService, "getTrainrunSections").and.returnValue([]);
    const view = editorView.corridorView;
    const nodes = [0, 2, 3].map((id) => nodeService.getNodeFromId(id));
    const position = (id: number) => ({
      x: nodes[id].getPositionX(),
      y: nodes[id].getPositionY(),
    });
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 2,
          targetNodeId: 0,
          sourcePosition: position(1),
          targetPosition: position(0),
          drawNodes: [],
          manual: true,
        },
        {
          sourceNodeId: 0,
          targetNodeId: 3,
          sourcePosition: position(0),
          targetPosition: position(2),
          drawNodes: [],
          manual: true,
        },
      ],
    });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setBackgroundGroup(root.append("g"));
    view.setInteractionGroup(root.append("g"));
    view.setHandleGroup(root.append("g"));
    view.setTrackControlGroup(root.append("g"));
    editorView.transitionsView.setGroup(root.append("g"));
    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    const corridor = view["findCorridorForEdge"](0, 2);
    view["selectedCorridorKey"] = corridor.key;

    view["renderCorridors"]();

    expect(svg.querySelectorAll(".corridor-endpoint-hit-area").length).toBeGreaterThan(0);
    expect(svg.querySelector(".corridor-transition-pin-hit-area")).not.toBeNull();
    svg.remove();
  });

  it("uses routed links rather than straight diagonal bands for an empty corridor with draw nodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 3);
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(3);
    const sourceCenter = new Vec2D(
      source.getPositionX() + source.getNodeWidth() / 2,
      source.getPositionY() + source.getNodeHeight() / 2,
    );
    const targetCenter = new Vec2D(
      target.getPositionX() + target.getNodeWidth() / 2,
      target.getPositionY() + target.getNodeHeight() / 2,
    );
    corridor.pathNodeIds = [null];
    corridor.points = [
      sourceCenter,
      new Vec2D((sourceCenter.getX() + targetCenter.getX()) / 2, sourceCenter.getY() + 100),
      targetCenter,
    ];
    corridor.sections = [];

    const bands = view["getCorridorBandSegments"](corridor);

    expect(bands.length).toBe(2);
    expect(bands.every((band) => band.points.length > 2)).toBeTrue();
    expect(bands.every((band) => band.routes[0] === band.points)).toBeTrue();
    expect(bands[0].points[0]).not.toEqual(sourceCenter);
    expect(bands[1].points.at(-1)).not.toEqual(targetCenter);
  });

  it("reattaches a newly drawn empty corridor without changing trains", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    view["previewStartNodeId"] = 0;
    view.finishPreviewLine(nodeService.getNodeFromId(2));
    const corridor = view["findCorridorForEdge"](0, 2);
    const beforeSections = structuredClone(trainrunSectionService.getDtos());
    view["findNodeContainingPosition"] = () => nodeService.getNodeFromId(3);
    const endpoint: Parameters<(typeof view)["finishEndpointDrag"]>[1] = {
      key: "pin",
      corridorKey: corridor.key,
      side: "target",
      nodeId: 2,
      sourcePointIndex: 0,
      targetPointIndex: 1,
      position: corridor.points[1],
      width: 10,
      height: 32,
    };
    const event = {x: 100, y: 100} as Parameters<(typeof view)["finishEndpointDrag"]>[0];

    view["finishEndpointDrag"](event, endpoint);

    expect(view["findCorridorForEdge"](0, 2)).toBeNull();
    expect(view["findCorridorForEdge"](0, 3)).not.toBeNull();
    expect(trainrunSectionService.getDtos()).toEqual(beforeSections);
  });

  it("refuses endpoint reattachment when the source or destination has trains", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const warning = spyOn(logService, "warn");
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    view["currentTrainrunSections"] = [];
    const reconnect = jasmine.createSpy<(typeof view)["reattachSegment"]>();
    view["reattachSegment"] = reconnect;
    view["findNodeContainingPosition"] = () => nodeService.getNodeFromId(1);
    const event = {x: 100, y: 100} as Parameters<(typeof view)["finishEndpointDrag"]>[0];

    for (const targetNodeId of [1, 2]) {
      const corridor = view["createCorridor"](0, targetNodeId);
      view["corridors"].set(corridor.key, corridor);
      view["finishEndpointDrag"](event, {
        key: "pin",
        corridorKey: corridor.key,
        side: "target",
        nodeId: targetNodeId,
        sourcePointIndex: 0,
        targetPointIndex: 1,
        position: corridor.points[1],
        width: 10,
        height: 32,
      });
      expect(warning).toHaveBeenCalledWith(jasmine.stringMatching("used by trains"));
    }
    expect(reconnect).not.toHaveBeenCalled();
  });

  it("preserves both free corridors when an endpoint is dropped on an existing connection", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const warning = spyOn(logService, "warn");
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    const first = nodeService.addNodeWithPosition(1200, 800, "A", "A", [], false);
    const second = nodeService.addNodeWithPosition(1500, 800, "B", "B", [], false);
    const third = nodeService.addNodeWithPosition(1500, 1000, "C", "C", [], false);
    const segment = (
      target: typeof second,
      x: number,
    ): CorridorSegmentTopologyDto["corridorSegments"][number] => ({
      sourceNodeId: first.getId(),
      targetNodeId: target.getId(),
      sourcePosition: {x: 1200, y: 800},
      targetPosition: {x: 1500, y: x},
      drawNodes: [{x: 1350, y: x}],
      manual: true,
    });
    dataService.setTopologyData({corridorSegments: [segment(second, 800), segment(third, 1000)]});
    const before = structuredClone(dataService.getTopologyData());
    const corridor = view["createCorridor"](first.getId(), second.getId());
    view["corridors"].set(corridor.key, corridor);
    view["findNodeContainingPosition"] = () => third;
    const reconnect = jasmine.createSpy<(typeof view)["reattachSegment"]>();
    view["reattachSegment"] = reconnect;

    view["finishEndpointDrag"](
      {x: 1500, y: 1000} as Parameters<(typeof view)["finishEndpointDrag"]>[0],
      {
        key: "pin",
        corridorKey: corridor.key,
        side: "target",
        nodeId: second.getId(),
        sourcePointIndex: 0,
        targetPointIndex: 1,
        position: corridor.points[1],
        width: 10,
        height: 32,
      },
    );

    expect(reconnect).not.toHaveBeenCalled();
    expect(dataService.getTopologyData()).toEqual(before);
    expect(warning).toHaveBeenCalledWith(jasmine.stringMatching("already exists"));
  });

  it("restores a dragged intermediate point when its new connection already exists", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const warning = spyOn(logService, "warn");
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    const nodes = [
      nodeService.addNodeWithPosition(1200, 800, "A", "A", [], false),
      nodeService.addNodeWithPosition(1500, 800, "B", "B", [], false),
      nodeService.addNodeWithPosition(1800, 800, "C", "C", [], false),
      nodeService.addNodeWithPosition(1500, 1100, "D", "D", [], false),
    ];
    const segment = (source: number, target: number) => ({
      sourceNodeId: nodes[source].getId(),
      targetNodeId: nodes[target].getId(),
      sourcePosition: {x: nodes[source].getPositionX(), y: nodes[source].getPositionY()},
      targetPosition: {x: nodes[target].getPositionX(), y: nodes[target].getPositionY()},
      drawNodes: [{x: 1350, y: 950}],
      manual: true,
    });
    dataService.setTopologyData({corridorSegments: [segment(0, 1), segment(1, 2), segment(0, 3)]});
    const before = structuredClone(dataService.getTopologyData());
    const corridor = view["createCorridor"](nodes[0].getId(), nodes[2].getId());
    const original = new Vec2D(nodes[1].getPositionX(), nodes[1].getPositionY());
    corridor.points = [corridor.points[0], original.copy(), corridor.points[1]];
    corridor.pathNodeIds = [nodes[1].getId()];
    view["corridors"].set(corridor.key, corridor);
    view["activeHandleDragStartPosition"] = original.copy();
    corridor.points[1].setData(nodes[3].getPositionX(), nodes[3].getPositionY());
    view["findNodeContainingPosition"] = () => nodes[3];

    view["finishTransitionPinDrag"](
      {x: 1500, y: 1100} as Parameters<(typeof view)["finishTransitionPinDrag"]>[0],
      {
        key: "pin",
        corridorKey: corridor.key,
        nodeId: nodes[1].getId(),
        pointIndex: 1,
        position: original,
        angle: 0,
      },
    );

    expect(corridor.points[1]).toEqual(original);
    expect(dataService.getTopologyData()).toEqual(before);
    expect(warning).toHaveBeenCalledWith(jasmine.stringMatching("already exists"));
  });

  it("deletes the selected corridor before a hovered DrawNode, and otherwise deletes hovered DrawNodes", () => {
    const view = editorView.corridorView;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const deleteCorridor = jasmine.createSpy("deleteSelectedCorridor");
    const deleteDrawNode = jasmine.createSpy("deleteDrawNode");
    view["deleteSelectedCorridor"] = deleteCorridor;
    view["deleteDrawNode"] = deleteDrawNode;
    view["selectedCorridorKey"] = "0:1";
    view.setActive(true);
    view["hoveredDrawNodeKey"] = "0:1:1";

    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
    expect(deleteCorridor).toHaveBeenCalledTimes(1);
    expect(deleteDrawNode).not.toHaveBeenCalled();

    view["selectedCorridorKey"] = null;
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
    expect(deleteDrawNode).toHaveBeenCalledOnceWith("0:1:1");
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("deselects a DrawNode with Escape and deletes the selected point with Delete", () => {
    const view = editorView.corridorView;
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(true);
    spyOn(editorView, "refreshAfterCorridorChange");
    const points = [new Vec2D(0, 0), new Vec2D(50, 20), new Vec2D(100, 0)];
    const corridor: Parameters<(typeof view)["removeDrawNode"]>[0] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[2].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [null],
      sections: [],
    };
    view["corridors"].set(corridor.key, corridor);
    view["persistTopology"] = () => {};
    view["renderCorridors"] = () => {};
    view.setActive(true);
    view["selectedCorridorKey"] = corridor.key;
    view["selectedDrawNodeKey"] = "0:1:1";

    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
    expect(view["selectedDrawNodeKey"]).toBeNull();
    expect(view["selectedCorridorKey"]).toBe(corridor.key);
    expect(corridor.pathNodeIds).toEqual([null]);

    view["selectedDrawNodeKey"] = "0:1:1";
    view["hoveredDrawNodeKey"] = null;
    writable.and.returnValue(false);
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
    expect(corridor.pathNodeIds).toEqual([null]);
    writable.and.returnValue(true);
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
    expect(corridor.pathNodeIds).toEqual([]);
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("visually distinguishes the selected DrawNode from the rest of its corridor", () => {
    const view = editorView.corridorView;
    const points = [new Vec2D(0, 0), new Vec2D(50, 20), new Vec2D(100, 20), new Vec2D(150, 0)];
    view["corridors"].set("0:1", {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[3].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [null, null],
      sections: [],
    });
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view.setActive(true);
    view["selectedCorridorKey"] = "0:1";
    view["renderDrawNodes"]();

    const drawNodes = svg.querySelectorAll("g.corridor-drawnode");
    expect(drawNodes[0].classList.contains("corridor-selected")).toBeTrue();
    expect(drawNodes[1].classList.contains("corridor-selected")).toBeTrue();
    expect(drawNodes[0].classList.contains("point-selected")).toBeFalse();
    drawNodes[0].dispatchEvent(new MouseEvent("click", {bubbles: true}));
    expect(drawNodes[0].classList.contains("point-selected")).toBeTrue();
    expect(drawNodes[1].classList.contains("point-selected")).toBeFalse();
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
    expect(svg.querySelector("g.corridor-drawnode.point-selected")).toBeNull();
    expect(drawNodes[0].classList.contains("corridor-selected")).toBeTrue();
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("temporarily disables the DrawNode and corridor-only filters", () => {
    filterService.setFilterDrawNodes(true);
    filterService.setCorridorOnly(true);

    expect(editorView.areDrawNodesHidden()).toBeTrue();
    expect(editorView.isCorridorOnly()).toBeTrue();

    filterService.toggleTemporaryDisableFilteringOfItemsInView();

    expect(editorView.areDrawNodesHidden()).toBeFalse();
    expect(editorView.isCorridorOnly()).toBeFalse();

    filterService.toggleTemporaryDisableFilteringOfItemsInView();

    expect(editorView.areDrawNodesHidden()).toBeTrue();
    expect(editorView.isCorridorOnly()).toBeTrue();
  });

  it("supports copy shortcuts in corridor mode and switches select-all to multi-selection", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const copy = spyOn(copyService, "copyCurrentVisibleNetzgrafik").and.callThrough();
    const paste = spyOn(copyService, "insertCopiedNetzgrafik");
    let mode = EditorMode.CorridorEditing;
    spyOn(uiInteractionService, "getEditorMode").and.callFake(() => mode);
    spyOn(uiInteractionService, "setEditorMode").and.callFake((nextMode) => (mode = nextMode));
    view.setActive(true);

    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyC", ctrlKey: true, bubbles: true}),
    );
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyV", ctrlKey: true, bubbles: true}),
    );
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {code: "KeyA", ctrlKey: true, bubbles: true}),
    );

    expect(copy).toHaveBeenCalledTimes(1);
    expect(paste).toHaveBeenCalledTimes(1);
    expect(uiInteractionService.getEditorMode()).toBe(EditorMode.MultiNodeMoving);
    expect(nodeService.getNodes().every((node) => node.selected())).toBeTrue();
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("deletes successive hovered DrawNodes without selecting their corridor", () => {
    const view = editorView.corridorView;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "refreshAfterCorridorChange");
    const points = [new Vec2D(0, 0), new Vec2D(50, 20), new Vec2D(100, 20), new Vec2D(150, 0)];
    const corridor: Parameters<(typeof view)["removeDrawNode"]>[0] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[3].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [null, null],
      sections: [],
    };
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    view["corridors"].set(corridor.key, corridor);
    view["persistTopology"] = () => {};
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view.setActive(true);
    view["renderDrawNodes"]();

    for (let remaining = 1; remaining >= 0; remaining--) {
      const drawNode = svgElement.querySelector("g.corridor-drawnode");
      drawNode.dispatchEvent(new MouseEvent("mouseenter"));
      expect(drawNode.classList.contains("hover")).toBeTrue();
      document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
      expect(corridor.pathNodeIds.length).toBe(remaining);
    }

    window.removeEventListener("keydown", view["onKeyDown"], true);
    svgElement.remove();
  });

  it("shows trainless DrawNodes in both editor and corridor mode", () => {
    const view = editorView.corridorView;
    const points = [new Vec2D(0, 0), new Vec2D(50, 20), new Vec2D(100, 0)];
    view["corridors"].set("0:1", {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[2].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [null],
      sections: [],
    });
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view["renderDrawNodes"]();
    expect(svg.querySelector("g.corridor-drawnode")).not.toBeNull();
    view.setActive(true);
    view["renderDrawNodes"]();
    expect(svg.querySelector("g.corridor-drawnode")).not.toBeNull();
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("routes only assigned sections and keeps the remaining DrawNodes when a section is detached", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setHandleGroup(root.append("g"));
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const first = new Vec2D(500, 300);
    const second = new Vec2D(700, 500);
    corridor.points.splice(1, 0, first, second);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeMembership"].set(first, {shared: false, trainrunSectionIds: [1]});
    view["drawNodeMembership"].set(second, {shared: true, trainrunSectionIds: [1, 2]});
    view["findNodeContainingPosition"] = () => null;
    spyOn(editorView, "refreshAfterCorridorChange");

    view["applyCorridorRoutes"]();
    expect(
      view["trainrunDisplayPaths"].get(1).filter((path) => path.kind === "transition").length,
    ).toBe(2);
    expect(
      view["trainrunDisplayPaths"].get(2).filter((path) => path.kind === "transition").length,
    ).toBe(1);
    const band = view["getCorridorBandSegments"](corridor);
    expect(band).toHaveSize(1);
    expect(band[0].routes).toContain(sections[0].getRoutedPath());
    expect(band[0].routes).toContain(sections[1].getRoutedPath());

    view.beginSectionDrawNodeDrag(sections[0], second.copy());
    expect(view["sectionDrawNodeDrag"].origin).toBeNull();
    view.endSectionDrawNodeDrag(second.copy());
    view.beginSectionDrawNodeDrag(sections[0], second.copy(), second);
    view.endSectionDrawNodeDrag(new Vec2D(900, 600));
    expect(view["getDrawNodeMembership"](second).trainrunSectionIds).toEqual([2]);
    expect(corridor.points).toContain(first);
    expect(corridor.points).toContain(second);

    view.beginSectionDrawNodeDrag(sections[0], first.copy(), first);
    view.endSectionDrawNodeDrag(new Vec2D(900, 600));
    expect(corridor.points).not.toContain(first);
    expect(corridor.points).toContain(second);
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.flatMap((segment) => segment.drawNodes)
        .find((point) => point.x === second.getX())?.trainrunSectionIds,
    ).toEqual([2]);
    view.beginSectionDrawNodeDrag(sections[1], second.copy(), second);
    view.endSectionDrawNodeDrag(new Vec2D(900, 600));
    expect(corridor.points).toContain(second);
    expect(view["getDrawNodeMembership"](second).trainrunSectionIds).toEqual([]);
  });

  it("deletes a shared DrawNode for visible and filtered trains and supports undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {shared: true, trainrunSectionIds: [1, 2]});
    view["persistTopology"]();
    dataService.getNetzgrafikDto();
    const before = structuredClone(dataService.getTopologyData());
    spyOn(editorView, "filterTrainrunsection").and.callFake((section) => section.getId() === 1);
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() =>
      undoService.recordCurrentVersion(),
    );
    undoService.recordCurrentVersion();

    view["removeDrawNode"](corridor, 1);
    expect(corridor.points).not.toContain(point);
    expect(
      dataService.getTopologyData().corridorSegments.flatMap((segment) => segment.drawNodes),
    ).not.toContain(jasmine.objectContaining({x: 500, y: 300}));
    undoService.undo();
    const sortSegments = (topology: CorridorSegmentTopologyDto) =>
      topology.corridorSegments.sort(
        (a, b) => a.sourceNodeId - b.sourceNodeId || a.targetNodeId - b.targetNodeId,
      );
    expect(sortSegments(structuredClone(dataService.getTopologyData()))).toEqual(
      sortSegments(before),
    );
  });

  it("confirms removal of a shared point used by filtered trains without deleting train sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {trainrunSectionIds: [1, 2], shared: true});
    view["persistTopology"]();
    const before = structuredClone(dataService.getTopologyData());
    const sectionIds = trainrunSectionService
      .getTrainrunSections()
      .map((section) => section.getId());
    spyOn(editorView, "filterTrainrunsection").and.callFake((section) => section.getId() === 1);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "refreshAfterCorridorChange");
    view["renderCorridors"] = () => {};
    const dialog = spyOn(uiInteractionService, "showConfirmationDiagramDialog").and.callFake(
      (parameter) => parameter.dialogFeedback,
    );

    view["deleteDrawNode"](`${corridor.key}:1`);
    const rejected = dialog.calls.mostRecent().args[0];
    expect(rejected.dialogContent).toContain("1 filtered");
    expect(corridor.points).toContain(point);
    rejected.subject.next(false);
    expect(dataService.getTopologyData()).toEqual(before);
    expect(corridor.points).toContain(point);

    view["deleteDrawNode"](`${corridor.key}:1`);
    dialog.calls.mostRecent().args[0].subject.next(true);
    expect(corridor.points).not.toContain(point);
    expect(trainrunSectionService.getTrainrunSections().map((section) => section.getId())).toEqual(
      sectionIds,
    );
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.map((segment) => [
          segment.sourceNodeId,
          segment.targetNodeId,
          segment.resourceId,
        ]),
    ).toEqual(
      before.corridorSegments.map((segment) => [
        segment.sourceNodeId,
        segment.targetNodeId,
        segment.resourceId,
      ]),
    );
  });

  it("moves a selected form point with arrow keys and pointer buttons without changing its section", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(0);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {trainrunSectionIds: [section.getId()]});
    const endpoints = [section.getSourceNodeId(), section.getTargetNodeId()];
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "refreshAfterCorridorChange");
    editorView.editorMode = EditorMode.CorridorEditing;
    view["active"] = true;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view.setDrawNodePinGroup(root.append("g"));
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view["renderDrawNodes"]();
    const drawNode = svg.querySelector<SVGGElement>(".corridor-drawnode");
    try {
      drawNode.focus();
      expect(drawNode.getAttribute("aria-label")).toContain("Trains affected: 1");
      drawNode.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
      drawNode.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
      expect(point.getX()).toBe(532);
      const down = svg.querySelector<SVGGElement>('[aria-label="Move form point down"]');
      expect(down).not.toBeNull();
      down.dispatchEvent(new MouseEvent("click", {bubbles: true}));
      expect(point.getY()).toBe(332);
      down.focus();
      down.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
      expect(point.getY()).toBe(364);
      expect(document.activeElement.getAttribute("aria-label")).toBe("Move form point down");
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown", {key: " ", bubbles: true}));
      expect(point.getY()).toBe(396);
      expect(document.activeElement.getAttribute("aria-label")).toBe("Move form point down");
      expect([section.getSourceNodeId(), section.getTargetNodeId()]).toEqual(endpoints);
      expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([section.getId()]);
    } finally {
      svg.remove();
    }
  });

  it("shows DrawNodes used only by filtered trains as well as empty planned points", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const hidden = new Vec2D(500, 300);
    const empty = new Vec2D(600, 300);
    corridor.points.splice(1, 0, hidden, empty);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeMembership"].set(hidden, {trainrunSectionIds: [1]});
    view["drawNodeMembership"].set(empty, {trainrunSectionIds: [], retainWhenEmpty: true});
    const filter = spyOn(editorView, "filterTrainrunsection").and.returnValue(false);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view["active"] = true;
    view["renderDrawNodes"]();
    const rendered = svg.querySelectorAll<SVGGElement>("g.corridor-drawnode");
    expect(rendered.length).toBe(2);
    expect(rendered[0].getAttribute("data-drawnode-key")).toBe(`${corridor.key}:1`);
    expect(rendered[1].getAttribute("data-drawnode-key")).toBe(`${corridor.key}:2`);
    const warnings = svg.querySelectorAll<SVGTextElement>(".corridor-drawnode-filter-warning");
    expect(warnings[0].textContent).toBe("");
    expect(warnings[0].style.display).toBe("none");
    const firstDrawNode = d3
      .select<SVGGElement, Parameters<(typeof view)["setDrawNodeHover"]>[0]>(rendered[0])
      .datum();
    view["setDrawNodeHover"](firstDrawNode);
    expect(warnings[0].textContent).toBe(
      "Move · trains: 1 · filtered: 1Remove point · trains: 1 · filtered: 1",
    );
    expect(warnings[0].style.display).not.toBe("none");
    expect(warnings[1].textContent).toBe("");
    filter.and.returnValue(true);
    view["renderDrawNodes"]();
    expect(warnings[0].textContent).toBe(
      "Move · trains: 1 · filtered: 0Remove point · trains: 1 · filtered: 0",
    );
    expect(warnings[0].style.display).toBe("none");
  });

  it("distinguishes hidden trains affected by moving a selected segment from deleting one point", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const points = [new Vec2D(500, 300), new Vec2D(600, 300)];
    corridor.points.splice(1, 0, ...points);
    corridor.pathNodeIds.splice(0, 0, null, null);
    points.forEach((point, index) =>
      view["drawNodeMembership"].set(point, {trainrunSectionIds: [sections[index].getId()]}),
    );
    spyOn(editorView, "filterTrainrunsection").and.returnValue(false);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view["active"] = true;
    view["selectedCorridorKey"] = corridor.key;
    view["selectedDrawNodeKey"] = `${corridor.key}:1`;
    view["renderDrawNodes"]();
    const count = new Set(sections.map((section) => section.getTrainrunId())).size;
    expect(svg.querySelector(".corridor-drawnode-filter-warning").textContent).toBe(
      `Move · trains: ${count} · filtered: ${count}Remove point · trains: 1 · filtered: 1`,
    );
  });

  it("warns before editing a corridor containing filtered trains", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const filter = spyOn(editorView, "filterTrainrunsection").and.returnValue(false);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const warning = spyOn(editorView.controller, "showWarning");
    view["warnAboutFilteredCorridorTrains"](corridor);
    expect(warning).toHaveBeenCalledOnceWith(
      "Editing this corridor can also change the display of filtered trains.",
    );
    filter.and.returnValue(true);
    view["warnAboutFilteredCorridorTrains"](corridor);
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("counts hidden trains only on the DrawNode's own segment when membership is implicit", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 2, new Vec2D(0, 0), new Vec2D(300, 0));
    const point = new Vec2D(50, 0);
    corridor.points.splice(1, 0, point, new Vec2D(150, 0));
    corridor.pathNodeIds.splice(0, 0, null, 1);
    corridor.sections = [0, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    view["corridors"].set(corridor.key, corridor);
    const filter = spyOn(editorView, "filterTrainrunsection").and.callFake(
      (section) => section.getId() === 0,
    );
    const drawNode = {
      key: `${corridor.key}:1`,
      corridorKey: corridor.key,
      index: 1,
      position: point,
      width: 20,
      height: 20,
    };
    expect(view["drawNodeTrainCounts"](drawNode)).toEqual({
      move: {total: 1, hidden: 0},
      remove: {total: 1, hidden: 0},
    });
    filter.and.returnValue(false);
    expect(view["drawNodeTrainCounts"](drawNode)).toEqual({
      move: {total: 1, hidden: 1},
      remove: {total: 1, hidden: 1},
    });
  });

  it("moves a shared DrawNode for visible and filtered trains", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {shared: true, trainrunSectionIds: [1, 2]});
    spyOn(editorView, "filterTrainrunsection").and.callFake((section) => section.getId() === 1);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const warning = spyOn(editorView.controller, "showWarning");
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view["active"] = true;
    view["renderDrawNodes"]();
    const bounds = svg.getBoundingClientRect();
    const x = bounds.left + point.getX();
    const y = bounds.top + point.getY();
    svg.querySelector("g.corridor-drawnode").dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        button: 0,
        clientX: x,
        clientY: y,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        buttons: 1,
        clientX: x + 96,
        clientY: y + 96,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        button: 0,
        clientX: x + 96,
        clientY: y + 96,
        view: window,
      }),
    );
    expect(warning).not.toHaveBeenCalled();
    expect(point.toPointDto()).not.toEqual({x: 500, y: 300});
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([1, 2]);
    svg.remove();
  });

  it("removes unreferenced points regardless of their origin", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const persistent = new Vec2D(500, 300);
    const transient = new Vec2D(700, 500);
    corridor.points.splice(1, 0, persistent, transient);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeMembership"].set(persistent, {
      shared: false,
      retainWhenEmpty: true,
      trainrunSectionIds: [section.getId()],
    });
    view["drawNodeMembership"].set(transient, {
      shared: false,
      retainWhenEmpty: false,
      trainrunSectionIds: [section.getId()],
    });
    view["persistTopology"]();
    const saved = structuredClone(dataService.getNetzgrafikDto());
    dataService.loadNetzgrafikDto(saved);
    const reloadedSection = trainrunSectionService.getTrainrunSectionFromId(section.getId());
    view["currentTrainrunSections"] = [reloadedSection];
    view["updateCorridors"]([reloadedSection]);
    const restored = view["findCorridorForEdge"](
      reloadedSection.getSourceNodeId(),
      reloadedSection.getTargetNodeId(),
    );
    const [restoredPersistent, restoredTransient] = restored.points.slice(1, -1);
    view["findNodeContainingPosition"] = () => null;
    spyOn(editorView, "refreshAfterCorridorChange");

    view.beginSectionDrawNodeDrag(reloadedSection, restoredPersistent.copy(), restoredPersistent);
    view.endSectionDrawNodeDrag(new Vec2D(900, 600));
    view.beginSectionDrawNodeDrag(reloadedSection, restoredTransient.copy(), restoredTransient);
    view.endSectionDrawNodeDrag(new Vec2D(900, 600));
    expect(restored.points).not.toContain(restoredPersistent);
    expect(restored.points).not.toContain(restoredTransient);
  });

  it("uses shared DrawNodes in reverse order for a section travelling in the opposite direction", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const first = new Vec2D(500, 300);
    const second = new Vec2D(700, 500);
    corridor.points.splice(1, 0, first, second);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeMembership"].set(first, {trainrunSectionIds: [1, 2]});
    view["drawNodeMembership"].set(second, {trainrunSectionIds: [1, 2]});
    spyOn(sections[1], "getSourceNodeId").and.returnValue(sections[0].getTargetNodeId());
    spyOn(sections[1], "getTargetNodeId").and.returnValue(sections[0].getSourceNodeId());
    const indices = new Map([
      [corridor.sourceNodeId, 0],
      [corridor.targetNodeId, corridor.points.length - 1],
    ]);
    const layouts = view["createDrawNodeLayouts"](corridor, indices);
    const forward = view["getSectionVirtualWaypoints"](corridor, sections[0], indices, layouts);
    const reverse = view["getSectionVirtualWaypoints"](corridor, sections[1], indices, layouts);
    expect(reverse.map((entry) => entry.pointIndex)).toEqual(
      forward.map((entry) => entry.pointIndex).reverse(),
    );
    expect(reverse).toHaveSize(2);
  });

  ([false, true] as const).forEach((reverse) => {
    it(`preserves lane order around unrelated DrawNodes with ${reverse ? "opposite" : "matching"} directions`, () => {
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const sections = [1, 2, 4].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
      const view = editorView.corridorView;
      view["updateCorridors"](sections);
      const corridor = view["findCorridorForEdge"](
        sections[0].getSourceNodeId(),
        sections[0].getTargetNodeId(),
      );
      corridor.points[0].setData(0, 0);
      corridor.points[corridor.points.length - 1].setData(400, 176);
      const first = new Vec2D(0, 160);
      const unrelated = new Vec2D(64, 96);
      const second = new Vec2D(160, 176);
      corridor.points.splice(1, 0, first, unrelated, second);
      corridor.pathNodeIds.splice(0, 0, null, null, null);
      view["drawNodeMembership"].set(first, {trainrunSectionIds: [1, 2]});
      view["drawNodeMembership"].set(unrelated, {trainrunSectionIds: [4]});
      view["drawNodeMembership"].set(second, {trainrunSectionIds: [1, 2]});
      if (reverse) {
        spyOn(sections[1], "getSourceNodeId").and.returnValue(sections[0].getTargetNodeId());
        spyOn(sections[1], "getTargetNodeId").and.returnValue(sections[0].getSourceNodeId());
      }
      const indices = new Map([
        [corridor.sourceNodeId, 0],
        [corridor.targetNodeId, corridor.points.length - 1],
      ]);
      const layouts = view["createDrawNodeLayouts"](corridor, indices);
      const firstPorts = layouts.get(1).portIndicesBySectionId;
      const secondPorts = layouts.get(3).portIndicesBySectionId;
      const firstSecond = firstPorts.get(2);
      const secondSecond = secondPorts.get(2);
      expect(
        Math.sign(
          firstPorts.get(1).outgoingPortIndex -
            (reverse ? firstSecond.incomingPortIndex : firstSecond.outgoingPortIndex),
        ),
      ).toBe(
        Math.sign(
          secondPorts.get(1).incomingPortIndex -
            (reverse ? secondSecond.outgoingPortIndex : secondSecond.incomingPortIndex),
        ),
      );
      const paths = sections.slice(0, 2).map((section) => {
        const waypoints = view["getSectionVirtualWaypoints"](corridor, section, indices, layouts);
        return CorridorRouter.routeSection(
          section,
          waypoints.map((entry) => entry.waypoint),
          false,
        ).linkPaths[1];
      });
      const cross = (a: Vec2D, b: Vec2D, c: Vec2D) =>
        (b.getX() - a.getX()) * (c.getY() - a.getY()) -
        (b.getY() - a.getY()) * (c.getX() - a.getX());
      const crossing = paths[0].slice(1).some((end, index) =>
        paths[1].slice(1).some((otherEnd, otherIndex) => {
          const start = paths[0][index];
          const otherStart = paths[1][otherIndex];
          return (
            cross(start, end, otherStart) * cross(start, end, otherEnd) < 0 &&
            cross(otherStart, otherEnd, start) * cross(otherStart, otherEnd, end) < 0
          );
        }),
      );
      expect(crossing).toBeFalse();
    });
  });

  it("previews joining and leaving an existing DrawNode while dragging a train", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const target = new Vec2D(700, 500);
    corridor.points.splice(1, 0, target);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(target, {shared: false, trainrunSectionIds: [2]});
    view["persistTopology"]();
    undoService.recordCurrentVersion();
    const savedSegment = () =>
      structuredClone(
        dataService
          .getTopologyData()
          .corridorSegments.find(
            (segment) =>
              segment.sourceNodeId === corridor.sourceNodeId &&
              segment.targetNodeId === corridor.targetNodeId,
          ),
      );
    const before = savedSegment();
    view["findNodeContainingPosition"] = () => null;
    view["renderSectionDrawNodeRoutes"] = () => view["applyCorridorRoutes"]();
    spyOn(view, "getDragScreenPosition").and.callFake((position) => position.copy());
    const outline = spyOn(editorView, "showDragSnapOutline");
    const start = new Vec2D(450, 180);

    view.beginSectionDrawNodeDrag(sections[0], start);
    view.updateSectionDrawNodeDrag(target.copy());
    expect(view["getDrawNodeMembership"](target).trainrunSectionIds).toEqual([2]);
    expect(corridor.points.filter((point) => point === target)).toHaveSize(1);
    expect(corridor.pathNodeIds.filter((nodeId) => nodeId === null)).toHaveSize(2);
    expect(view["drawNodeMergePreview"]?.target).toBe(target);
    expect(outline).toHaveBeenCalled();
    expect(
      view["trainrunDisplayPaths"].get(1).filter((path) => path.kind === "transition"),
    ).toHaveSize(1);
    expect(savedSegment()).toEqual(before);

    view.updateSectionDrawNodeDrag(new Vec2D(950, 700));
    expect(view["getDrawNodeMembership"](target).trainrunSectionIds).toEqual([2]);
    expect(corridor.pathNodeIds.filter((nodeId) => nodeId === null)).toHaveSize(2);
    expect(view["drawNodeMergePreview"]).toBeNull();
    expect(savedSegment()).toEqual(before);

    const adjacent = new Vec2D(target.getX(), target.getY() - 32);
    view.updateSectionDrawNodeDrag(adjacent);
    expect(view["drawNodeMergePreview"]?.target).toBe(target);
    expect(savedSegment()).toEqual(before);
    view.endSectionDrawNodeDrag(adjacent);
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.flatMap((segment) => segment.drawNodes)
        .find((point) => point.x === target.getX())?.trainrunSectionIds,
    ).toEqual([1, 2]);
    undoService.undo();
    expect(savedSegment()).toEqual(before);
  });

  it("creates an individual DrawNode and lets another section join it without changing timetable data", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const operationalData = sections.map((section) => {
      const dto = section.getDto();
      return {
        sourceNodeId: dto.sourceNodeId,
        targetNodeId: dto.targetNodeId,
        sourceArrival: dto.sourceArrival,
        sourceDeparture: dto.sourceDeparture,
        targetArrival: dto.targetArrival,
        targetDeparture: dto.targetDeparture,
        travelTime: dto.travelTime,
        backwardTravelTime: dto.backwardTravelTime,
      };
    });
    const view = editorView.corridorView;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    view.setHandleGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    view["findNodeContainingPosition"] = () => null;
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const start = new Vec2D(
      (corridor.points[0].getX() + corridor.points[corridor.points.length - 1].getX()) / 2,
      (corridor.points[0].getY() + corridor.points[corridor.points.length - 1].getY()) / 2,
    );
    const destination = new Vec2D(start.getX() + 300, start.getY() + 300);
    view.beginSectionDrawNodeDrag(sections[0], start);
    view.endSectionDrawNodeDrag(destination);
    expect(view["getDrawNodeMembership"](destination)).toEqual(
      jasmine.objectContaining({
        shared: false,
        retainWhenEmpty: false,
        trainrunSectionIds: [1],
      }),
    );
    view.beginSectionDrawNodeDrag(sections[1], start);
    view.endSectionDrawNodeDrag(destination.copy());
    expect(view["getDrawNodeMembership"](destination).trainrunSectionIds).toEqual([1, 2]);
    expect(
      sections.map((section) => {
        const dto = section.getDto();
        return {
          sourceNodeId: dto.sourceNodeId,
          targetNodeId: dto.targetNodeId,
          sourceArrival: dto.sourceArrival,
          sourceDeparture: dto.sourceDeparture,
          targetArrival: dto.targetArrival,
          targetDeparture: dto.targetDeparture,
          travelTime: dto.travelTime,
          backwardTravelTime: dto.backwardTravelTime,
        };
      }),
    ).toEqual(operationalData);
    undoService.undo();
    const savedNode = dataService
      .getTopologyData()
      .corridorSegments.flatMap((segment) => segment.drawNodes)
      .find((point) => point.x === destination.getX());
    expect(savedNode?.trainrunSectionIds).toEqual([1]);
  });

  it("creates an individual DrawNode by dragging a train line in the normal editor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView.trainrunSectionsView, "filterTrainrunSectionToDisplay").and.returnValue(true);
    view["findNodeContainingPosition"] = () => null;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "1600");
    svg.setAttribute("height", "1000");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg).append("g").attr("transform", "scale(2)");
    view.setInteractionGroup(root.append("g"));
    view.setHandleGroup(root.append("g"));
    editorView.trainrunSectionsView.setGroup(root.append("g"));
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    editorView.trainrunSectionsView.renderRoutedTrainrunSections([section]);
    const path = svg.querySelector<SVGPathElement>("path.edge_line");
    const originalPath = path.getAttribute("d");
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    const screen = point.matrixTransform(path.getScreenCTM());
    const record = spyOn(undoService, "recordCurrentVersion").and.callThrough();
    const grid = spyOn(editorView, "setDragGridVisible");
    const move = (offset: number) =>
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: screen.x,
          clientY: screen.y + offset,
          buttons: 1,
          view: window,
        }),
      );
    const down = () =>
      path.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: screen.x,
          clientY: screen.y,
          button: 0,
          view: window,
        }),
      );
    try {
      down();
      move(2);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).toBe(
        originalPath,
      );
      move(3);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).not.toBe(
        originalPath,
      );
      expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(0);
      expect(grid).toHaveBeenCalledWith(true);
      move(32);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).not.toBe(
        originalPath,
      );
      expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(0);
      move(33);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).not.toBe(
        originalPath,
      );
      expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(1);
      expect(svg.querySelector("g.corridor-drawnode.preview")).not.toBeNull();
      move(20);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).not.toBe(
        originalPath,
      );
      expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(0);
      window.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          clientX: screen.x,
          clientY: screen.y + 20,
          button: 0,
          view: window,
        }),
      );
      expect(record).not.toHaveBeenCalled();
      expect(grid).toHaveBeenCalledWith(false);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).toBe(
        originalPath,
      );
      expect(dataService.getTopologyData().corridorSegments.flatMap((s) => s.drawNodes)).toEqual(
        [],
      );
      down();
      move(180);
      expect(svg.querySelector<SVGPathElement>("path.edge_line").getAttribute("d")).not.toBe(
        originalPath,
      );
      expect(svg.querySelector("path.section-drawnode-preview")).toBeNull();
      expect(dataService.getTopologyData().corridorSegments.flatMap((s) => s.drawNodes)).toEqual(
        [],
      );
      const previewRoute = section.getRoutedPath().map((point) => point.toPointDto());
      const previewPosition = view["sectionDrawNodeDrag"].preview.toPointDto();
      window.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          clientX: screen.x,
          clientY: screen.y + 180,
          button: 0,
          view: window,
        }),
      );
      const points = dataService.getTopologyData().corridorSegments.flatMap((s) => s.drawNodes);
      expect(points).toContain(
        jasmine.objectContaining({shared: false, trainrunSectionIds: [section.getId()]}),
      );
      expect(points).toContain(jasmine.objectContaining(previewPosition));
      expect(section.getRoutedPath().map((point) => point.toPointDto())).toEqual(previewRoute);
      undoService.undo();
      expect(dataService.getTopologyData().corridorSegments.flatMap((s) => s.drawNodes)).toEqual(
        [],
      );
    } finally {
      svg.remove();
    }
  });

  it("uses screen-space tolerance for both port alignments and falls back to the grid", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const point = new Vec2D(102, 200);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["sectionsUsingDrawNode"] = () => [section];
    view["getDragScreenPosition"] = (position) =>
      new Vec2D(position.getX() * 2, position.getY() * 2);
    view["getDrawNodeSnapGuides"] = () => [
      {axis: "x", delta: 103 - point.getX()},
      {axis: "y", delta: 207 - point.getY()},
    ];
    view["snapDrawNodePreview"](corridor, point, point.copy(), undefined, () => {});
    expect(point.toPointDto()).toEqual({x: 103, y: 208});

    point.setData(102, 204);
    view["snapDrawNodePreview"](corridor, point, point.copy(), undefined, () => {});
    expect(point.toPointDto()).toEqual({x: 103, y: 207});
  });

  it("deletes a hovered DrawNode in the normal editor only when no train is selected", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(true);
    const selected = spyOn(trainrunSectionService, "getSelectedTrainrunSection").and.returnValue(
      null,
    );
    const deleteDrawNode = jasmine.createSpy("deleteDrawNode");
    view["deleteDrawNode"] = deleteDrawNode;
    view["hoveredDrawNodeKey"] = "0:1:1";
    view.setActive(false);
    try {
      selected.and.returnValue(trainrunSectionService.getTrainrunSectionFromId(1));
      document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
      expect(deleteDrawNode).not.toHaveBeenCalled();
      selected.and.returnValue(null);
      writable.and.returnValue(false);
      document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
      expect(deleteDrawNode).not.toHaveBeenCalled();
      writable.and.returnValue(true);
      document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
      expect(deleteDrawNode).toHaveBeenCalledOnceWith("0:1:1");
    } finally {
      window.removeEventListener("keydown", view["onKeyDown"], true);
    }
  });

  it("preserves selection and opening when clicking a draggable train line", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.trainrunSectionsView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(view, "filterTrainrunSectionToDisplay").and.returnValue(true);
    let selected: Trainrun | null = null;
    spyOn(editorView, "getSelectedTrainrun").and.callFake(() => selected);
    editorView.setTrainrunAsSelected = (trainrun) => (selected = trainrun);
    editorView.clickSelectedTrainrunSection = jasmine.createSpy("openTrainrunSection");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    editorView.corridorView.setInteractionGroup(
      d3.select<SVGSVGElement, undefined>(svg).append("g"),
    );
    view.setGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view.renderRoutedTrainrunSections([section]);
    const path = svg.querySelector<SVGPathElement>("path.edge_line");
    try {
      for (let click = 0; click < 2; click++) {
        path.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, button: 0, view: window}));
        window.dispatchEvent(new MouseEvent("mouseup", {bubbles: true, button: 0, view: window}));
      }
      expect(selected).toBe(section.getTrainrun());
      expect(editorView.clickSelectedTrainrunSection).toHaveBeenCalledOnceWith({
        trainrunSectionId: section.getId(),
        open: true,
      });
    } finally {
      svg.remove();
    }
  });

  it("makes the DrawNode draggable and displays its train pins on hover", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(true);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    view["findNodeContainingPosition"] = () => null;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](0, 1);
    const position = new Vec2D(200, 200);
    corridor.points.splice(1, 0, position);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(position, {shared: false, trainrunSectionIds: [0]});
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "1600");
    svg.setAttribute("height", "1000");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    const trainGroup = root.append("g");
    editorView.trainrunSectionsView.setGroup(trainGroup);
    trainGroup
      .append("path")
      .attr("class", "test-train-line")
      .attr("d", "M100,200 L300,200")
      .attr("fill", "none")
      .attr("stroke", "black")
      .attr("stroke-width", 4)
      .attr("pointer-events", "stroke");
    view.setDrawNodePinGroup(root.append("g"));
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view["applyCorridorRoutes"]();
    view["renderDrawNodes"]();
    const drawNode = svg.querySelector<SVGGElement>("g.corridor-drawnode");
    expect(
      drawNode.compareDocumentPosition(trainGroup.node()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    try {
      const style = document.documentElement.style;
      const originalStyles = style.cssText;
      try {
        const area = drawNode.querySelector<SVGRectElement>("rect.corridor-drawnode-area");
        new ThemeFach();
        const lightFill = d3.color(getComputedStyle(area).fill).rgb();
        new ThemeFachDark();
        const darkFill = d3.color(getComputedStyle(area).fill).rgb();
        expect(darkFill.r + darkFill.g + darkFill.b).toBeLessThan(
          (lightFill.r + lightFill.g + lightFill.b) * 0.6,
        );
        new ThemeFach();
        expect(getComputedStyle(area).fill).toBe(lightFill.toString());
      } finally {
        style.cssText = originalStyles;
      }
      const area = drawNode.querySelector<SVGRectElement>("rect.corridor-drawnode-area");
      expect(area.getAttribute("stroke")).toBe("none");
      view["active"] = true;
      view["renderDrawNodes"]();
      expect(area.getAttribute("stroke")).toBe("var(--COLOR_DRAWNODE_OUTLINE, #829ba9)");
      expect(area.getAttribute("stroke-width")).toBe("1");
      view["active"] = false;
      view["renderDrawNodes"]();
      expect(area.getAttribute("stroke")).toBe("none");
      const bounds = svg.getBoundingClientRect();
      drawNode.dispatchEvent(new MouseEvent("mouseenter"));
      expect(drawNode.classList.contains("hover")).toBeTrue();
      expect(
        editorView.trainrunSectionsView.trainrunSectionGroup.classed("corridor-drawnode-hover"),
      ).toBeTrue();
      expect(
        svg.querySelector("circle.corridor-drawnode-section-pin")?.getAttribute("data-section-id"),
      ).toBe("0");
      const pin = svg.querySelector("circle.corridor-drawnode-section-pin");
      expect(
        trainGroup.node().compareDocumentPosition(pin) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      view["active"] = true;
      view["renderDrawNodes"]();
      expect(svg.querySelector("g.corridor-editor-drawnodes g.corridor-drawnode")).not.toBeNull();
      expect(svg.querySelector("g.corridor-editor-interaction g.corridor-drawnode")).toBeNull();
      expect(view["interactionGroup"].classed("corridor-drawnode-hover")).toBeTrue();
      expect(
        editorView.trainrunSectionsView.trainrunSectionGroup.classed("corridor-drawnode-hover"),
      ).toBeTrue();
      view["active"] = false;
      expect(pin.getAttribute("stroke")).not.toBe("var(--COLOR_Edit)");
      spyOn(sections[0].getTrainrun(), "selected").and.returnValue(true);
      view["renderDrawNodes"]();
      expect(pin.getAttribute("stroke")).toBe("var(--COLOR_Edit)");
      expect(pin.getAttribute("fill")).toBe("white");
      filterService.setFilterDrawNodes(true);
      view["renderDrawNodes"]();
      expect(svg.querySelector("g.corridor-drawnode")).toBeNull();
      expect(svg.querySelector("circle.corridor-drawnode-section-pin")).toBeNull();
      expect(
        editorView.trainrunSectionsView.trainrunSectionGroup.classed("corridor-drawnode-hover"),
      ).toBeFalse();
      filterService.setFilterDrawNodes(false);
      view["renderDrawNodes"]();
      expect(svg.querySelector("g.corridor-drawnode")).not.toBeNull();
      const restoredDrawNode = svg.querySelector<SVGGElement>("g.corridor-drawnode");
      const handle = restoredDrawNode.querySelector("rect.corridor-drawnode-area");
      handle.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: bounds.left + 180,
          clientY: bounds.top + 180,
          button: 0,
          view: window,
        }),
      );
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: bounds.left + 260,
          clientY: bounds.top + 240,
          buttons: 1,
          view: window,
        }),
      );
      expect(position.toPointDto()).not.toEqual({x: 200, y: 200});
      window.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          clientX: bounds.left + 260,
          clientY: bounds.top + 240,
          button: 0,
          view: window,
        }),
      );
      expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0]).toEqual(
        jasmine.objectContaining({shared: false, trainrunSectionIds: [0]}),
      );
      const beforeHandleDrag = position.copy();
      const moveHandle = svg.querySelector<SVGGElement>(".corridor-drawnode-move");
      moveHandle.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: bounds.left + 260,
          clientY: bounds.top + 240,
          button: 0,
          view: window,
        }),
      );
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: bounds.left + 300,
          clientY: bounds.top + 280,
          buttons: 1,
          view: window,
        }),
      );
      expect(Vec2D.equal(position, beforeHandleDrag)).toBeFalse();
      window.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          clientX: bounds.left + 300,
          clientY: bounds.top + 280,
          button: 0,
          view: window,
        }),
      );
      writable.and.returnValue(false);
      drawNode.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, button: 0, view: window}));
      expect(view["drawNodeDragStartPosition"]).toBeNull();
    } finally {
      svg.remove();
    }
  });

  [EditorMode.NetzgrafikEditing, EditorMode.CorridorEditing].forEach((mode) => {
    it(`renders lines without labels while moving a DrawNode in mode ${mode}`, () => {
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      document.body.appendChild(svg);
      const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
      spyOn(editorView.svgMouseController, "init").and.returnValue(root);
      spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(
        true,
      );
      spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
      spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
      editorView.initView();
      editorView.editorMode = mode;
      const view = editorView.corridorView;
      view["active"] = mode === EditorMode.CorridorEditing;
      view["findNodeContainingPosition"] = () => null;
      const sections = trainrunSectionService.getTrainrunSections();
      view["currentTrainrunSections"] = sections;
      view["updateCorridors"](sections);
      const corridor = view["findCorridorForEdge"](0, 1);
      const point = new Vec2D(200, 200);
      corridor.points.splice(1, 0, point);
      corridor.pathNodeIds.splice(0, 0, null);
      view["drawNodeMembership"].set(point, {shared: false, trainrunSectionIds: [0]});
      view["persistTopology"]();
      const subscription = trainrunSectionService.trainrunSections.subscribe((items) => {
        editorView.trainrunSectionsView.displayTrainrunSection(items);
        view.display(items, true);
      });
      try {
        const section = svg.querySelector('g.root_container_edges[id="0"]');
        expect(section.querySelector("text.edge_text")).not.toBeNull();
        const drawNode = svg.querySelector<SVGGElement>("g.corridor-drawnode");
        drawNode.dispatchEvent(
          new MouseEvent("mousedown", {
            bubbles: true,
            clientX: 200,
            clientY: 200,
            button: 0,
            view: window,
          }),
        );
        window.dispatchEvent(
          new MouseEvent("mousemove", {
            bubbles: true,
            clientX: 250,
            clientY: 250,
            buttons: 1,
            view: window,
          }),
        );
        const dragged = svg.querySelector('g.root_container_edges[id="0"]');
        expect(dragged.querySelector("path.edge_line")).not.toBeNull();
        expect(dragged.querySelector("text.edge_text")).toBeNull();
        expect(svg.querySelector("line.drawnode-snap-guide")).toBeNull();
        window.dispatchEvent(
          new MouseEvent("mouseup", {
            bubbles: true,
            clientX: 250,
            clientY: 250,
            button: 0,
            view: window,
          }),
        );
        expect(svg.querySelector('g.root_container_edges[id="0"] text.edge_text')).not.toBeNull();
      } finally {
        subscription.unsubscribe();
        D3Utils.disableFastRenderingUpdate();
        svg.remove();
      }
    });
  });

  (["button", "keyboard"] as const).forEach((input) => {
    it(`converts a DrawNode with ${input} and preserves the other route assignments`, () => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      document.body.appendChild(svg);
      const root = d3.select<SVGSVGElement, undefined>(svg).append("g");
      spyOn(editorView.svgMouseController, "init").and.returnValue(root);
      spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
      spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(
        true,
      );
      const showEditor = spyOn(uiInteractionService, "showNodeBaseData");
      const makeNonStop = spyOn(nodeService, "toggleNonStop").and.callThrough();
      editorView.initView();
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const view = editorView.corridorView;
      const sectionsSubscription = trainrunSectionService.trainrunSections.subscribe((sections) => {
        editorView.trainrunSectionsView.displayTrainrunSection(sections);
        view.display(sections);
      });

      const transitionSubscription = nodeService.transitions.subscribe((transitions) =>
        editorView.transitionsView.displayTransitions(transitions),
      );
      const connectionSubscription = nodeService.connections.subscribe((connections) =>
        editorView.connectionsView.displayConnections(connections),
      );
      const corridor = view["findCorridorForEdge"](0, 1);
      const points = [new Vec2D(150, 100), new Vec2D(210, 180), new Vec2D(270, 100)];
      corridor.points.splice(1, 0, ...points);
      corridor.pathNodeIds.splice(0, 0, null, null, null);
      points.forEach((point, index) =>
        view["drawNodeMembership"].set(point, {
          shared: false,
          trainrunSectionIds: index === 1 ? [0] : [0, 3],
        }),
      );
      if (input === "button") {
        view["manualCorridorEdges"].add(view["corridorKey"](0, 1));
      }
      view["persistTopology"]();
      dataService.setCorridorTrackCount(0, 1, 4);
      trainrunSectionService.trainrunSectionsUpdated();

      const drawNodes = Array.from(svg.querySelectorAll<SVGGElement>("g.corridor-drawnode"));
      const middle = drawNodes.find(
        (element) => element.getAttribute("transform") === "translate(210,180)",
      );
      middle.dispatchEvent(new MouseEvent("mouseenter"));
      const key = middle.getAttribute("data-drawnode-key");
      const controls = Array.from(
        svg.querySelectorAll<SVGGElement>("g.corridor-drawnode-pins"),
      ).find((element) => element.getAttribute("data-drawnode-key") === key);
      const {width, height} = d3
        .select<SVGGElement, {width: number; height: number}>(middle)
        .datum();
      expect(controls.querySelector(".corridor-drawnode-move").getAttribute("transform")).toBe(
        `translate(${-width / 2 - 28},${height / 2 - 18})`,
      );
      expect(controls.querySelector(".corridor-drawnode-convert").getAttribute("transform")).toBe(
        `translate(${width / 2},${height / 2 - 18})`,
      );
      expect(
        controls.querySelector(".corridor-drawnode-convert path").getAttribute("transform"),
      ).toBe("translate(2,2)");
      expect(controls.querySelector(".corridor-drawnode-convert-label").textContent).toBe(
        "Convert to node (S)",
      );
      const outline = controls.querySelector("rect.corridor-drawnode-hover-outline");
      expect(
        controls.querySelector(".corridor-drawnode-controls").compareDocumentPosition(outline) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      if (input === "button") {
        controls
          .querySelector(".corridor-drawnode-convert")
          .dispatchEvent(new MouseEvent("click", {bubbles: true}));
      } else {
        view["onKeyDown"](new KeyboardEvent("keydown", {key: "s"}));
      }

      const node = nodeService.getSelectedNode();
      expect(node).not.toBeNull();
      expect(node.getTransitions()).toHaveSize(1);
      expect(node.getTransition(0).getIsNonStopTransit()).toBeTrue();
      expect(makeNonStop).toHaveBeenCalledWith(node.getId(), node.getTransition(0).getId());
      expect(showEditor).toHaveBeenCalled();
      expect(trainrunSectionService.getTrainrunSectionFromId(3).getSourceNodeId()).toBe(0);
      expect(trainrunSectionService.getTrainrunSectionFromId(3).getTargetNodeId()).toBe(1);
      const segments = dataService.getTopologyData().corridorSegments;
      const left = segments.find(
        (segment) =>
          view["corridorKey"](segment.sourceNodeId, segment.targetNodeId) ===
          view["corridorKey"](0, node.getId()),
      );
      const right = segments.find(
        (segment) =>
          view["corridorKey"](segment.sourceNodeId, segment.targetNodeId) ===
          view["corridorKey"](1, node.getId()),
      );
      expect(left.drawNodes).toHaveSize(1);
      expect(right.drawNodes).toHaveSize(1);
      expect(left.drawNodes[0].trainrunSectionIds).toEqual([0]);
      const newSection = trainrunSectionService
        .getAllTrainrunSectionsForTrainrun(0)
        .find(
          (section) =>
            section.getSourceNodeId() === node.getId() && section.getTargetNodeId() === 1,
        );
      expect(right.drawNodes[0].trainrunSectionIds).toEqual([newSection.getId()]);
      expect(trainrunSectionService.getTrainrunSectionFromId(0).getTargetArrival()).toBe(
        newSection.getSourceDeparture(),
      );
      expect(trainrunSectionService.getTrainrunSectionFromId(0).getTargetDeparture()).toBe(
        newSection.getSourceArrival(),
      );
      const direct = segments.find(
        (segment) =>
          view["corridorKey"](segment.sourceNodeId, segment.targetNodeId) ===
          view["corridorKey"](0, 1),
      );
      expect(direct.drawNodes.map((point) => point.trainrunSectionIds)).toEqual([[3], [3]]);
      expect(new Set([left.resourceId, right.resourceId, direct.resourceId]).size).toBe(3);
      expect(
        [left, right, direct].map((segment) =>
          dataService.getCorridorTrackCount(segment.resourceId),
        ),
      ).toEqual([4, 4, 4]);
      undoService.undo();
      expect(nodeService.getNodeFromId(node.getId())).toBeUndefined();
      const restored = dataService
        .getTopologyData()
        .corridorSegments.find(
          (segment) =>
            view["corridorKey"](segment.sourceNodeId, segment.targetNodeId) ===
            view["corridorKey"](0, 1),
        );
      expect(restored.drawNodes).toHaveSize(3);
      expect(restored.drawNodes.every((point) => point.trainrunSectionIds.includes(0))).toBeTrue();
      expect(trainrunSectionService.getTrainrunSectionFromId(0).getTargetNodeId()).toBe(1);
      connectionSubscription.unsubscribe();
      transitionSubscription.unsubscribe();
      sectionsSubscription.unsubscribe();
      svg.remove();
    });
  });

  it("preserves individual DrawNode assignments when a reversed section is split", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](2, 4);
    const points = [new Vec2D(950, 200), new Vec2D(1000, 200), new Vec2D(1050, 200)];
    corridor.points.splice(1, 0, ...points);
    corridor.pathNodeIds.splice(0, 0, null, null, null);
    points.forEach((point) =>
      view["drawNodeMembership"].set(point, {shared: false, trainrunSectionIds: [6]}),
    );
    view["manualCorridorEdges"].add(view["corridorKey"](2, 4));
    view["persistTopology"]();
    view["updateCorridors"](sections);
    const current = view["findCorridorForEdge"](2, 4);

    view["convertDrawNodeToNode"](`${current.key}:2`);

    const node = nodeService.getSelectedNode();
    const newSection = trainrunSectionService
      .getAllTrainrunSectionsForTrainrun(3)
      .find((section) => section.getSourceNodeId() === node.getId());
    const segments = dataService.getTopologyData().corridorSegments;
    const segmentAtOldTarget = segments.find(
      (item) =>
        view["corridorKey"](item.sourceNodeId, item.targetNodeId) ===
        view["corridorKey"](node.getId(), 2),
    );
    const segmentAtOldSource = segments.find(
      (item) =>
        view["corridorKey"](item.sourceNodeId, item.targetNodeId) ===
        view["corridorKey"](node.getId(), 4),
    );
    expect(node.getTransitions()).toHaveSize(1);
    expect(node.getTransition(6).getIsNonStopTransit()).toBeTrue();
    expect(trainrunSectionService.getTrainrunSectionFromId(7).getSourceNodeId()).toBe(4);
    expect(trainrunSectionService.getTrainrunSectionFromId(7).getTargetNodeId()).toBe(2);
    expect(segmentAtOldTarget.drawNodes[0].trainrunSectionIds).toEqual([newSection.getId()]);
    expect(segmentAtOldSource.drawNodes[0].trainrunSectionIds).toEqual([6]);
  });

  it("uses the hovered train pin to detach or return a train without moving the DrawNode", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView.trainrunSectionsView, "filterTrainrunSectionToDisplay").and.returnValue(true);
    view["findNodeContainingPosition"] = () => null;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const position = new Vec2D(500, 300);
    corridor.points.splice(1, 0, position);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(position, {shared: true, trainrunSectionIds: [1, 2]});
    view["persistTopology"]();
    undoService.recordCurrentVersion();
    const before = structuredClone(dataService.getTopologyData());
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "1600");
    svg.setAttribute("height", "1000");
    document.body.appendChild(svg);
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    editorView.trainrunSectionsView.setGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view.setDrawNodePinGroup(root.append("g"));
    view["applyCorridorRoutes"]();
    view["renderDrawNodes"]();
    editorView.trainrunSectionsView.renderRoutedTrainrunSections(sections);
    const trainPath = () =>
      svg.querySelector<SVGPathElement>('g.root_container_edges[id="1"] path.edge_line');
    const originalPath = trainPath().getAttribute("d");
    const drawNode = svg.querySelector<SVGGElement>("g.corridor-drawnode");
    drawNode.dispatchEvent(new MouseEvent("mouseenter"));
    let pin = svg.querySelector<SVGCircleElement>(
      'circle.corridor-drawnode-section-pin[data-section-id="1"]',
    );
    drawNode.dispatchEvent(new MouseEvent("mouseleave", {relatedTarget: pin}));
    expect(drawNode.classList.contains("hover")).toBeTrue();
    expect(pin.parentElement.classList.contains("hover")).toBeTrue();
    const pinPosition = new Vec2D(
      position.getX() + Number(pin.getAttribute("cx")),
      position.getY() + Number(pin.getAttribute("cy")),
    );
    const transition = view["trainrunDisplayPaths"]
      .get(1)
      .find((path) => path.kind === "transition");
    const distance = Math.min(
      ...transition.points
        .slice(1)
        .map((point, index) => distanceToSegment(pinPosition, transition.points[index], point)),
    );
    expect(distance).toBeLessThan(0.001);
    pin.dispatchEvent(new MouseEvent("mouseenter"));
    expect(Number(pin.getAttribute("r"))).toBe(11);
    const bounds = svg.getBoundingClientRect();
    const startX = bounds.left + pinPosition.getX();
    const startY = bounds.top + pinPosition.getY();
    const record = spyOn(undoService, "recordCurrentVersion").and.callThrough();
    const startDrag = () =>
      pin.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: startX,
          clientY: startY,
          button: 0,
          view: window,
        }),
      );
    const move = (x: number, y: number) =>
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: x,
          clientY: y,
          buttons: 1,
          view: window,
        }),
      );
    const release = (x: number, y: number) =>
      window.dispatchEvent(
        new MouseEvent("mouseup", {bubbles: true, clientX: x, clientY: y, button: 0, view: window}),
      );
    try {
      startDrag();
      move(startX + 250, startY + 180);
      expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(1);
      expect(position.toPointDto()).toEqual({x: 500, y: 300});
      expect(view["getDrawNodeMembership"](position).trainrunSectionIds).toEqual([2]);
      expect(dataService.getTopologyData()).toEqual(before);
      expect(trainPath().getAttribute("d")).not.toBe(originalPath);
      move(startX, startY);
      expect(trainPath().getAttribute("d")).toBe(originalPath);
      release(startX, startY);
      expect(view["getDrawNodeMembership"](position).trainrunSectionIds).toEqual([1, 2]);
      expect(dataService.getTopologyData()).toEqual(before);
      expect(record).not.toHaveBeenCalled();

      pin = svg.querySelector<SVGCircleElement>(
        'circle.corridor-drawnode-section-pin[data-section-id="1"]',
      );
      startDrag();
      move(startX + 250, startY + 180);
      release(startX + 250, startY + 180);
      expect(view["getDrawNodeMembership"](position).trainrunSectionIds).toEqual([2]);
      expect(record).toHaveBeenCalled();
      expect(position.toPointDto()).toEqual({x: 500, y: 300});
      expect(
        dataService
          .getTopologyData()
          .corridorSegments.flatMap((s) => s.drawNodes)
          .find((point) => point.x === 500)?.trainrunSectionIds,
      ).toEqual([2]);
      undoService.undo();
      const segment = (topology: CorridorSegmentTopologyDto) =>
        topology.corridorSegments.find(
          (item) =>
            item.sourceNodeId === corridor.sourceNodeId &&
            item.targetNodeId === corridor.targetNodeId,
        );
      expect(segment(dataService.getTopologyData())).toEqual(segment(before));
    } finally {
      svg.remove();
    }
  });

  it("detaches and reattaches trains at an existing DrawNode without the creation threshold", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {shared: true, trainrunSectionIds: [1, 2]});
    view["persistTopology"]();
    view["findNodeContainingPosition"] = () => null;
    view["renderSectionDrawNodeRoutes"] = () => {};
    spyOn(view, "getDragScreenPosition").and.callFake((position) => position.copy());
    spyOn(editorView, "refreshAfterCorridorChange");

    const edge = new Vec2D(516, 300);
    const outside = new Vec2D(516.5, 300);
    view.beginSectionDrawNodeDrag(sections[0], edge, point);
    view.updateSectionDrawNodeDrag(outside);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([2]);
    view.updateSectionDrawNodeDrag(edge);
    view.endSectionDrawNodeDrag(edge);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([1, 2]);

    view.beginSectionDrawNodeDrag(sections[0], edge, point);
    view.updateSectionDrawNodeDrag(outside);
    view.endSectionDrawNodeDrag(outside);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([2]);
    expect(point.toPointDto()).toEqual({x: 500, y: 300});

    view.beginSectionDrawNodeDrag(sections[0], new Vec2D(526, 300));
    view.updateSectionDrawNodeDrag(edge);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([2]);
    view.endSectionDrawNodeDrag(edge);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([2, 1]);
    expect(corridor.pathNodeIds).toEqual([null]);
  });

  it("keeps a DrawNode visible while its last train is dragged out until release", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    editorView.editorMode = EditorMode.NetzgrafikEditing;
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
    spyOn(editorView, "getLevelOfDetail").and.returnValue(LevelOfDetail.FULL);
    spyOn(editorView.trainrunSectionsView, "filterTrainrunSectionToDisplay").and.returnValue(true);
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const point = new Vec2D(500, 300);
    corridor.points.splice(1, 0, point);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(point, {
      shared: false,
      trainrunSectionIds: [section.getId()],
    });
    view["persistTopology"]();
    view["findNodeContainingPosition"] = () => null;
    spyOn(editorView, "refreshAfterCorridorChange");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const root = d3.select<SVGSVGElement, undefined>(svg);
    view.setInteractionGroup(root.append("g"));
    view.setDrawNodeGroup(root.append("g"));
    view.setDrawNodePinGroup(root.append("g"));
    editorView.trainrunSectionsView.setGroup(root.append("g"));
    view["applyCorridorRoutes"]();
    view["renderDrawNodes"]();

    view.beginSectionDrawNodeDrag(section, point.copy(), point);
    view.updateSectionDrawNodeDrag(new Vec2D(700, 400));
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([]);
    expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(1);
    expect(corridor.points).toContain(point);
    view.updateSectionDrawNodeDrag(point.copy());
    view.endSectionDrawNodeDrag(point.copy());
    expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(1);
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([section.getId()]);

    view.beginSectionDrawNodeDrag(section, point.copy(), point);
    view.updateSectionDrawNodeDrag(new Vec2D(700, 400));
    expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(1);
    view.endSectionDrawNodeDrag(new Vec2D(700, 400));
    expect(svg.querySelectorAll("g.corridor-drawnode")).toHaveSize(0);
    expect(corridor.points).not.toContain(point);
    expect(
      dataService.getTopologyData().corridorSegments.flatMap((segment) => segment.drawNodes),
    ).toEqual([]);
  });

  it("detaches the last train from a DrawNode on a grouped corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    view["corridors"].delete(corridor.key);
    const previous = view["findCorridorForEdge"](0, corridor.sourceNodeId);
    if (previous) view["corridors"].delete(previous.key);
    corridor.pathNodeIds.unshift(corridor.sourceNodeId);
    corridor.points.unshift(new Vec2D(0, 0));
    corridor.sourceNodeId = 0;
    corridor.pathPoints = [{position: corridor.points[1].toPointDto(), nodeId: 1}];
    corridor.key = "0:1:2";
    view["corridors"].set(corridor.key, corridor);
    const point = new Vec2D(500, 300);
    const sourceIndex = [
      corridor.sourceNodeId,
      ...corridor.pathNodeIds,
      corridor.targetNodeId,
    ].indexOf(section.getSourceNodeId());
    const targetIndex = [
      corridor.sourceNodeId,
      ...corridor.pathNodeIds,
      corridor.targetNodeId,
    ].indexOf(section.getTargetNodeId());
    const insertionIndex = Math.min(sourceIndex, targetIndex) + 1;
    corridor.points.splice(insertionIndex, 0, point);
    corridor.pathNodeIds.splice(insertionIndex - 1, 0, null);
    view["drawNodeMembership"].set(point, {shared: false, trainrunSectionIds: [section.getId()]});
    view["persistTopology"]();
    view["findNodeContainingPosition"] = () => nodeService.getNodeFromId(0);
    view["renderSectionDrawNodeRoutes"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");

    view.beginSectionDrawNodeDrag(section, point.copy(), point);
    expect(view["sectionDrawNodeDrag"]?.corridor).toBe(corridor);
    view.updateSectionDrawNodeDrag(new Vec2D(650, 400));
    expect(view["getDrawNodeMembership"](point).trainrunSectionIds).toEqual([]);
    view.endSectionDrawNodeDrag(new Vec2D(650, 400));

    const segment = dataService
      .getTopologyData()
      .corridorSegments.find(
        (item) =>
          [item.sourceNodeId, item.targetNodeId].includes(section.getSourceNodeId()) &&
          [item.sourceNodeId, item.targetNodeId].includes(section.getTargetNodeId()),
      );
    expect(segment.drawNodes).toEqual([]);
    expect(corridor.points).not.toContain(point);
  });

  it("keeps the original assignment when a pin is released inside overlapping DrawNodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const other = new Vec2D(495, 300);
    const origin = new Vec2D(500, 300);
    corridor.points.splice(1, 0, other, origin);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeMembership"].set(other, {shared: false, trainrunSectionIds: []});
    view["drawNodeMembership"].set(origin, {shared: false, trainrunSectionIds: [section.getId()]});
    view["renderSectionDrawNodeRoutes"] = () => {};
    const persist = jasmine.createSpy("persistTopology");
    view["persistTopology"] = persist;

    view.beginSectionDrawNodeDrag(section, origin.copy(), origin);
    view.updateSectionDrawNodeDrag(new Vec2D(700, 400));
    view.updateSectionDrawNodeDrag(origin.copy());
    view.endSectionDrawNodeDrag(origin.copy());

    expect(view["getDrawNodeMembership"](origin).trainrunSectionIds).toEqual([section.getId()]);
    expect(view["getDrawNodeMembership"](other).trainrunSectionIds).toEqual([]);
    expect(persist).not.toHaveBeenCalled();
  });

  [EditorMode.NetzgrafikEditing, EditorMode.CorridorEditing].forEach((mode) => {
    it(`shows a merge target without changing assignments until release in mode ${mode}`, () => {
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
      const view = editorView.corridorView;
      editorView.editorMode = mode;
      view["active"] = mode === EditorMode.CorridorEditing;
      spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(
        true,
      );
      spyOn(editorView, "doCullCheckPositionsInViewport").and.returnValue(true);
      view["findNodeContainingPosition"] = () => null;
      view["currentTrainrunSections"] = sections;
      view["updateCorridors"](sections);
      const corridor = view["findCorridorForEdge"](
        sections[0].getSourceNodeId(),
        sections[0].getTargetNodeId(),
      );
      if (view["active"]) view["selectedCorridorKey"] = corridor.key;
      const first = new Vec2D(500, 300);
      const second = new Vec2D(752, 300);
      corridor.points.splice(1, 0, first, second);
      corridor.pathNodeIds.splice(0, 0, null, null);
      view["drawNodeMembership"].set(first, {shared: false, trainrunSectionIds: [1]});
      view["drawNodeMembership"].set(second, {shared: false, trainrunSectionIds: [2]});
      view["persistTopology"]();
      undoService.recordCurrentVersion();
      const before = structuredClone(dataService.getTopologyData());
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", "1600");
      svg.setAttribute("height", "1000");
      document.body.appendChild(svg);
      const root = d3.select<SVGSVGElement, undefined>(svg);
      view.setInteractionGroup(root.append("g"));
      view.setDrawNodeGroup(root.append("g"));
      view["renderCorridors"] = () => {
        view["applyCorridorRoutes"]();
        view["renderDrawNodes"]();
      };
      view["renderCorridors"]();
      const outline = spyOn(editorView, "showDragSnapOutline");
      const rect = svg.querySelector<SVGRectElement>("g.corridor-drawnode rect");
      const bounds = svg.getBoundingClientRect();
      const event = (type: string, x: number, y: number) =>
        new MouseEvent(type, {
          bubbles: true,
          clientX: bounds.left + x,
          clientY: bounds.top + y,
          button: 0,
          buttons: type === "mousemove" ? 1 : 0,
          view: window,
        });
      try {
        rect.dispatchEvent(event("mousedown", 500, 300));
        window.dispatchEvent(event("mousemove", second.getX(), second.getY()));
        expect(corridor.points).toContain(first);
        expect(view["getDrawNodeMembership"](second).trainrunSectionIds).toEqual([2]);
        expect(view["drawNodeMergePreview"].target).toBe(second);
        expect(outline).toHaveBeenCalled();
        expect(rect.parentElement.style.visibility).toBe("");
        expect(dataService.getTopologyData()).toEqual(before);
        [
          [0, -32],
          [-32, 0],
          [32, 0],
          [0, 32],
        ].forEach(([dx, dy]) => {
          window.dispatchEvent(event("mousemove", second.getX() + dx, second.getY() + dy));
          expect(view["drawNodeMergePreview"]?.target).toBe(second);
          expect(dataService.getTopologyData()).toEqual(before);
        });
        window.dispatchEvent(event("mousemove", 1000, 700));
        expect(corridor.points).toContain(first);
        expect(view["getDrawNodeMembership"](second).trainrunSectionIds).toEqual([2]);
        expect(view["drawNodeMergePreview"]).toBeNull();
        expect(second.toPointDto()).toEqual({x: 752, y: 300});
        expect(dataService.getTopologyData()).toEqual(before);
        const sourceLayout = view["drawNodeLayouts"].get(`${corridor.key}:1`);
        const targetLayout = view["drawNodeLayouts"].get(`${corridor.key}:2`);
        const gapPosition = second.getX() - (sourceLayout.width + targetLayout.width) / 2 - 16;
        window.dispatchEvent(event("mousemove", gapPosition, second.getY()));
        expect(corridor.points).toContain(first);
        expect(view["drawNodeMergePreview"].target).toBe(second);
        const targetRect = svg.querySelector<SVGRectElement>(
          `g.corridor-drawnode[data-drawnode-key="${corridor.key}:2"] rect.corridor-drawnode-area`,
        );
        const sourceWidth = Number(rect.getAttribute("width"));
        const sourceHeight = Number(rect.getAttribute("height"));
        const targetWidth = Number(targetRect.getAttribute("width"));
        const targetHeight = Number(targetRect.getAttribute("height"));
        const left = Math.min(first.getX() - sourceWidth / 2, second.getX() - targetWidth / 2);
        const top = Math.min(first.getY() - sourceHeight / 2, second.getY() - targetHeight / 2);
        const right = Math.max(first.getX() + sourceWidth / 2, second.getX() + targetWidth / 2);
        const bottom = Math.max(first.getY() + sourceHeight / 2, second.getY() + targetHeight / 2);
        expect(outline).toHaveBeenCalledWith(left, top, right - left, bottom - top);
        expect(targetRect.parentElement.style.visibility).toBe("");
        expect(dataService.getTopologyData()).toEqual(before);
        window.dispatchEvent(event("mouseup", gapPosition, second.getY()));
        expect(corridor.points.indexOf(first)).toBe(-1);
        const saved = dataService
          .getTopologyData()
          .corridorSegments.flatMap((segment) => segment.drawNodes);
        expect(saved).toEqual([
          jasmine.objectContaining({shared: false, trainrunSectionIds: [1, 2]}),
        ]);
        const merged = structuredClone(dataService.getTopologyData());
        const x = second.getX();
        const y = second.getY();
        svg
          .querySelector<SVGRectElement>("g.corridor-drawnode rect")
          .dispatchEvent(event("mousedown", x, y));
        window.dispatchEvent(event("mousemove", x + 120, y + 80));
        window.dispatchEvent(event("mouseup", x + 120, y + 80));
        const moved = dataService.getTopologyData().corridorSegments.flatMap((s) => s.drawNodes);
        expect(moved).toHaveSize(1);
        expect(moved[0]).toEqual(jasmine.objectContaining({trainrunSectionIds: [1, 2]}));
        expect({x: moved[0].x, y: moved[0].y}).not.toEqual({x, y});
        undoService.undo();
        expect(dataService.getTopologyData().corridorSegments).toEqual(
          jasmine.arrayWithExactContents(merged.corridorSegments),
        );
        undoService.undo();
        const restored = dataService
          .getTopologyData()
          .corridorSegments.find(
            (segment) =>
              segment.sourceNodeId === corridor.sourceNodeId &&
              segment.targetNodeId === corridor.targetNodeId,
          );
        expect(restored).toEqual(
          before.corridorSegments.find(
            (segment) =>
              segment.sourceNodeId === corridor.sourceNodeId &&
              segment.targetNodeId === corridor.targetNodeId,
          ),
        );
      } finally {
        svg.remove();
      }
    });
  });

  it("finds merge targets in the same or cardinally adjacent grid cells on the same segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    const first = new Vec2D(0, 0);
    const second = new Vec2D(208, 208);
    corridor.points.splice(1, 0, first, second);
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["drawNodeLayouts"].clear();

    const positions: Array<[number, number, boolean]> = [
      [0, 0, true],
      [-32, 0, true],
      [32, 0, true],
      [0, -32, true],
      [0, 32, true],
      [-63.99, 0, false],
      [63.99, 0, false],
      [0, -63.99, false],
      [0, 63.99, false],
      [-64, 0, false],
      [64, 0, false],
      [0, -64, false],
      [0, 64, false],
      [32, 31.99, false],
      [32, 32, false],
    ];
    positions.forEach(([x, y, shouldMerge]) => {
      first.setData(second.getX() + x, second.getY() + y);
      view["previewDrawNodeMerge"](corridor, 1);
      expect(view["drawNodeMergePreview"] !== null).toBe(shouldMerge);
      expect(corridor.points).toContain(first);
      view["restoreDrawNodeMergePreview"]();
    });

    view["drawNodeLayouts"].set(`${corridor.key}:2`, {
      position: second,
      width: 96,
      height: 96,
      portIndicesBySectionId: new Map(),
    });
    const enlargedPositions: Array<[number, number, boolean]> = [
      [64, 0, true],
      [0, 64, true],
      [-64, 0, true],
      [0, -64, true],
      [96, 0, false],
      [64, 64, false],
    ];
    enlargedPositions.forEach(([x, y, shouldMerge]) => {
      first.setData(second.getX() + x, second.getY() + y);
      view["previewDrawNodeMerge"](corridor, 1);
      expect(view["drawNodeMergePreview"] !== null).toBe(shouldMerge);
    });
    view["drawNodeLayouts"].clear();
    view["drawNodeLayouts"].set(`${corridor.key}:1`, {
      position: first,
      width: 96,
      height: 96,
      portIndicesBySectionId: new Map(),
    });
    enlargedPositions.forEach(([x, y, shouldMerge]) => {
      first.setData(second.getX() + x, second.getY() + y);
      view["previewDrawNodeMerge"](corridor, 1);
      expect(view["drawNodeMergePreview"] !== null).toBe(shouldMerge);
    });
    view["drawNodeLayouts"].clear();
    second.setData(-16, -16);
    first.setData(16, -16);
    view["previewDrawNodeMerge"](corridor, 1);
    expect(view["drawNodeMergePreview"].target).toBe(second);
    first.setData(48, -16);
    view["previewDrawNodeMerge"](corridor, 1);
    expect(view["drawNodeMergePreview"]).toBeNull();
    second.setData(208, 208);

    const third = new Vec2D(240, 208);
    corridor.points.splice(3, 0, third);
    corridor.pathNodeIds.splice(2, 0, null);
    first.setData(third.getX(), third.getY());
    view["previewDrawNodeMerge"](corridor, 1);
    expect(view["drawNodeMergePreview"].target).toBe(third);
    view["restoreDrawNodeMergePreview"]();
    corridor.points.splice(3, 1);
    corridor.pathNodeIds.splice(2, 1);

    first.setData(second.getX(), second.getY());
    corridor.points.splice(2, 0, new Vec2D(200, 200));
    corridor.pathNodeIds.splice(1, 0, 12345);
    view["previewDrawNodeMerge"](corridor, 1);
    expect(view["drawNodeMergePreview"]).toBeNull();
  });

  it("updates the corridor geometry during DrawNode creation and persists it on release", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const points = [new Vec2D(0, 0), new Vec2D(300, 0)];
    const corridor: Parameters<(typeof view)["renderInteractionPaths"]>[0][number] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[1].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [],
      sections: [],
    };
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    view["getCorridorPath"] = () => "M0,0 L300,0 L300,20 L0,20 Z";
    view["findNodeContainingPosition"] = () => null;
    const render = jasmine.createSpy("renderCorridors");
    const persist = jasmine.createSpy("persistTopology");
    view["renderCorridors"] = render;
    view["persistTopology"] = persist;
    spyOn(editorView, "refreshAfterCorridorChange");
    const grid = spyOn(editorView, "setDragGridVisible");
    view["renderInteractionPaths"]([corridor]);
    const path = svgElement.querySelector("path.corridor-hit-area");
    const bounds = svgElement.getBoundingClientRect();
    path.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 10,
        button: 0,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 42,
        buttons: 1,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds).toEqual([]);
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 80,
        buttons: 1,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds).toEqual([null]);
    expect(corridor.points[1].getY()).toBeGreaterThan(10);
    expect(render).toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
    expect(editorView.refreshAfterCorridorChange).not.toHaveBeenCalled();
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 41,
        buttons: 1,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds).toEqual([]);
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 80,
        buttons: 1,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds).toEqual([null]);
    expect(grid).toHaveBeenCalledWith(true);
    const previewPosition = corridor.points[1].toPointDto();
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: bounds.left + 100,
        clientY: bounds.top + 80,
        button: 0,
        view: window,
      }),
    );
    expect(persist).toHaveBeenCalledTimes(1);
    expect(corridor.points[1].toPointDto()).toEqual(previewPosition);
    expect(grid).toHaveBeenCalledWith(false);
    expect(editorView.refreshAfterCorridorChange).toHaveBeenCalledTimes(1);

    view["findNodeContainingPosition"] = () => nodeService.getNodeFromId(0);
    path.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        clientX: bounds.left + 150,
        clientY: bounds.top + 10,
        button: 0,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: bounds.left + 150,
        clientY: bounds.top + 80,
        buttons: 1,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds.length).toBe(2);
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: bounds.left + 150,
        clientY: bounds.top + 80,
        button: 0,
        view: window,
      }),
    );
    expect(corridor.pathNodeIds.length).toBe(1);
    expect(persist).toHaveBeenCalledTimes(1);
    svgElement.remove();
  });

  it("previews and merges a newly drawn corridor point with an adjacent DrawNode on release", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const sections = [1, 2].map((id) => trainrunSectionService.getTrainrunSectionFromId(id));
    const view = editorView.corridorView;
    view["active"] = true;
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const corridor = view["findCorridorForEdge"](
      sections[0].getSourceNodeId(),
      sections[0].getTargetNodeId(),
    );
    const target = new Vec2D(720, 496);
    corridor.points.splice(1, 0, target);
    corridor.pathNodeIds.splice(0, 0, null);
    view["drawNodeMembership"].set(target, {shared: false, trainrunSectionIds: [1]});
    view["persistTopology"]();
    undoService.recordCurrentVersion();
    const before = structuredClone(dataService.getTopologyData());
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    view.setInteractionGroup(d3.select<SVGSVGElement, undefined>(svg).append("g"));
    view["findNodeContainingPosition"] = () => null;
    view["getCorridorPath"] = () => "M0,0 L1200,0 L1200,900 L0,900 Z";
    view["renderCorridors"] = () => view["applyCorridorRoutes"]();
    spyOn(view, "getDragScreenPosition").and.callFake((position) => position.copy());
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() =>
      undoService.recordCurrentVersion(),
    );
    const outline = spyOn(editorView, "showDragSnapOutline");
    view["renderInteractionPaths"]([corridor]);
    const path = svg.querySelector<SVGPathElement>("path.corridor-hit-area");
    const bounds = svg.getBoundingClientRect();
    const event = (type: string, x: number, y: number) =>
      new MouseEvent(type, {
        bubbles: true,
        clientX: bounds.left + x,
        clientY: bounds.top + y,
        button: 0,
        buttons: type === "mousemove" ? 1 : 0,
        view: window,
      });
    try {
      path.dispatchEvent(event("mousedown", 450, 180));
      window.dispatchEvent(event("mousemove", 720, 464));
      expect(view["drawNodeMergePreview"]?.target).toBe(target);
      expect(outline).toHaveBeenCalled();
      expect(corridor.pathNodeIds.filter((id) => id === null)).toHaveSize(2);
      expect(view["getDrawNodeMembership"](target).trainrunSectionIds).toEqual([1]);
      expect(dataService.getTopologyData()).toEqual(before);
      window.dispatchEvent(event("mousemove", 950, 700));
      expect(view["drawNodeMergePreview"]).toBeNull();
      window.dispatchEvent(event("mousemove", 720, 464));
      window.dispatchEvent(event("mouseup", 720, 464));
      expect(corridor.pathNodeIds.filter((id) => id === null)).toHaveSize(1);
      expect(view["getDrawNodeMembership"](target).trainrunSectionIds).toEqual([1, 2]);
      undoService.undo();
      const segment = (topology: CorridorSegmentTopologyDto) =>
        topology.corridorSegments.find(
          (item) =>
            item.sourceNodeId === corridor.sourceNodeId &&
            item.targetNodeId === corridor.targetNodeId,
        );
      expect(segment(dataService.getTopologyData())).toEqual(segment(before));
    } finally {
      svg.remove();
    }
  });

  it("snaps a moved DrawNode on release and records only the completed drag for undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    const trackControls = d3.select<SVGSVGElement, undefined>(svgElement).append("g");
    view.setTrackControlGroup(trackControls);
    const trackControl = trackControls
      .append("g")
      .datum({key: "0:1:0", corridorKey: "0:1"})
      .attr("class", "corridor-track-control")
      .node();
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view["findNodeContainingPosition"] = () => null;
    const corridor = view["findCorridorForEdge"](0, 1);
    view["insertDrawNode"](corridor, new Vec2D(150, 160));
    const beforeDrag = structuredClone(dataService.getTopologyData());
    const record = spyOn(undoService, "recordCurrentVersion").and.callThrough();
    const drawNode = svgElement.querySelector("g.corridor-drawnode");
    expect(drawNode.querySelector("rect").getAttribute("rx")).toBe(`${NODE_ROUND_EDGE_SIZE}`);

    drawNode.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        clientX: 150,
        clientY: 160,
        button: 0,
        view: window,
      }),
    );
    expect(trackControl.classList.contains("drag-suppressed")).toBeTrue();
    expect(view["draggedDrawNodeSegment"].key).toBe("0:1");
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 211,
        clientY: 197,
        buttons: 1,
        view: window,
      }),
    );
    expect(dataService.getTopologyData()).toEqual(beforeDrag);
    expect(record).not.toHaveBeenCalled();
    const previewPosition = corridor.points[1].toPointDto();
    const outline = spyOn(editorView, "showDragSnapOutline").and.callThrough();
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 211,
        clientY: 197,
        buttons: 1,
        view: window,
      }),
    );
    const [outlineX, outlineY, outlineWidth, outlineHeight] = outline.calls.mostRecent().args;
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: 211,
        clientY: 197,
        button: 0,
        view: window,
      }),
    );
    expect(trackControl.classList.contains("drag-suppressed")).toBeFalse();
    expect(view["draggedDrawNodeSegment"]).toBeNull();

    const point = corridor.points[1];
    expect(previewPosition).not.toEqual(point.toPointDto());
    expect(point.getX()).toBe(outlineX + outlineWidth / 2);
    expect(point.getY()).toBe(outlineY + outlineHeight / 2);
    expect((point.getX() - NODE_MIN_WIDTH / 2) % NODE_POSITION_BASIC_RASTER).toBe(0);
    expect((point.getY() - NODE_POSITION_BASIC_RASTER / 2) % NODE_POSITION_BASIC_RASTER).toBe(0);
    expect(dataService.getTopologyData()).not.toEqual(beforeDrag);
    expect(record).toHaveBeenCalledTimes(1);
    undoService.undo();
    expect(dataService.getTopologyData()).toEqual(beforeDrag);
    svgElement.remove();
  });

  it("couples DrawNodes only when their corridor is selected", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    nodeService.changeNodePosition(
      target.getId(),
      source.getPositionX() + 700,
      source.getPositionY() + 400,
      false,
      false,
    );
    const start = view["nodeCenter"](source).toPointDto();
    const end = view["nodeCenter"](target).toPointDto();
    const points = [
      {x: start.x, y: start.y + 200},
      {x: start.x + 400, y: start.y + 200},
      {x: start.x + 400, y: end.y},
    ];
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: source.getId(),
          targetNodeId: target.getId(),
          sourcePosition: start,
          targetPosition: end,
          drawNodes: points,
          manual: true,
        },
      ],
    });

    view["currentTrainrunSections"] = [];
    view["updateCorridors"]([]);
    undoService.recordCurrentVersion();
    const before = structuredClone(dataService.getTopologyData());
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    view["renderCorridors"] = () => view["renderDrawNodes"]();
    view["findNodeContainingPosition"] = () => null;
    view.setActive(true);
    [
      {selected: false, drop: false},
      {selected: true, drop: false},
      {selected: true, drop: true},
    ].forEach(({selected, drop}) => {
      view["updateCorridors"]([]);
      const corridor = view["findCorridorForEdge"](source.getId(), target.getId());
      view["selectedCorridorKey"] = selected ? corridor.key : null;
      view["renderDrawNodes"]();
      const drawNode = svgElement.querySelectorAll("g.corridor-drawnode")[1];
      drawNode.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true,
          clientX: points[1].x,
          clientY: points[1].y,
          button: 0,
          view: window,
        }),
      );
      window.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: points[1].x + 40,
          clientY: points[1].y + 60,
          buttons: 1,
          view: window,
        }),
      );
      const deltaX = 40;
      const deltaY = 60;
      expect(corridor.points[1].toPointDto()).toEqual({
        x: points[0].x,
        y: points[0].y + (selected ? deltaY : 0),
      });
      expect(corridor.points[2].toPointDto()).toEqual({x: points[1].x + 40, y: points[1].y + 60});
      expect(corridor.points[3].toPointDto()).toEqual({
        x: points[2].x + (selected ? deltaX : 0),
        y: points[2].y,
      });
      if (drop) {
        view["findNodeContainingPosition"] = () => nodeService.getNodeFromId(source.getId());
      }
      window.dispatchEvent(
        new MouseEvent("mouseup", {
          bubbles: true,
          clientX: points[1].x + 40,
          clientY: points[1].y + 60,
          button: 0,
          view: window,
        }),
      );
      expect(dataService.getTopologyData()).not.toEqual(before);
      if (drop) {
        expect(dataService.getTopologyData().corridorSegments[0].drawNodes).toEqual([
          jasmine.objectContaining(points[0]),
          jasmine.objectContaining(points[2]),
        ]);
      } else if (!selected) {
        expect(dataService.getTopologyData().corridorSegments[0].drawNodes[0]).toEqual(
          jasmine.objectContaining(points[0]),
        );
        expect(dataService.getTopologyData().corridorSegments[0].drawNodes[2]).toEqual(
          jasmine.objectContaining(points[2]),
        );
      }
      undoService.undo();
      expect(dataService.getTopologyData()).toEqual(before);
    });
    window.removeEventListener("keydown", view["onKeyDown"], true);
    svgElement.remove();
  });

  it("allows adjacent DrawNodes to align when a selected corridor is reshaped", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const points = [new Vec2D(0, 0), new Vec2D(100, 100), new Vec2D(132, 300), new Vec2D(400, 400)];
    const corridor = view["createCorridor"](source.getId(), target.getId());
    corridor.points = points.map((point) => point.copy());
    corridor.pathNodeIds = [null, null];

    view["moveDrawNode"](corridor, 2, points, new Vec2D(100, 300));

    expect(corridor.points[1].getX()).toBe(100);
    expect(corridor.points[2].getX()).toBe(100);
    expect(corridor.points[0]).toEqual(points[0]);
    expect(corridor.points[3]).toEqual(points[3]);
  });

  it("aligns horizontal and vertical neighbors from either side without moving the neighbor", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const source = nodeService.getNodeFromId(0);
    const target = nodeService.getNodeFromId(1);
    const cases = [
      {first: [100, 100], second: [132, 300], dragged: 2, position: [100, 300]},
      {first: [100, 100], second: [132, 300], dragged: 1, position: [132, 100]},
      {first: [100, 100], second: [300, 132], dragged: 2, position: [300, 100]},
      {first: [100, 100], second: [300, 132], dragged: 1, position: [100, 132]},
    ];
    cases.forEach(({first, second, dragged, position}) => {
      const points = [
        new Vec2D(0, 0),
        new Vec2D(first[0], first[1]),
        new Vec2D(second[0], second[1]),
        new Vec2D(400, 400),
      ];
      const corridor = view["createCorridor"](source.getId(), target.getId());
      corridor.points = points.map((point) => point.copy());
      corridor.pathNodeIds = [null, null];
      view["moveDrawNode"](corridor, dragged, points, new Vec2D(position[0], position[1]));
      const neighbor = dragged === 1 ? 2 : 1;
      expect(corridor.points[neighbor]).toEqual(points[neighbor]);
      expect(corridor.points[dragged].toPointDto()).toEqual({x: position[0], y: position[1]});
    });
  });

  it("moves a coupled neighbor after alignment without jumping", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const corridor = view["createCorridor"](0, 1);
    const points = [new Vec2D(0, 0), new Vec2D(100, 100), new Vec2D(132, 300), new Vec2D(400, 400)];
    corridor.points = points.map((point) => point.copy());
    corridor.pathNodeIds = [null, null];
    view["moveDrawNode"](corridor, 2, points, new Vec2D(92, 300));
    expect(corridor.points[1].getX()).toBe(92);
    expect(corridor.points[2].getX()).toBe(92);

    view["moveDrawNode"](corridor, 2, points, new Vec2D(140, 300));
    expect(corridor.points[1].getX()).toBe(108);
    expect(corridor.points[2].getX()).toBe(140);
  });

  it("keeps the train line straight after aligning adjacent DrawNodes", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    corridor.points.splice(1, 0, new Vec2D(500, 300), new Vec2D(532, 500));
    corridor.pathNodeIds.splice(0, 0, null, null);
    const original = corridor.points.map((point) => point.copy());
    view["moveDrawNode"](corridor, 2, original, new Vec2D(500, 500));
    view["applyCorridorRoutes"]();
    const link = view["trainrunDisplayPaths"]
      .get(section.getId())
      .find((part) => part.key === "link-1");
    expect(link.points.every((point) => point.getX() === link.points[0].getX()))
      .withContext(JSON.stringify(link.points.map((point) => point.toPointDto())))
      .toBeTrue();
  });

  it("keeps adjacent DrawNodes aligned after a selected-corridor drag, snap and undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    const section = trainrunSectionService.getTrainrunSectionFromId(1);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = [section];
    view["updateCorridors"]([section]);
    const corridor = view["findCorridorForEdge"](
      section.getSourceNodeId(),
      section.getTargetNodeId(),
    );
    corridor.points.splice(1, 0, new Vec2D(496, 304), new Vec2D(528, 496));
    corridor.pathNodeIds.splice(0, 0, null, null);
    view["persistTopology"]();
    undoService.recordCurrentVersion();
    const before = structuredClone(dataService.getTopologyData());
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    view["renderCorridors"] = () => {
      view["applyCorridorRoutes"]();
      view["renderDrawNodes"]();
    };
    view["findNodeContainingPosition"] = () => null;
    view["selectedCorridorKey"] = corridor.key;
    view["renderCorridors"]();
    const firstLayout = view["drawNodeLayouts"].get(`${corridor.key}:1`);
    const secondLayout = view["drawNodeLayouts"].get(`${corridor.key}:2`);
    expect(firstLayout.width).not.toBe(secondLayout.width);
    svgElement.querySelectorAll("g.corridor-drawnode")[1].dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        clientX: 528,
        clientY: 496,
        button: 0,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 496,
        clientY: 496,
        buttons: 1,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: 496,
        clientY: 496,
        button: 0,
        view: window,
      }),
    );
    expect(corridor.points[1].getX()).toBe(496);
    expect(corridor.points[2].getX()).toBe(496);
    const link = view["trainrunDisplayPaths"]
      .get(section.getId())
      .find((part) => part.key === "link-1");
    expect(link.points.every((point) => point.getX() === link.points[0].getX())).toBeTrue();
    undoService.undo();
    const restoredSegment = dataService
      .getTopologyData()
      .corridorSegments.find(
        (segment) =>
          segment.sourceNodeId === corridor.sourceNodeId &&
          segment.targetNodeId === corridor.targetNodeId,
      );
    const originalSegment = before.corridorSegments.find(
      (segment) =>
        segment.sourceNodeId === corridor.sourceNodeId &&
        segment.targetNodeId === corridor.targetNodeId,
    );
    expect(restoredSegment).toEqual(originalSegment);
    svgElement.remove();
  });

  it("snaps moved DrawNodes after a shift-drag of the corridor", () => {
    const view = editorView.corridorView;
    const points = [new Vec2D(0, 0), new Vec2D(150, 100), new Vec2D(250, 100), new Vec2D(400, 0)];
    const corridor: Parameters<(typeof view)["renderInteractionPaths"]>[0][number] = {
      key: "0:1",
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: points[0].toPointDto(),
      targetPosition: points[3].toPointDto(),
      drawNodes: [],
      points,
      pathNodeIds: [null, null],
      sections: [],
    };
    const svgElement = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svgElement);
    view.setInteractionGroup(
      d3
        .select<SVGSVGElement, undefined>(svgElement)
        .selectAll<SVGGElement, undefined>("g")
        .data([undefined])
        .join("g"),
    );
    view["getCorridorPath"] = () => "M0,0 L400,0 L400,20 L0,20 Z";
    view["wasDroppedOnCanvas"] = () => false;
    view["renderCorridors"] = () => {};
    view["persistTopology"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    view["renderInteractionPaths"]([corridor]);
    svgElement.querySelector("path.corridor-hit-area").dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        clientX: 100,
        clientY: 10,
        button: 0,
        shiftKey: true,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: 117,
        clientY: 35,
        buttons: 1,
        shiftKey: true,
        view: window,
      }),
    );
    window.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        clientX: 117,
        clientY: 35,
        button: 0,
        shiftKey: true,
        view: window,
      }),
    );
    points.slice(1, 3).forEach((point) => {
      expect((point.getX() - NODE_MIN_WIDTH / 2) % NODE_POSITION_BASIC_RASTER).toBe(0);
      expect((point.getY() - NODE_POSITION_BASIC_RASTER / 2) % NODE_POSITION_BASIC_RASTER).toBe(0);
    });
    expect(editorView.refreshAfterCorridorChange).toHaveBeenCalledTimes(1);
    svgElement.remove();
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
    let topology: CorridorSegmentTopologyDto = {
      corridorSegments: [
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
        width: 10,
        height: 32,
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
      topology.corridorSegments.map(({sourceNodeId, targetNodeId}) => [sourceNodeId, targetNodeId]),
    ).toEqual([
      [0, 1],
      [3, 2],
    ]);
  });

  it("places the white draggable transition above other handles at the corridor band's midpoint", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const points = nodes.map(
      (node) =>
        new Vec2D(
          node.getPositionX() + node.getNodeWidth() / 2,
          node.getPositionY() + node.getNodeHeight() / 2,
        ),
    );
    const corridor = {
      ...view["createCorridor"](0, 2),
      key: "0:1:2",
      points,
      pathNodeIds: [1],
      pathPoints: [{nodeId: 1, position: points[1].toPointDto()}],
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const group = d3
      .select<SVGSVGElement, undefined>(svg)
      .selectAll<SVGGElement, undefined>("g")
      .data([undefined])
      .join("g");
    view["handleGroup"] = group;
    view["selectedCorridorKey"] = corridor.key;
    const route = view["getCorridorNodeBands"](corridor)[0].route;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute(
      "d",
      route.map((point, index) => `${index ? "L" : "M"}${point.getX()},${point.getY()}`).join(""),
    );
    const midpoint = path.getPointAtLength(path.getTotalLength() / 2);
    view["renderTransitionPins"]([corridor]);
    group.append("rect").attr("class", "other-handle");
    view["renderTransitionPins"]([corridor]);

    const pin = svg.querySelector<SVGPolygonElement>("polygon.corridor-transition-pin");
    expect(nodes[1].isNonStopNode()).toBeFalse();
    expect(pin).not.toBeNull();
    expect(pin.getAttribute("fill")).toBe("#ffffff");
    const hitArea = svg.querySelector<SVGCircleElement>("circle.corridor-transition-pin-hit-area");
    expect(Number(hitArea.getAttribute("cx"))).toBeCloseTo(midpoint.x, 3);
    expect(Number(hitArea.getAttribute("cy"))).toBeCloseTo(midpoint.y, 3);
    expect(Number(hitArea.getAttribute("cy"))).not.toBe(points[1].getY());
    expect(group.node().lastElementChild).toBe(pin);
    hitArea.dispatchEvent(new MouseEvent("mouseover", {bubbles: true}));
    expect(pin.classList.contains("hover")).toBeTrue();
    hitArea.dispatchEvent(new MouseEvent("click", {bubbles: true}));
    expect(view["selectedCorridorKey"]).toBe(corridor.key);
  });

  it("merges through trains and asks before deleting sections ending at the intermediate node", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](
      view["currentTrainrunSections"].filter((section) => section.getId() !== 2),
    );
    const corridor = view["corridors"].get("0:1:2");
    expect(corridor).toBeDefined();
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() => {
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
      view["updateCorridors"](view["currentTrainrunSections"]);
      undoService.recordCurrentVersion();
    });
    const dialogs: ConfirmationDialogParameter[] = [];
    uiInteractionService.confirmationDiagramDialog.subscribe((parameter) =>
      dialogs.push(parameter),
    );
    undoService.recordCurrentVersion();

    view["mergePathNode"](corridor, 1);
    expect(dialogs).toHaveSize(1);
    dialogs[0].subject.next(false);
    expect(trainrunSectionService.getTrainrunSections()).toHaveSize(8);
    expect(nodeService.getNodeFromId(1)).toBeDefined();

    view["mergePathNode"](corridor, 1);
    dialogs[1].subject.next(true);
    const direct = trainrunSectionService
      .getTrainrunSections()
      .filter(
        (section) =>
          [section.getSourceNodeId(), section.getTargetNodeId()].sort().join(":") === "0:2",
      );
    expect(direct).toHaveSize(2);
    expect(trainrunSectionService.getTrainrunSections()).toHaveSize(5);
    expect(nodeService.getNodeFromId(1)).toBeDefined();
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.find(
          (segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 2,
        )?.manual,
    ).toBeTrue();

    undoService.undo();
    expect(trainrunSectionService.getTrainrunSections()).toHaveSize(8);
    expect(
      dataService
        .getTopologyData()
        .corridorSegments.some(
          (segment) => segment.sourceNodeId === 0 && segment.targetNodeId === 1,
        ),
    ).toBeTrue();
  });

  it("merges a continuous corridor and preserves the draw nodes on both segments", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(2, false);
    const view = editorView.corridorView;
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const positions = nodes.map((node) => ({
      x: node.getPositionX() + node.getNodeWidth() / 2,
      y: node.getPositionY() + node.getNodeHeight() / 2,
    }));
    dataService.setTopologyData({
      corridorSegments: [
        {
          sourceNodeId: 0,
          targetNodeId: 1,
          sourcePosition: positions[0],
          targetPosition: positions[1],
          drawNodes: [{x: 100, y: 120}],
          manual: true,
        },
        {
          sourceNodeId: 1,
          targetNodeId: 2,
          sourcePosition: positions[1],
          targetPosition: positions[2],
          drawNodes: [{x: 200, y: 220}],
        },
      ],
    });
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["corridors"].get("0:1:2");
    const nodePointIndex = corridor.pathNodeIds.indexOf(1) + 1;
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange").and.callFake(() => {
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
      view["updateCorridors"](view["currentTrainrunSections"]);
    });
    const confirm = spyOn(uiInteractionService, "showConfirmationDiagramDialog").and.callThrough();

    view["mergePathNode"](corridor, nodePointIndex);

    expect(confirm).not.toHaveBeenCalled();
    const segment = dataService
      .getTopologyData()
      .corridorSegments.find((item) => item.sourceNodeId === 0 && item.targetNodeId === 2);
    expect(segment.manual).toBeTrue();
    expect(segment.drawNodes.map(({x, y}) => ({x, y}))).toEqual([
      {x: 100, y: 120},
      {x: 200, y: 220},
    ]);
    expect(
      trainrunSectionService
        .getTrainrunSections()
        .filter(
          (section) =>
            [section.getSourceNodeId(), section.getTargetNodeId()].sort().join(":") === "0:2",
        ),
    ).toHaveSize(2);
    expect(nodeService.getNodeFromId(1)).toBeDefined();
  });

  it("reattaches both sides and retains the original train transition stop states", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(2, false);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["corridors"].get("0:1:2");
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    nodeService.getNodeFromId(1).getTransition(3).setIsNonStopTransit(true);
    const destination = nodeService.addNodeWithPosition(600, 600, "D", "D", [], false);

    expect(view["reattachPathNode"](corridor, 1, destination))
      .withContext("reattachment")
      .toBeTrue();

    const movedNode = destination;
    const first = trainrunSectionService.getTrainrunSectionFromId(0);
    const second = trainrunSectionService.getTrainrunSectionFromId(3);
    expect(movedNode.getTransition(first.getId()).getIsNonStopTransit()).toBeFalse();
    expect(movedNode.getTransition(second.getId()).getIsNonStopTransit())
      .withContext("non-stop transition")
      .toBeTrue();
    expect(
      first.getSourceNodeId() === destination.getId() ||
        first.getTargetNodeId() === destination.getId(),
    ).toBeTrue();
    expect(nodeService.getNodeFromId(1)).toBeDefined();
  });

  it("restores corridor segments and train sections after repeated transition reattachment and undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    trainrunSectionService.deleteTrainrunSection(2, false);
    const destination = nodeService.addNodeWithPosition(600, 600, "D", "D", [], false);
    trainrunSectionService.trainrunSectionsUpdated();
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    const sectionsSubscription = trainrunSectionService.trainrunSections.subscribe((sections) => {
      view["currentTrainrunSections"] = sections;
      view["updateCorridors"](sections);
    });
    const loadSubscription = dataService.getNetzgrafikLoadedInfo().subscribe((info) => {
      if (info.load) {
        view["updateCorridors"]([]);
      }
    });
    undoService.recordCurrentVersion();
    const before = structuredClone(dataService.getNetzgrafikDto());
    for (let attempt = 0; attempt < 2; attempt++) {
      const corridor = view["corridors"].get("0:1:2");
      const currentDestination = nodeService.getNodeFromId(destination.getId());
      expect(view["reattachPathNode"](corridor, 1, currentDestination)).toBeTrue();
      undoService.undo();
      expect(dataService.getNetzgrafikDto().topology).toEqual(before.topology);
      expect(trainrunSectionService.getDtos()).toEqual(before.trainrunSections);
    }
    sectionsSubscription.unsubscribe();
    loadSubscription.unsubscribe();
  });

  it("refuses to reattach a corridor to a node already used by one of its trains", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const warning = spyOn(logService, "warn");
    trainrunSectionService.deleteTrainrunSection(2, false);
    const view = editorView.corridorView;
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const corridor = view["corridors"].get("0:1:2");
    const sectionsBefore = dataService.getNetzgrafikDto().trainrunSections;
    view["renderCorridors"] = () => {};

    expect(view["reattachPathNode"](corridor, 1, nodeService.getNodeFromId(3))).toBeFalse();
    expect(warning).toHaveBeenCalledWith(jasmine.stringMatching("already passes"));
    expect(dataService.getNetzgrafikDto().trainrunSections).toEqual(sectionsBefore);
  });

  it("refuses to delete occupied segments even when the displayed sections are stale", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const notification = jasmine.createSpyObj<SbbNotificationToast>("notification", ["open"]);
    new LogNotificationToastComponent(notification, logService);
    const view = editorView.corridorView;
    const nodes = [0, 1, 2].map((id) => nodeService.getNodeFromId(id));
    const points = nodes.map((node) => new Vec2D(node.getPositionX(), node.getPositionY()));
    let topology: CorridorSegmentTopologyDto = {
      corridorSegments: [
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
    view["currentTrainrunSections"] = [];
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
    view["deleteCorridorEdges"](new Set(["0:1"]));
    expect(editorView.deleteTrainrunSection).not.toHaveBeenCalled();
    expect(topology.corridorSegments.length).toBe(2);
    expect(notification.open).toHaveBeenCalledWith(jasmine.stringMatching("used by trains"), {
      duration: 3000,
      type: "warn",
      verticalPosition: "top",
    });
    expect(editorView.refreshAfterCorridorChange).not.toHaveBeenCalled();
  });

  it("deletes all segments of an empty corridor group without deleting trains", () => {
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
    let topology: CorridorSegmentTopologyDto = {
      corridorSegments: [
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
    spyOn(trainrunSectionService, "getTrainrunSections").and.returnValue([]);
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
    view["deleteCorridor"](corridor);
    expect(editorView.deleteTrainrunSection).not.toHaveBeenCalled();
    expect(topology.corridorSegments).toEqual([]);
  });

  it("does not partially delete a group containing an occupied corridor segment", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const warning = spyOn(logService, "warn");
    const view = editorView.corridorView;
    let topology: CorridorSegmentTopologyDto = {corridorSegments: []};
    editorView.bindTopologyData(
      () => topology,
      (next) => {
        dataService.setTopologyData(next);
        topology = dataService.getTopologyData();
      },
    );
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    editorView.setTopologyData({
      corridorSegments: [
        ...topology.corridorSegments,
        {
          sourceNodeId: 0,
          targetNodeId: 2,
          sourcePosition: {x: 0, y: 0},
          targetPosition: {x: 100, y: 0},
          drawNodes: [],
          manual: true,
        },
      ],
    });
    view["renderCorridors"] = () => {};
    spyOn(editorView, "refreshAfterCorridorChange");
    editorView.deleteTrainrunSection = (section) => {
      trainrunSectionService.deleteTrainrunSection(section.getId());
      view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    };
    const beforeSections = structuredClone(trainrunSectionService.getDtos());
    const beforeTopology = structuredClone(topology);
    expect(topology.corridorSegments.some((segment) => segment.targetNodeId === 2)).toBeTrue();
    view["deleteCorridorEdges"](new Set(["0:1", "0:2"]));
    expect(trainrunSectionService.getDtos()).toEqual(beforeSections);
    expect(topology).toEqual(beforeTopology);
    expect(warning).toHaveBeenCalledWith(jasmine.stringMatching("used by trains"));
  });

  it("undoes corridor edits with Ctrl+Z from the editor toolbar, but not text inputs or readonly variants", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    undoService.recordCurrentVersion();
    const initialTopology = structuredClone(dataService.getTopologyData());
    const view = editorView.corridorView;
    const writable = spyOn(
      editorView.trainrunSectionPreviewLineView,
      "getVariantIsWritable",
    ).and.returnValue(true);
    const segment: CorridorSegmentTopologyDto["corridorSegments"][number] = {
      sourceNodeId: 0,
      targetNodeId: 1,
      sourcePosition: {x: 0, y: 0},
      targetPosition: {x: 100, y: 0},
      drawNodes: [],
    };
    dataService.setTopologyData({corridorSegments: [segment]});
    editorView.refreshAfterCorridorChange();
    dataService.setTopologyData({corridorSegments: [{...segment, drawNodes: [{x: 50, y: 20}]}]});
    editorView.refreshAfterCorridorChange();

    view.setActive(true);
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyY", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes.length).toBe(1);
    input.remove();
    writable.and.returnValue(false);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyY", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes.length).toBe(1);
    writable.and.returnValue(true);
    const toolbar = document.createElement("sbb-editor-menu");
    const button = document.createElement("button");
    toolbar.appendChild(button);
    document.body.appendChild(toolbar);
    button.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyY", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData().corridorSegments[0].drawNodes).toEqual([]);
    toolbar.remove();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyZ", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData()).toEqual(initialTopology);
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("undoes adding and removing a corridor DrawNode as separate edits", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    const sections = trainrunSectionService.getTrainrunSections();
    view["currentTrainrunSections"] = sections;
    view["updateCorridors"](sections);
    view["renderCorridors"] = () => {};
    undoService.recordCurrentVersion();
    const originalTopology = structuredClone(dataService.getTopologyData());
    const corridor = view["findCorridorForEdge"](0, 1);
    view["insertDrawNode"](corridor, new Vec2D(100, 100));
    const withDrawNode = structuredClone(dataService.getTopologyData());
    spyOn(editorView.trainrunSectionPreviewLineView, "getVariantIsWritable").and.returnValue(true);
    view.setActive(true);
    view["selectedCorridorKey"] = corridor.key;
    view["selectedDrawNodeKey"] = `${corridor.key}:1`;
    view["hoveredDrawNodeKey"] = null;
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Delete", bubbles: true}));
    expect(dataService.getTopologyData()).not.toEqual(withDrawNode);

    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyY", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData()).toEqual(withDrawNode);
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {key: "z", code: "KeyY", ctrlKey: true, bubbles: true}),
    );
    expect(dataService.getTopologyData()).toEqual(originalTopology);
    window.removeEventListener("keydown", view["onKeyDown"], true);
  });

  it("removes a newly drawn corridor after repeating a draw and undo", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    const sectionsSubscription = trainrunSectionService.trainrunSections.subscribe((sections) => {
      view["currentTrainrunSections"] = sections;
      view["updateCorridors"](sections);
    });
    const before = structuredClone(dataService.getTopologyData());
    undoService.recordCurrentVersion();

    for (let attempt = 0; attempt < 2; attempt++) {
      expect(view["findCorridorForEdge"](0, 2)).toBeNull();
      view["previewStartNodeId"] = 0;
      view.finishPreviewLine(nodeService.getNodeFromId(2));
      expect(view["findCorridorForEdge"](0, 2)).not.toBeNull();
      undoService.undo();
      expect(dataService.getTopologyData()).toEqual(before);
      expect(view["findCorridorForEdge"](0, 2)).toBeNull();
    }
    sectionsSubscription.unsubscribe();
  });

  it("deletes a newly drawn empty corridor without changing the trainrun sections", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const view = editorView.corridorView;
    view["renderCorridors"] = () => {};
    view["currentTrainrunSections"] = trainrunSectionService.getTrainrunSections();
    view["updateCorridors"](view["currentTrainrunSections"]);
    const originalSections = structuredClone(trainrunSectionService.getDtos());
    expect(view["findCorridorForEdge"](0, 2)).toBeNull();

    view["previewStartNodeId"] = 0;
    view.finishPreviewLine(nodeService.getNodeFromId(2));
    expect(view["findCorridorForEdge"](0, 2)).not.toBeNull();
    view["deleteCorridorEdges"](new Set(["0:2"]));

    expect(view["findCorridorForEdge"](0, 2)).toBeNull();
    expect(trainrunSectionService.getDtos()).toEqual(originalSections);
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
