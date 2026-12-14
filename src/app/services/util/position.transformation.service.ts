import {EventEmitter, Injectable} from "@angular/core";
import {TrainrunSectionService} from "../data/trainrunsection.service";
import {UiInteractionService} from "../ui/ui.interaction.service";
import {NodeService} from "../data/node.service";
import {NoteService} from "../data/note.service";
import {Vec2D} from "../../utils/vec2D";
import {Node} from "../../models/node.model";
import {ViewportCullService} from "../ui/viewport.cull.service";
import {
  NodeOperation,
  NoteOperation,
  Operation,
  OperationType,
} from "src/app/models/operation.model";
import {Note} from "../../models/note.model";

export interface DrawNodeAlignmentItem {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawNodeAlignmentHandler {
  getSelected(): DrawNodeAlignmentItem[];
  begin(): boolean;
  finish(positions: Map<string, Vec2D>): void;
}

@Injectable({
  providedIn: "root",
})
export class PositionTransformationService {
  constructor(
    private readonly trainrunSectionService: TrainrunSectionService,
    private readonly nodeService: NodeService,
    private readonly noteService: NoteService,
    private readonly uiInteractionService: UiInteractionService,
    private readonly viewportCullService: ViewportCullService,
  ) {}
  readonly operation = new EventEmitter<Operation>();
  drawNodeAlignmentHandler: DrawNodeAlignmentHandler | null = null;

  private scaleFullNetzgrafikArea(
    factor: number,
    zoomCenter: Vec2D,
    windowViewboxPropertiesMapKey: string,
  ): Vec2D {
    const scaleCenterCoordinates: Vec2D = this.computeScaleCenterCoordinates(
      zoomCenter,
      windowViewboxPropertiesMapKey,
    );
    const focalNode: Node = this.getFocalNode(scaleCenterCoordinates);

    this.nodeService.getNodes().forEach((n) => {
      let newPos = new Vec2D(
        (n.getPositionX() - scaleCenterCoordinates.getX()) * factor + scaleCenterCoordinates.getX(),
        (n.getPositionY() - scaleCenterCoordinates.getY()) * factor + scaleCenterCoordinates.getY(),
      );

      if (focalNode?.getId() === n.getId()) {
        const delta = Vec2D.sub(
          newPos,
          new Vec2D(focalNode.getPositionX(), focalNode.getPositionY()),
        );
        newPos = Vec2D.sub(newPos, delta);
      }
      n.setPosition(newPos.getX(), newPos.getY());
      this.operation.emit(new NodeOperation(OperationType.update, n));
    });

    this.noteService.getNotes().forEach((n) => {
      let newPos = new Vec2D(
        (n.getPositionX() - scaleCenterCoordinates.getX()) * factor + scaleCenterCoordinates.getX(),
        (n.getPositionY() - scaleCenterCoordinates.getY()) * factor + scaleCenterCoordinates.getY(),
      );

      if (focalNode?.getId() === n.getId()) {
        const delta = Vec2D.sub(
          newPos,
          new Vec2D(focalNode.getPositionX(), focalNode.getPositionY()),
        );
        newPos = Vec2D.sub(newPos, delta);
      }
      n.setPosition(newPos.getX(), newPos.getY());
      this.operation.emit(new NoteOperation(OperationType.update, n));
    });
    return scaleCenterCoordinates;
  }

  private computeScaleCenterCoordinates(
    zoomCenter: Vec2D,
    windowViewboxPropertiesMapKey: string,
  ): Vec2D {
    const vp = this.uiInteractionService.getViewboxProperties(windowViewboxPropertiesMapKey);
    const scaleCenterCoordinates = new Vec2D(
      vp.panZoomLeft + zoomCenter.getX() * vp.panZoomWidth,
      vp.panZoomTop + zoomCenter.getY() * vp.panZoomHeight,
    );

    return scaleCenterCoordinates;
  }

  private getFocalNode(scaleCenterCoordinates: Vec2D): Node {
    // get the node under the mouse cursor and update the scaleCenter
    const focalNode = this.nodeService
      .getNodes()
      .find(
        (n) =>
          scaleCenterCoordinates.getX() > n.getPositionX() &&
          scaleCenterCoordinates.getX() < n.getPositionX() + n.getNodeWidth() &&
          scaleCenterCoordinates.getY() > n.getPositionY() &&
          scaleCenterCoordinates.getY() < n.getPositionY() + n.getNodeHeight(),
      );
    return focalNode;
  }

