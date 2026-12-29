import {of, Subject} from "rxjs";
import {
  VariantControllerBackendService,
  VariantDto,
  VersionControllerBackendService,
  VersionDto,
} from "../../api/generated";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {LogService} from "../../logger/log.service";
import {AutoSaveService} from "./auto-save.service";
import {CorridorTopologyError, DataService} from "./data.service";
import {UndoService} from "./undo.service";
import {VersionControlService} from "./version-control.service";

describe("VersionControlService topology validation", () => {
  it("keeps the previous variant and autosave state when loading invalid topology", () => {
    const version: VersionDto = {
      id: 20,
      variantId: 2,
      releaseVersion: 1,
      snapshotVersion: null,
      name: "",
      comment: "",
      createdAt: "",
      createdBy: "",
    };
    const variant: VariantDto = {
      id: 2,
      projectId: 1,
      versions: [version],
      latestVersion: version,
      isArchived: false,
      isWritable: true,
      isDeletable: true,
    };
    const previous = {...variant, id: 1};
    const variants = jasmine.createSpyObj<VariantControllerBackendService>("variants", [
      "getVariant",
    ]);
    const versions = jasmine.createSpyObj<VersionControllerBackendService>("versions", [
      "getVersionModel",
    ]);
    const data = jasmine.createSpyObj<DataService>("data", ["loadNetzgrafikDto"]);
    const autosave = jasmine.createSpyObj<AutoSaveService>("autosave", ["reset"], {
      autosaveTrigger$: new Subject<void>(),
    });
    const undo = jasmine.createSpyObj<UndoService>("undo", ["reset"]);
    const logger = jasmine.createSpyObj<LogService>("logger", ["error"]);
    variants.getVariant.and.callFake(jasmine.createSpy("getVariant").and.returnValue(of(variant)));
    versions.getVersionModel.and.callFake(
      jasmine
        .createSpy("getVersionModel")
        .and.returnValue(of(NetzgrafikUnitTesting.getUnitTestNetzgrafik())),
    );
    data.loadNetzgrafikDto.and.throwError(new CorridorTopologyError("Invalid topology"));
    const service = new VersionControlService(variants, versions, data, autosave, undo, logger);
    service.variantSubject.next(previous);

    service.load(variant.id, true);

    expect(service.variant).toBe(previous);
    expect(logger.error).toHaveBeenCalledWith("Invalid topology");
    expect(autosave.reset).not.toHaveBeenCalled();
    expect(undo.reset).not.toHaveBeenCalled();
    service.ngOnDestroy();
  });
});
