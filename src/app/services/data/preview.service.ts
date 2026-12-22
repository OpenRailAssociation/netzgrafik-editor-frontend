import {Injectable, OnDestroy} from "@angular/core";
import {VersionControllerBackendService} from "../../api/generated";
import {map, takeUntil} from "rxjs/operators";
import {CorridorTopologyError, DataService} from "./data.service";
import {NetzgrafikDto} from "../../data-structures/business.data.structures";
import {AutoSaveService} from "./auto-save.service";
import {VersionControlService} from "./version-control.service";
import {Subject} from "rxjs";
import {LogService} from "../../logger/log.service";

@Injectable({
  providedIn: "root",
})
export class PreviewService implements OnDestroy {
  private destroyed = new Subject<void>();

  private previewActive = false;

  constructor(
    private readonly dataService: DataService,
    private readonly autoSaveService: AutoSaveService,
    private readonly versionsBackendService: VersionControllerBackendService,
    private readonly versionControlService: VersionControlService,
    private readonly logService: LogService,
  ) {}

  enablePreview(versionId: number): void {
    this.versionsBackendService
      .getVersionModel(versionId)
      .pipe(
        takeUntil(this.destroyed),
        map((model) => model as NetzgrafikDto),
      )
      .subscribe((netzgrafik) => {
        try {
          this.dataService.validateNetzgrafikDto(netzgrafik);
        } catch (error) {
          if (!(error instanceof CorridorTopologyError)) throw error;
          this.logService.error(error.message);
          return;
        }
        this.autoSaveService.disable();
        this.dataService.loadNetzgrafikDto(netzgrafik, true);
        this.previewActive = true;
      });
  }

  disablePreview(): void {
    if (!this.previewActive) {
      return;
    }

    this.versionControlService.loadModel(this.versionControlService.variant.latestVersion);
    this.previewActive = true;
  }

  ngOnDestroy() {
    this.destroyed.next();
    this.destroyed.complete();
  }
}