  private scaleNetzgrafikSelectedNodesArea(
    factor: number,
    zoomCenter: Vec2D,
    nodes: Node[],
    notes: Note[],
    windowViewboxPropertiesMapKey: string,
  ): Vec2D {
    const scaleCenterCoordinates: Vec2D = this.computeScaleCenterCoordinates(
      zoomCenter,
      windowViewboxPropertiesMapKey,
    );
    const focalNode: Node = this.getFocalNode(scaleCenterCoordinates);

    if (!focalNode) {
      /*
       * if more than one node is selected (multi-selected nodes) transform the nodes with center of
       * mass
       */
      let centerOfMass = new Vec2D(0, 0);
      nodes.forEach((n) => {
        centerOfMass = Vec2D.add(
          centerOfMass,
          new Vec2D(
            n.getPositionX() + n.getNodeWidth() / 2.0,
            n.getPositionY() + n.getNodeHeight() / 2.0,
          ),
        );
      });
      centerOfMass = Vec2D.scale(centerOfMass, 1.0 / Math.max(1, nodes.length));

      scaleCenterCoordinates.setData(centerOfMass.getX(), centerOfMass.getY());
    }

    nodes.forEach((n) => {
      let newPos = new Vec2D(
        (n.getPositionX() + n.getNodeWidth() / 2.0 - scaleCenterCoordinates.getX()) * factor +
          scaleCenterCoordinates.getX() -
          n.getNodeWidth() / 2.0,
        (n.getPositionY() + n.getNodeHeight() / 2.0 - scaleCenterCoordinates.getY()) * factor +
          scaleCenterCoordinates.getY() -
          n.getNodeHeight() / 2.0,
      );

      if (focalNode?.getId() === n.getId()) {
        const delta = Vec2D.sub(
          newPos,
          new Vec2D(focalNode.getPositionX(), focalNode.getPositionY()),
        );
        newPos = Vec2D.sub(newPos, delta);
      }

      n.setPosition(newPos.getX(), newPos.getY());
      this.operation.emit(new NodeOperation(OperationType.update, n));
    });

    notes.forEach((n) => {
      const newPos = new Vec2D(
        (n.getPositionX() + n.getWidth() / 2.0 - scaleCenterCoordinates.getX()) * factor +
          scaleCenterCoordinates.getX() -
          n.getWidth() / 2.0,
        (n.getPositionY() + n.getHeight() / 2.0 - scaleCenterCoordinates.getY()) * factor +
          scaleCenterCoordinates.getY() -
          n.getHeight() / 2.0,
      );
      n.setPosition(newPos.getX(), newPos.getY());
      this.operation.emit(new NoteOperation(OperationType.update, n));
    });
    return scaleCenterCoordinates;
  }

  private updateRendering() {
    this.nodeService.initPortOrdering();

    this.trainrunSectionService.getTrainrunSections().forEach((ts) => {
      ts.routeEdgeAndPlaceText();
      // Note: don't call updateTransitionsAndConnections() here as it would
      // re-apply spatial port ordering, undoing the optimized ordering from
      // initPortOrdering().
    });

    this.viewportCullService.onViewportChangeUpdateRendering(true);
  }

  scaleNetzgrafikArea(factor: number, zoomCenter: Vec2D, windowViewboxPropertiesMapKey: string) {
    const nodes: Node[] = this.nodeService.getSelectedNodes();
    let scaleCenter: Vec2D;
    if (nodes.length < 2) {
      scaleCenter = this.scaleFullNetzgrafikArea(factor, zoomCenter, windowViewboxPropertiesMapKey);
    } else {
      let notes: Note[] = this.noteService.getSelectedNotes();
      if (notes.length === 0) {
        notes = this.noteService.getNotes();
      }
      this.noteService.getSelectedNote();
      scaleCenter = this.scaleNetzgrafikSelectedNodesArea(
        factor,
        zoomCenter,
        nodes,
        notes,
        windowViewboxPropertiesMapKey,
      );
    }

    this.updateRendering();
    return scaleCenter;
  }

