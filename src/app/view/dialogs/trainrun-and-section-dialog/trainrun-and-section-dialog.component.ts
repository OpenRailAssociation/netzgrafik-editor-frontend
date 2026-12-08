import {
  Component,
  HostListener,
  OnDestroy,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  SbbDialog,
  SbbDialogRef,
  SbbDialogConfig,
  SbbDialogPosition,
} from "@sbb-esta/angular/dialog";
import {Vec2D} from "../../../utils/vec2D";
import {Trainrun} from "../../../models/trainrun.model";
import {TrainrunService} from "../../../services/data/trainrun.service";
import {TrainrunSectionText} from "../../../data-structures/technical.data.structures";
import {TrainrunSectionService} from "../../../services/data/trainrunsection.service";
import {UiInteractionService} from "../../../services/ui/ui.interaction.service";
import {GeneralViewFunctions} from "../../util/generalViewFunctions";
import {TrainrunsectionHelper} from "../../../services/util/trainrunsection.helper";
import {Subject} from "rxjs";
import {takeUntil} from "rxjs/operators";
import {DataService} from "../../../services/data/data.service";
import {
  TrainrunCategory,
  TrainrunFrequency,
  TrainrunTimeCategory,
} from "../../../data-structures/business.data.structures";

export enum TrainrunDialogType {
  TRAINRUN_DIALOG,
  TRAINRUN_SECTION_DIALOG,
  TRAINRUN_FILTERABLE_LABELS_DIALOG,
  TRAINRUN_ONEWAY_DIALOG,
}

export class TrainrunDialogParameter {
  public type: TrainrunDialogType;
  public position: Vec2D;
  public trainrunSectionText?: TrainrunSectionText;
  public offset: number;
  public forward: boolean;

  constructor(type: TrainrunDialogType, position: Vec2D) {
    this.type = type;
    this.position = position;
    this.offset = 0;
    this.forward = undefined;
  }

  setTrainrunSectionText(trainrunSectionText: TrainrunSectionText) {
    this.trainrunSectionText = trainrunSectionText;
  }

  setOffset(offset: number) {
    this.offset = offset;
  }

  setForward(forward: boolean) {
    this.forward = forward;
  }
}

