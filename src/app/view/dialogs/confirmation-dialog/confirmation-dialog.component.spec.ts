import {provideHttpClient} from "@angular/common/http";
import {TestBed} from "@angular/core/testing";
import {SbbButtonModule} from "@sbb-esta/angular/button";
import {SbbDialogModule} from "@sbb-esta/angular/dialog";
import {Subject} from "rxjs";
import {UiInteractionService} from "../../../services/ui/ui.interaction.service";
import {
  ConfirmationDialogComponent,
  ConfirmationDialogParameter,
} from "./confirmation-dialog.component";

describe("ConfirmationDialogComponent", () => {
  it("uses the action text as each confirmation button's accessible name", async () => {
    await TestBed.configureTestingModule({
      declarations: [ConfirmationDialogComponent],
      imports: [SbbButtonModule, SbbDialogModule],
      providers: [
        provideHttpClient(),
        {
          provide: UiInteractionService,
          useValue: {confirmationDiagramDialog: new Subject<ConfirmationDialogParameter>()},
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ConfirmationDialogComponent);
    fixture.componentInstance.dialogConfirmationButtonLabel = "Remove point";
    fixture.componentInstance.dialogAbortButtonLabel = "Cancel";
    fixture.detectChanges();

    const dialog = fixture.componentInstance.confirmationDialogTemplate.createEmbeddedView();
    dialog.detectChanges();
    const root = dialog.rootNodes[0] as HTMLElement;
    expect(root.querySelector('[data-testid="confirm-button"]').getAttribute("aria-label")).toBe(
      "Remove point",
    );
    expect(root.querySelector('[data-testid="cancel-button"]').getAttribute("aria-label")).toBe(
      "Cancel",
    );
    dialog.destroy();
    fixture.destroy();
  });
});