  alignSelectedElementsToLeftBorder() {
    if (this.alignWithDrawNodes("left")) return;
    const nodes: Node[] = this.nodeService.getSelectedNodes();

    let leftX: number | undefined = undefined;
    nodes.forEach((n) => {
      const pos = n.getPositionX();
      if (leftX === undefined) {
        leftX = pos;
      } else {
        leftX = Math.min(leftX, pos);
      }
    });

    if (leftX !== undefined) {
      nodes.forEach((n) => {
        n.setPosition(leftX, n.getPositionY());
        this.operation.emit(new NodeOperation(OperationType.update, n));
      });
    }

    this.updateRendering();
  }

  alignSelectedElementsToRightBorder() {
    if (this.alignWithDrawNodes("right")) return;
    const nodes: Node[] = this.nodeService.getSelectedNodes();

    let rightX: number | undefined = undefined;
    nodes.forEach((n) => {
      const pos = n.getPositionX() + n.getNodeWidth();
      if (rightX === undefined) {
        rightX = pos;
      } else {
        rightX = Math.max(rightX, pos);
      }
    });

    if (rightX !== undefined) {
      nodes.forEach((n) => {
        n.setPosition(rightX - n.getNodeWidth(), n.getPositionY());
        this.operation.emit(new NodeOperation(OperationType.update, n));
      });
    }

    this.updateRendering();
  }

  alignSelectedElementsToTopBorder() {
    if (this.alignWithDrawNodes("top")) return;
    const nodes: Node[] = this.nodeService.getSelectedNodes();

    let topY: number | undefined = undefined;
    nodes.forEach((n) => {
      const pos = n.getPositionY();
      if (topY === undefined) {
        topY = pos;
      } else {
        topY = Math.min(topY, pos);
      }
    });

    if (topY !== undefined) {
      nodes.forEach((n) => {
        n.setPosition(n.getPositionX(), topY);
        this.operation.emit(new NodeOperation(OperationType.update, n));
      });
    }

    this.updateRendering();
  }

  alignSelectedElementsToBottomBorder() {
    if (this.alignWithDrawNodes("bottom")) return;
    const nodes: Node[] = this.nodeService.getSelectedNodes();

    let bottomY: number | undefined = undefined;
    nodes.forEach((n) => {
      const pos = n.getPositionY() + n.getNodeHeight();
      if (bottomY === undefined) {
        bottomY = pos;
      } else {
        bottomY = Math.max(bottomY, pos);
      }
    });

    if (bottomY !== undefined) {
      nodes.forEach((n) => {
        n.setPosition(n.getPositionX(), bottomY - n.getNodeHeight());
        this.operation.emit(new NodeOperation(OperationType.update, n));
      });
    }

    this.updateRendering();
  }

  private alignWithDrawNodes(direction: "left" | "right" | "top" | "bottom"): boolean {
    const handler = this.drawNodeAlignmentHandler;
    const drawNodes = handler?.getSelected() ?? [];
    if (!handler || !drawNodes.length) return false;
    if (!handler.begin()) return true;

    const nodes = this.nodeService.getSelectedNodes();
    const horizontal = direction === "left" || direction === "right";
    const farSide = direction === "right" || direction === "bottom";
    const edges = [
      ...nodes.map((node) =>
        horizontal
          ? node.getPositionX() + (farSide ? node.getNodeWidth() : 0)
          : node.getPositionY() + (farSide ? node.getNodeHeight() : 0),
      ),
      ...drawNodes.map((node) =>
        horizontal ? node.x + (farSide ? node.width : 0) : node.y + (farSide ? node.height : 0),
      ),
    ];
    const edge = farSide ? Math.max(...edges) : Math.min(...edges);
    nodes.forEach((node) => {
      node.setPosition(
        horizontal ? edge - (farSide ? node.getNodeWidth() : 0) : node.getPositionX(),
        horizontal ? node.getPositionY() : edge - (farSide ? node.getNodeHeight() : 0),
      );
      this.operation.emit(new NodeOperation(OperationType.update, node));
    });
    const positions = new Map(
      drawNodes.map((node) => [
        node.key,
        new Vec2D(
          horizontal
            ? edge + (farSide ? -node.width / 2 : node.width / 2)
            : node.x + node.width / 2,
          horizontal
            ? node.y + node.height / 2
            : edge + (farSide ? -node.height / 2 : node.height / 2),
        ),
      ]),
    );
    handler.finish(positions);
    this.updateRendering();
    return true;
  }
}
