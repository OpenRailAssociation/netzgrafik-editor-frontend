import {NetzgrafikDefault} from "./netzgrafik.default";
import {DataService} from "../services/data/data.service";
import {LogPublishersService} from "../logger/log.publishers.service";
import {LogService} from "../logger/log.service";
import {LabelService} from "../services/data/label.service";
import {LabelGroupService} from "../services/data/labelgroup.service";
import {NetzgrafikColoringService} from "../services/data/netzgrafikColoring.service";
import {NodeService} from "../services/data/node.service";
import {NoteService} from "../services/data/note.service";
import {ResourceService} from "../services/data/resource.service";
import {BaseDataService} from "../services/data/basedata.service";
import {TrainrunService} from "../services/data/trainrun.service";
import {TrainrunSectionService} from "../services/data/trainrunsection.service";
import {FilterService} from "../services/ui/filter.service";

describe("NetzgrafikDefault", () => {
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
  });

  it("should load and serialize default netzgrafikDto (no trainruns) without changes", () => {
    const inputDto = NetzgrafikDefault.getDefaultNetzgrafik();

    dataService.loadNetzgrafikDto(inputDto);

    const outputJson = dataService.getNetzgrafikDto();
    expect(JSON.stringify(inputDto, null, 2)).toEqual(JSON.stringify(outputJson, null, 2));
  });

  it("should preserve demo data and persist generated corridor topology", () => {
    const inputDto = NetzgrafikDefault.getNetzgrafikDemoStandaloneGithub();

    dataService.loadNetzgrafikDto(inputDto);

    const output = dataService.getNetzgrafikDto();
    expect(inputDto).toEqual({
      ...output,
      resources: inputDto.resources,
      topology: inputDto.topology,
    });
    inputDto.resources.forEach((resource) => expect(output.resources).toContain(resource));
    expect(output.topology.corridorSegments.length).toBeGreaterThan(0);
    dataService.loadNetzgrafikDto(structuredClone(output));
    expect(dataService.getNetzgrafikDto()).toEqual(output);
  });
});
