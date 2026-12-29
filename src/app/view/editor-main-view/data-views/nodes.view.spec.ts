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
import {NetzgrafikUnitTesting} from "../../../../integration-testing/netzgrafik.unit.testing";
import {EditorMainViewComponent} from "../editor-main-view.component";
import {EditorView} from "./editor.view";
import {NodesView} from "./nodes.view";
import {LevelOfDetailService} from "../../../services/ui/level.of.detail.service";
import {ViewportCullService} from "../../../services/ui/viewport.cull.service";
import {PositionTransformationService} from "../../../services/util/position.transformation.service";
import {AutoLayoutService} from "../../../services/util/auto-layout.service";
import * as d3 from "d3";
import {Vec2D} from "../../../utils/vec2D";
import {EditorMode} from "../../editor-menu/editor-mode";
import {NodeViewObject} from "./nodeViewObject";

describe("Nodes-View", () => {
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

  it("nodesView construction test", () => {
    dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
    const nodesView = new NodesView(editorView);
    nodesView.createViewNodeDataObjects(nodeService.getNodes());
  });

  [EditorMode.NetzgrafikEditing, EditorMode.CorridorEditing].forEach((mode) => {
    it(`moves nodes smoothly and snaps on release in mode ${mode}`, () => {
      dataService.loadNetzgrafikDto(NetzgrafikUnitTesting.getUnitTestNetzgrafik());
      const node = nodeService.getNodeFromId(0);
      node.setPosition(0, 0);
      const view = new NodesView(editorView);
      editorView.editorMode = mode;
      const grid = spyOn(editorView, "setDragGridVisible");
      const outline = spyOn(editorView, "showDragSnapOutline");
      spyOn(editorView.svgMouseController, "getCurrentMousePosition").and.callFake(
        (event: MouseEvent) => new Vec2D(event.clientX, event.clientY),
      );
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      document.body.appendChild(svg);
      const element = document.createElementNS("http://www.w3.org/2000/svg", "g");
      svg.appendChild(element);
      d3.select<SVGElement, NodeViewObject>(element).datum({key: "", node}).call(view.draggable);
      try {
        element.dispatchEvent(
          new MouseEvent("mousedown", {bubbles: true, button: 0, view: window}),
        );
        window.dispatchEvent(
          new MouseEvent("mousemove", {bubbles: true, clientX: 20, buttons: 1, view: window}),
        );
        expect(node.getPositionX()).toBe(20);
        window.dispatchEvent(
          new MouseEvent("mousemove", {bubbles: true, clientX: 50, buttons: 1, view: window}),
        );
        expect(node.getPositionX()).toBe(50);
        expect(outline.calls.mostRecent().args[0]).toBe(64);
        window.dispatchEvent(
          new MouseEvent("mouseup", {bubbles: true, clientX: 50, button: 0, view: window}),
        );
        expect(node.getPositionX()).toBe(64);
        expect(grid.calls.allArgs()).toEqual([[true], [false]]);
      } finally {
        svg.remove();
      }
    });
  });
});