@Component({
  selector: "sbb-trainrun-and-section-dialog",
  templateUrl: "./trainrun-and-section-dialog.component.html",
  styleUrls: ["./trainrun-and-section-dialog.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class TrainrunAndSectionDialogComponent implements OnDestroy {
  @ViewChild("trainrunAndSectionEditorTabsViewTemplate", {static: true})
  trainrunAndSectionEditorTabsViewTemplate: TemplateRef<void>;

  public selectedTrainrun: Trainrun;
  public nextStopLeftNodeName: string;
  public nextStopRightNodeName: string;

  public data: TrainrunDialogParameter = null;

  private dialogRef: SbbDialogRef<void, unknown> = null;
  private dialogConfig: SbbDialogConfig = null;
  private dialogPos: Record<"top" | "bottom" | "left" | "right", number> = null;
  private dialogMovementLastPosition: Vec2D = undefined;
  private trainrunSectionHelper: TrainrunsectionHelper;
  trainrunDialogParameter: TrainrunDialogParameter = undefined;

  private destroyed = new Subject<void>();

  constructor(
    public dialog: SbbDialog,
    private uiInteractionService: UiInteractionService,
    public trainrunService: TrainrunService,
    private trainrunSectionService: TrainrunSectionService,
    private dataService: DataService,
  ) {
    this.trainrunService.trainruns.pipe(takeUntil(this.destroyed)).subscribe((trainrunList) => {
      if (!trainrunList.length) {
        this.closeDialog();
        return;
      }
    });

    this.uiInteractionService.trainrunDialog
      .pipe(takeUntil(this.destroyed))
      .subscribe((parameter) => {
        if (!parameter) {
          this.closeDialog();
          return;
        }

        this.data = parameter;
        const selectedTrainrunSection = this.trainrunSectionService.getSelectedTrainrunSection();
        this.selectedTrainrun = this.trainrunService.getSelectedTrainrun();
        this.trainrunSectionHelper = new TrainrunsectionHelper(this.trainrunService);

        const nextStopLeftNode =
          this.trainrunSectionHelper.getNextStopLeftNode(selectedTrainrunSection);
        const nextStopRightNode =
          this.trainrunSectionHelper.getNextStopRightNode(selectedTrainrunSection);

        this.nextStopLeftNodeName = nextStopLeftNode.getFullName();
        this.nextStopRightNodeName = nextStopRightNode.getFullName();
        this.openDialog(parameter);
      });
  }

  static getDialogConfig(
    parameter: TrainrunDialogParameter,
    trainrunFrequency: TrainrunFrequency[],
    trainrunCategory: TrainrunCategory[],
    trainrunTimeCategory: TrainrunTimeCategory[],
  ): SbbDialogConfig {
    // chip rows hold at most 9 chips maximum
    const categoryRows = Math.ceil(trainrunCategory.length / 9) - 1;
    const frequencyAndTimeCategoryRows =
      Math.ceil((trainrunFrequency.length + trainrunTimeCategory.length) / 9) - 1;
    const width = 650;
    const rowHeight = 32;
    const height = 405 + (categoryRows + frequencyAndTimeCategoryRows) * rowHeight;
    const dialogConfig = new SbbDialogConfig();

    const xPosition = parameter.position.getX();
    const yPosition = parameter.position.getY();
    const topLeft = GeneralViewFunctions.calcDialogTopLeftScreenCoordinate(
      new Vec2D(xPosition, yPosition),
      new Vec2D(width, height),
    );
    dialogConfig.position = {
      top: topLeft.getY() + "px",
      left: topLeft.getX() + "px",
    };

    dialogConfig.width = width + "px";
    dialogConfig.minWidth = dialogConfig.width;
    dialogConfig.maxWidth = dialogConfig.width;
    dialogConfig.height = height + "px";
    dialogConfig.minHeight = dialogConfig.height;
    dialogConfig.maxHeight = dialogConfig.height;
    dialogConfig.panelClass = "";
    dialogConfig.id = "TrainrunTabViewDialogId";
    return dialogConfig;
  }

  ngOnDestroy() {
    this.destroyed.next();
    this.destroyed.complete();
  }

  openDialog(parameter: TrainrunDialogParameter) {
    this.trainrunDialogParameter = parameter;
    this.dialogConfig = TrainrunAndSectionDialogComponent.getDialogConfig(
      parameter,
      this.dataService.getTrainrunFrequencies(),
      this.dataService.getTrainrunCategories(),
      this.dataService.getTrainrunTimeCategories(),
    );
    this.dialogRef = this.dialog.open(
      this.trainrunAndSectionEditorTabsViewTemplate,
      this.dialogConfig,
    );
    this.dialogPos = {
      bottom: parseInt(this.dialogConfig.position.top, 10) + parseInt(this.dialogConfig.height, 10),
      left: parseInt(this.dialogConfig.position.left, 10),
      right: parseInt(this.dialogConfig.position.left, 10) + parseInt(this.dialogConfig.width, 10),
      top: parseInt(this.dialogConfig.position.top, 10),
    };
  }

  @HostListener("document:mouseup")
  onMouseUp() {
    this.dialogMovementLastPosition = undefined;
  }

  onMouseDown(event: MouseEvent) {
    if (event.buttons === 1) {
      const eventTarget = event.target as HTMLElement;
      if (typeof eventTarget.className === "string") {
        const clName = eventTarget.className.split(" ")[0];
        if (
          clName === "sbb-tab-labels" ||
          clName === "trainrun-dialog-tab-group" ||
          clName === "dialog-drag-and-close-handle-area"
        ) {
          this.dialogMovementLastPosition = new Vec2D(event.screenX, event.screenY);
        }
      }
    }
  }

  @HostListener("document:mousemove", ["$event"])
  onMouseMove(event: MouseEvent) {
    if (event.buttons === 1) {
      if (this.dialogMovementLastPosition !== undefined) {
        const newLayer = new Vec2D(event.screenX, event.screenY);
        const movement = Vec2D.sub(newLayer, this.dialogMovementLastPosition);
        this.dialogMovementLastPosition = newLayer;
        this.dialogPos.top += movement.getY();
        this.dialogPos.bottom += movement.getY();
        this.dialogPos.left += movement.getX();
        this.dialogPos.right += movement.getX();
        this.dialogRef.updatePosition(this.convertDialogPos(this.dialogPos));
        event.preventDefault();
      }
    }
  }

  closeDialog() {
    if (this.dialogRef !== null) {
      this.dialogRef.close();
    }
  }

  private convertDialogPos(
    dialogPos: Record<"top" | "bottom" | "left" | "right", number>,
  ): SbbDialogPosition {
    return {
      bottom: dialogPos.bottom + "px",
      left: dialogPos.left + "px",
      right: dialogPos.right + "px",
      top: dialogPos.top + "px",
    };
  }
}
