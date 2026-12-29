import {of} from "rxjs";
import {VersionControllerBackendService} from "../../api/generated";
import {NetzgrafikUnitTesting} from "../../../integration-testing/netzgrafik.unit.testing";
import {LogService} from "../../logger/log.service";
import {AutoSaveService} from "./auto-save.service";
import {CorridorTopologyError, DataService} from "./data.service";
import {PreviewService} from "./preview.service";
import {VersionControlService} from "./version-control.service";

describe("PreviewService topology validation", () => {
  it("reports invalid topology without disabling autosave or replacing the current network", () => {
    const data = jasmine.createSpyObj<DataService>("data", [
      "validateNetzgrafikDto",
      "loadNetzgrafikDto",
    ]);
    const autosave = jasmine.createSpyObj<AutoSaveService>("autosave", ["disable"]);
    const versions = jasmine.createSpyObj<VersionControllerBackendService>("versions", [
      "getVersionModel",
    ]);
    const versionControl = jasmine.createSpyObj<VersionControlService>("versionControl", [
      "loadModel",
    ]);
    const logger = jasmine.createSpyObj<LogService>("logger", ["error"]);
    versions.getVersionModel.and.callFake(
      jasmine
        .createSpy("getVersionModel")
        .and.returnValue(of(NetzgrafikUnitTesting.getUnitTestNetzgrafik())),
    );
    data.validateNetzgrafikDto.and.throwError(new CorridorTopologyError("Invalid topology"));
    const service = new PreviewService(data, autosave, versions, versionControl, logger);

    service.enablePreview(20);

    expect(logger.error).toHaveBeenCalledWith("Invalid topology");
    expect(autosave.disable).not.toHaveBeenCalled();
    expect(data.loadNetzgrafikDto).not.toHaveBeenCalled();
    service.ngOnDestroy();
  });
});
