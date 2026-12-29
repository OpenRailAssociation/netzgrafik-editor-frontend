import {Injectable, OnDestroy} from "@angular/core";
import {
  CorridorPathDto,
  CorridorSegmentDto,
  CorridorSegmentTopologyDto,
  CorridorVisualElementsDto,
  CorridorVisualTrainrunSectionPathDto,
  LegacyTopologyDto,
  MetadataDto,
  NetzgrafikDto,
  TopologyDto,
  TrainrunCategory,
  Direction,
  TrainrunFrequency,
  TrainrunTimeCategory,
  TrafficSide,
  AnalyticsSettingsDto,
  ResourceDto,
  TrackCount,
  TrainrunSectionDto,
} from "../../data-structures/business.data.structures";
import {NetzgrafikDefault} from "../../sample-netzgrafik/netzgrafik.default";
import {NodeService} from "./node.service";
import {TrainrunSectionService} from "./trainrunsection.service";
import {TrainrunService} from "./trainrun.service";
import {BaseDataService} from "./basedata.service";
import {BaseData} from "../../models/basedata.model";
import {ResourceService} from "./resource.service";
import {BehaviorSubject, combineLatest, Observable, Subject} from "rxjs";
import {debounceTime, map, skip, takeUntil} from "rxjs/operators";
import {NoteService} from "./note.service";
import {LabelService} from "./label.service";
import {LabelGroupService} from "./labelgroup.service";
import {DataMigration} from "../../utils/data-migration";
import {FilterService} from "../ui/filter.service";
import {NetzgrafikColoringService} from "./netzgrafikColoring.service";
import {Trainrun} from "src/app/models/trainrun.model";
import {SimpleTrainrunSectionRouter} from "../util/trainrunsection.routing";
import {
  DEFAULT_SECTION_RENDERING_STYLE,
  PointDto,
  SectionRenderingStyle,
} from "src/app/data-structures/technical.data.structures";
import {corridorPathToSegments} from "../../view/editor-main-view/data-views/corridor.path";
import {
  migrateLegacyVisualSegment,
  toRuntimeVisualSegment,
  VisualCorridorSegment,
  VisualPathValidationError,
  visualPathForSection,
} from "../../data-structures/corridor-visual-path";

export class NetzgrafikLoadedInfo {
  constructor(
    public load: boolean,
    public preview: boolean,
  ) {}
}

export const DEFAULT_CONNECTION_PENALTY = 5;

export class CorridorTopologyError extends Error {}

function normalizeVisualSectionPath(path: unknown): CorridorVisualTrainrunSectionPathDto {
  if (!path || typeof path !== "object") {
    throw new CorridorTopologyError("Invalid section visual path");
  }
  const legacyId = "sectionId" in path ? path.sectionId : undefined;
  const currentId = "trainrunSectionId" in path ? path.trainrunSectionId : undefined;
  if (legacyId !== undefined && currentId !== undefined && legacyId !== currentId) {
    throw new CorridorTopologyError("Conflicting visual path section IDs");
  }
  const trainrunSectionId = currentId === undefined ? legacyId : currentId;
  if (typeof trainrunSectionId !== "number") {
    throw new CorridorTopologyError("Missing visual path trainrunSectionId");
  }
  if (
    !("drawNodeIds" in path) ||
    !Array.isArray(path.drawNodeIds) ||
    path.drawNodeIds.some((id: unknown) => typeof id !== "string")
  ) {
    throw new CorridorTopologyError("Invalid visual path DrawNode IDs");
  }
  return {trainrunSectionId, drawNodeIds: path.drawNodeIds};
}

function readVisualTrainrunSectionPaths(
  segment: CorridorPathDto | CorridorVisualElementsDto,
): CorridorVisualTrainrunSectionPathDto[] | undefined {
  const legacyPaths = "visualSectionPaths" in segment ? segment.visualSectionPaths : undefined;
  const currentPaths = segment.visualTrainrunSectionPaths;
  if (legacyPaths !== undefined && currentPaths !== undefined) {
    throw new CorridorTopologyError("Conflicting visual section path fields");
  }
  const paths = currentPaths === undefined ? legacyPaths : currentPaths;
  if (paths === undefined) return undefined;
  if (!Array.isArray(paths)) {
    throw new CorridorTopologyError("Invalid visualTrainrunSectionPaths");
  }
  return paths.map(normalizeVisualSectionPath);
}

@Injectable({
  providedIn: "root",
})
export class DataService implements OnDestroy {
  private netzgrafikDtoStore: {netzgrafikDto: NetzgrafikDto} = {
    netzgrafikDto: NetzgrafikDefault.getDefaultNetzgrafik(),
  };

  private topologyData: CorridorSegmentTopologyDto = {corridorSegments: []};

  private destroyed = new Subject<void>();

  private readonly netzgrafikLoadedInfoSubject = new BehaviorSubject<NetzgrafikLoadedInfo>(
    new NetzgrafikLoadedInfo(true, false),
  );
  private readonly netzgrafikLoadedInfo = this.netzgrafikLoadedInfoSubject.asObservable();

  constructor(
    private resourceService: ResourceService,
    private nodeService: NodeService,
    private trainrunSectionService: TrainrunSectionService,
    private trainrunService: TrainrunService,
    private baseDataService: BaseDataService,
    private noteService: NoteService,
    private labelService: LabelService,
    private labelGroupService: LabelGroupService,
    private filterService: FilterService,
    private netzgrafikColoringService: NetzgrafikColoringService,
  ) {
    this.trainrunService.setDataService(this);
    this.nodeService.setDataService(this);
    this.filterService.setDataService(this);
    this.baseDataService.baseDataObservable
      .pipe(takeUntil(this.destroyed))
      .subscribe((baseData: BaseData[]) => {
        this.nodeService.setNodePropertiesFromBaseData(baseData);
      });
  }

  ngOnDestroy() {
    this.destroyed.next();
    this.destroyed.complete();
  }

  validateNetzgrafikDto(netzgrafikDto: NetzgrafikDto) {
    DataMigration.migrateNetzgrafikDto(netzgrafikDto);
    netzgrafikDto.topology ??= {corridorSegments: []};
    this.validateImportedDrawNodeSections(netzgrafikDto, false);
  }

  loadNetzgrafikDto(netzgrafikDto: NetzgrafikDto, preview = false) {
    this.validateNetzgrafikDto(netzgrafikDto);
    this.netzgrafikLoadedInfoSubject.next(new NetzgrafikLoadedInfo(true, preview));

    this.netzgrafikDtoStore.netzgrafikDto = netzgrafikDto;
    SimpleTrainrunSectionRouter.setTrafficSideType(
      this.netzgrafikDtoStore.netzgrafikDto.metadata.trafficSide,
    );
    this.resourceService.setResourceData(this.netzgrafikDtoStore.netzgrafikDto.resources);
    this.nodeService.setNodeData(this.netzgrafikDtoStore.netzgrafikDto.nodes);
    this.topologyData = {
      corridorSegments: this.readCorridorSegments(
        netzgrafikDto.topology,
        undefined,
        netzgrafikDto.trainrunSections,
      ),
    };
    this.trainrunSectionService.setTrainrunSectionsDataAndValidate(
      this.netzgrafikDtoStore.netzgrafikDto.trainrunSections,
    );
    this.trainrunService.setTrainrunData(this.netzgrafikDtoStore.netzgrafikDto.trainruns);
    this.noteService.setNoteData(this.netzgrafikDtoStore.netzgrafikDto.freeFloatingTexts);
    this.labelService.setLabelData(this.netzgrafikDtoStore.netzgrafikDto.labels);
    this.labelGroupService.setLabelGroupData(this.netzgrafikDtoStore.netzgrafikDto.labelGroups);
    this.filterService.setFilterData(this.netzgrafikDtoStore.netzgrafikDto.filterData);
    this.netzgrafikColoringService.setNetzgrafikColors(
      this.netzgrafikDtoStore.netzgrafikDto.metadata.netzgrafikColors,
    );
    this.synchronizeCorridorTopology(this.getTopologyData(), true);
    const metadata = this.netzgrafikDtoStore.netzgrafikDto.metadata;
    if (metadata.orderingAlgorithm !== undefined) {
      this.nodeService.setOrderingAlgorithm(metadata.orderingAlgorithm);
    }

    this.initializeDataServices();

    // Ensure that all trainrun sections have a consistent chain direction
    this.trainrunService.getTrainruns().forEach((trainrun) => {
      this.trainrunSectionService.enforceConsistentSectionDirection(trainrun.getId());
    });

    // This must be done due of the bug fix - ensure that each resource object
    // is used in the Netzgrafik
    // https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/522
    this.ensureAllResourcesLinkedToNetzgrafikObjects();

    this.netzgrafikLoadedInfoSubject.next(new NetzgrafikLoadedInfo(false, preview));
  }

  insertCopyNetzgrafikDto(netzgrafikDto: NetzgrafikDto, enforceUpdate = true) {
    this.validateImportedDrawNodeSections(netzgrafikDto);
    this.nodeService.unselectAllNodes();
    const nodeMap = this.nodeService.mergeNodes(netzgrafikDto.nodes);
    const finishTopology = this.mergeTopologyData(
      netzgrafikDto.topology,
      nodeMap,
      netzgrafikDto.resources,
      netzgrafikDto.trainrunSections,
    );
    const trainrunMap = this.trainrunService.createNewTrainrunsFromDtoList(netzgrafikDto.trainruns);
    const trainrunSectionMap = this.trainrunSectionService.createNewTrainrunSectionsFromDtoList(
      netzgrafikDto.trainrunSections,
      nodeMap,
      trainrunMap,
      netzgrafikDto.nodes,
      enforceUpdate,
    );
    finishTopology(trainrunSectionMap);
    this.nodeService.mergeLabelNode(netzgrafikDto, nodeMap);
    this.nodeService.mergeConnections(netzgrafikDto, trainrunSectionMap, nodeMap);
    if (enforceUpdate) {
      this.nodeService.connectionsUpdated();
      this.nodeService.transitionsUpdated();
    }
    this.trainrunService.mergeLabelTrainrun(netzgrafikDto, trainrunMap);
    this.noteService.createNewNoteFromDtoList(netzgrafikDto.freeFloatingTexts);
    if (enforceUpdate) {
      this.trainrunSectionService.trainrunSectionsUpdated();
    }
  }

  mergeNetzgrafikDto(netzgrafikDto: NetzgrafikDto) {
    this.validateImportedDrawNodeSections(netzgrafikDto);
    this.validateMergedSectionRoutes(netzgrafikDto);
    this.nodeService.unselectAllNodes();
    const nodeMap = this.nodeService.mergeNodes(netzgrafikDto.nodes);
    const finishTopology = this.mergeTopologyData(
      netzgrafikDto.topology,
      nodeMap,
      netzgrafikDto.resources,
      netzgrafikDto.trainrunSections,
    );
    const trainrunMap = this.trainrunService.mergeTrainruns(netzgrafikDto.trainruns);
    const sectionMap = new Map<number, number>();
    netzgrafikDto.trainrunSections.forEach((section) => {
      const before = this.trainrunSectionService.getTrainrunSections();
      const source = nodeMap.get(section.sourceNodeId);
      const target = nodeMap.get(section.targetNodeId);
      const existing = before.find(
        (candidate) =>
          candidate.getTrainrunId() === trainrunMap.get(section.trainrunId) &&
          ((candidate.getSourceNodeId() === source && candidate.getTargetNodeId() === target) ||
            (candidate.getSourceNodeId() === target && candidate.getTargetNodeId() === source)),
      );
      const beforeIds = new Set(before.map((candidate) => candidate.getId()));
      this.trainrunSectionService.mergeTrainrunSections(
        [section],
        nodeMap,
        trainrunMap,
        netzgrafikDto.nodes,
      );
      const created = this.trainrunSectionService
        .getTrainrunSections()
        .filter((candidate) => !beforeIds.has(candidate.getId()));
      if ((!existing && created.length !== 1) || (existing && created.length !== 0)) {
        throw new Error(`Cannot map imported trainrun section ${section.id}`);
      }
      sectionMap.set(section.id, (existing ?? created[0]).getId());
    });
    finishTopology(sectionMap);
    this.trainrunSectionService.trainrunSectionsUpdated();
    this.nodeService.mergeLabelNode(netzgrafikDto, nodeMap);
    this.trainrunService.mergeLabelTrainrun(netzgrafikDto, trainrunMap);
  }

  initializeDataServices() {
    // do not change the order of the following initialization procedure
    this.trainrunSectionService.initializeTrainrunSectionsWithReferencesToNodesAndTrainruns();
    this.nodeService.initializePortsWithReferencesToTrainrunSections();
    this.nodeService.initializeTransitionsWithReferencesToTrainrun();
    this.nodeService.initPortOrdering();
    this.trainrunSectionService.initializeTrainrunSectionRouting();
    this.nodeService.validateAllConnections();
    this.trainrunService.propagateInitialConsecutiveTimes();
    this.nodeService.nodesUpdated();
    this.nodeService.transitionsUpdated();
    this.nodeService.connectionsUpdated();
    this.trainrunSectionService.trainrunSectionsUpdated();
    this.noteService.notesUpdated();
    this.labelService.labelUpdated();
    this.labelGroupService.labelGroupUpdated();

    this.netzgrafikColoringService.generateGlobalStyles(
      this.getTrainrunCategories(),
      this.trainrunSectionService.getTrainrunSections(),
    );
    this.netzgrafikColoringService.netzgrafikColorUpdated();
  }

  triggerViewUpdate() {
    this.nodeService.nodesUpdated();
    this.nodeService.transitionsUpdated();
    this.nodeService.connectionsUpdated();
    this.trainrunSectionService.trainrunSectionsUpdated();
    this.noteService.notesUpdated();
    this.labelService.labelUpdated();
    this.labelGroupService.labelGroupUpdated();
  }

  getNetzgrafikDto(): NetzgrafikDto {
    this.synchronizeCorridorTopology(this.getTopologyData(), true);
    const previous = this.netzgrafikDtoStore.netzgrafikDto.metadata;
    const metadata: MetadataDto = {
      trainrunCategories: previous.trainrunCategories,
      trainrunFrequencies: previous.trainrunFrequencies,
      trainrunTimeCategories: previous.trainrunTimeCategories,
      analyticsSettings: this.getAnalyticsSettings(),
      netzgrafikColors: this.netzgrafikColoringService.getDtos(),
      orderingAlgorithm: this.nodeService.getCurrentOrderingAlgorithm(),
      trafficSide: this.getTrafficSide(),
      sectionRenderingStyle: this.getSectionRenderingStyle(),
    };
    this.netzgrafikDtoStore.netzgrafikDto.metadata = metadata;

    return {
      nodes: this.nodeService.getDtos(),
      trainrunSections: this.trainrunSectionService.getDtos(),
      trainruns: this.trainrunService.getDtos(),
      resources: this.resourceService.getDtos(),
      metadata: metadata,
      freeFloatingTexts: this.noteService.getDtos(),
      labels: this.labelService.getDtos(),
      labelGroups: this.labelGroupService.getDtos(),
      filterData: this.filterService.getDtos(),
      topology: this.getSerializedTopology(),
    };
  }

  private readCorridorSegments(
    topology: TopologyDto | LegacyTopologyDto,
    mapNodeId: (id: number) => number | undefined = (id) => id,
    sections: readonly TrainrunSectionDto[] = [],
  ): CorridorPathDto[] {
    const segments: (CorridorSegmentDto | CorridorPathDto)[] =
      "corridorSegments" in topology
        ? topology.corridorSegments
        : (topology.corridors ?? []).flatMap((corridor) =>
            "corridorSegments" in corridor ? corridor.corridorSegments : [corridor],
          );
    const center = (nodeId: number): PointDto => {
      const mapped = mapNodeId(nodeId);
      const node = mapped === undefined ? undefined : this.nodeService.getNodeFromId(mapped);
      return node
        ? {
            x: node.getPositionX() + node.getNodeWidth() / 2,
            y: node.getPositionY() + node.getNodeHeight() / 2,
          }
        : {x: 0, y: 0};
    };
    return segments.map((segment) => {
      const sourcePosition = segment.sourcePosition ?? center(segment.sourceNodeId);
      const targetPosition = segment.targetPosition ?? center(segment.targetNodeId);
      const nested = "visualElements" in segment;
      const elements = nested ? segment.visualElements : segment;
      if (!elements || typeof elements !== "object" || Array.isArray(elements)) {
        throw new CorridorTopologyError("Invalid visualElements");
      }
      if (
        nested &&
        (("drawNodes" in segment && segment.drawNodes !== undefined) ||
          ("visualPath" in segment && segment.visualPath !== undefined) ||
          ("visualSectionPaths" in segment && segment.visualSectionPaths !== undefined) ||
          ("visualTrainrunSectionPaths" in segment &&
            segment.visualTrainrunSectionPaths !== undefined))
      ) {
        throw new CorridorTopologyError("Conflicting visual corridor fields");
      }
      const visualTrainrunSectionPaths = readVisualTrainrunSectionPaths(elements);
      if (elements.visualPath === undefined) {
        if (
          nested ||
          visualTrainrunSectionPaths !== undefined ||
          segment.keepWhenUnused !== undefined ||
          elements.drawNodes?.some(
            (point) =>
              point?.id !== undefined ||
              (point && "keepWhenUnused" in point && point.keepWhenUnused !== undefined),
          )
        ) {
          throw new CorridorTopologyError("Visual corridor fields require visualPath");
        }
        return {...segment, sourcePosition, targetPosition, drawNodes: elements.drawNodes};
      }
      if (
        "pathPoints" in segment &&
        segment.pathPoints !== undefined &&
        (!Array.isArray(segment.pathPoints) || segment.pathPoints.length > 0)
      ) {
        throw new CorridorTopologyError("Visual corridor paths require direct segments");
      }
      if (visualTrainrunSectionPaths === undefined) {
        throw new CorridorTopologyError("Missing visualTrainrunSectionPaths");
      }
      if (!Array.isArray(elements.drawNodes)) {
        throw new CorridorTopologyError("DrawNodes must be an array");
      }
      const drawNodes = elements.drawNodes.map((point) => {
        if (!point || point.id === undefined) {
          throw new CorridorTopologyError("Missing DrawNode ID");
        }
        return {
          id: point.id,
          x: point.x,
          y: point.y,
        };
      });
      const visual: VisualCorridorSegment = {
        sourceNodeId: segment.sourceNodeId,
        targetNodeId: segment.targetNodeId,
        resourceId: segment.resourceId,
        keepWhenUnused: segment.keepWhenUnused,
        drawNodes,
        visualPath: elements.visualPath,
        visualTrainrunSectionPaths,
      };
      const sectionIds = sections
        .filter(
          (section) =>
            (section.sourceNodeId === segment.sourceNodeId &&
              section.targetNodeId === segment.targetNodeId) ||
            (section.sourceNodeId === segment.targetNodeId &&
              section.targetNodeId === segment.sourceNodeId),
        )
        .map((section) => section.id);
      try {
        return toRuntimeVisualSegment(visual, sectionIds, sourcePosition, targetPosition);
      } catch (error) {
        if (!(error instanceof VisualPathValidationError)) throw error;
        throw new CorridorTopologyError(error.message);
      }
    });
  }

  private getSerializedTopology(): TopologyDto {
    const nodeIds = new Set(this.nodeService.getNodes().map((node) => node.getId()));
    return {
      corridorSegments: this.topologyData.corridorSegments.map((segment) => {
        if (segment.sourceNodeId === segment.targetNodeId) {
          throw new Error(`Invalid corridor segment ${segment.sourceNodeId}`);
        }
        const {sourcePosition, targetPosition} = segment;
        const visual = this.asVisualSegment(segment);
        // Endpoints are derived from the node centers; only dangling ends keep their position.
        return {
          sourceNodeId: visual.sourceNodeId,
          targetNodeId: visual.targetNodeId,
          ...(visual.resourceId === undefined ? {} : {resourceId: visual.resourceId}),
          ...(visual.keepWhenUnused === undefined ? {} : {keepWhenUnused: visual.keepWhenUnused}),
          visualElements: {
            drawNodes: visual.drawNodes.map(({id, x, y}) => ({id, x, y})),
            visualPath: visual.visualPath,
            visualTrainrunSectionPaths: visual.visualTrainrunSectionPaths,
          },
          ...(nodeIds.has(segment.sourceNodeId) ? {} : {sourcePosition}),
          ...(nodeIds.has(segment.targetNodeId) ? {} : {targetPosition}),
        };
      }),
    };
  }

  private asVisualSegment(segment: CorridorPathDto): VisualCorridorSegment {
    if (segment.visualPath === undefined) {
      return migrateLegacyVisualSegment(segment, segment.trainrunSectionIds ?? []);
    }
    if (!Array.isArray(segment.visualTrainrunSectionPaths)) {
      throw new CorridorTopologyError("Missing visualTrainrunSectionPaths");
    }
    return {
      sourceNodeId: segment.sourceNodeId,
      targetNodeId: segment.targetNodeId,
      resourceId: segment.resourceId,
      keepWhenUnused: segment.keepWhenUnused,
      drawNodes: segment.drawNodes.map((point) => {
        if (point.id === undefined) throw new CorridorTopologyError("Missing DrawNode ID");
        return {
          id: point.id,
          x: point.x,
          y: point.y,
        };
      }),
      visualPath: segment.visualPath,
      visualTrainrunSectionPaths: segment.visualTrainrunSectionPaths,
    };
  }

  getTopologyData(): CorridorSegmentTopologyDto {
    return this.topologyData;
  }

  copyCorridorSectionAssignments(
    original: CorridorSegmentTopologyDto,
    sectionIds: ReadonlyMap<number, number>,
  ) {
    this.setTopologyData(this.topologyData);
    const key = (source: number, target: number) =>
      `${Math.min(source, target)}:${Math.max(source, target)}`;
    const originalSegments = new Map(
      original.corridorSegments.map((segment) => [
        key(segment.sourceNodeId, segment.targetNodeId),
        segment,
      ]),
    );
    const copiedIds = new Set(sectionIds.values());
    const corridors = this.topologyData.corridorSegments.map((segment) => {
      const old = originalSegments.get(key(segment.sourceNodeId, segment.targetNodeId));
      if (!old) {
        return segment;
      }
      if (old.drawNodes.length !== segment.drawNodes.length) {
        throw new Error("Cannot copy train paths after corridor geometry changed");
      }
      if (segment.visualPath !== undefined || old.visualPath !== undefined) {
        const source = this.asVisualSegment(old);
        const current = this.asVisualSegment(segment);
        const currentPoints = new Map(current.drawNodes.map((point) => [point.id, point]));
        if (
          source.drawNodes.some((point) => {
            const target = currentPoints.get(point.id);
            return !target || target.x !== point.x || target.y !== point.y;
          })
        ) {
          throw new CorridorTopologyError(
            "Cannot copy train paths after corridor geometry changed",
          );
        }
        const paths = current.visualTrainrunSectionPaths.filter(
          (path) => !copiedIds.has(path.trainrunSectionId),
        );
        sectionIds.forEach((copy, sourceId) => {
          if (
            old.trainrunSectionIds?.includes(sourceId) &&
            segment.trainrunSectionIds?.includes(copy)
          ) {
            const individual = source.visualTrainrunSectionPaths.find(
              (path) => path.trainrunSectionId === sourceId,
            );
            const sourceDefault = source.visualPath?.drawNodeIds ?? [];
            const currentDefault = current.visualPath?.drawNodeIds ?? [];
            const sameDefault =
              sourceDefault.length === currentDefault.length &&
              sourceDefault.every((id, index) => id === currentDefault[index]);
            if (individual || !sameDefault) {
              paths.push({
                trainrunSectionId: copy,
                drawNodeIds: [...visualPathForSection(source, sourceId)],
              });
            }
          }
        });
        return toRuntimeVisualSegment(
          {...current, visualTrainrunSectionPaths: paths},
          segment.trainrunSectionIds ?? [],
          segment.sourcePosition,
          segment.targetPosition,
        );
      }
      return {
        ...segment,
        drawNodes: segment.drawNodes.map((node, index) => {
          const previous = old.drawNodes[index];
          const originalIds = previous.trainrunSectionIds ?? old.trainrunSectionIds ?? [];
          const ids = (node.trainrunSectionIds ?? segment.trainrunSectionIds ?? []).filter(
            (id) => !copiedIds.has(id),
          );
          sectionIds.forEach((copy, source) => {
            if (originalIds.includes(source)) ids.push(copy);
          });
          return {...node, trainrunSectionIds: ids};
        }),
      };
    });
    this.setTopologyData({corridorSegments: corridors});
  }

  setTopologyData(topology: CorridorSegmentTopologyDto) {
    const previousResourceIds = this.topologyData.corridorSegments.flatMap((segment) =>
      segment.resourceId === undefined ? [] : [segment.resourceId],
    );
    this.synchronizeCorridorTopology(topology, false);
    const usedResourceIds = new Set([
      ...this.nodeService.getNodes().map((node) => node.getResourceId()),
      ...this.topologyData.corridorSegments.map((segment) => segment.resourceId),
    ]);
    previousResourceIds
      .filter((id) => !usedResourceIds.has(id))
      .forEach((id) => this.resourceService.deleteResource(id, false));
  }

  private synchronizeCorridorTopology(
    topology: CorridorSegmentTopologyDto,
    includeMissing: boolean,
  ) {
    this.validateCorridorSegments(
      topology.corridorSegments,
      new Set(this.nodeService.getNodes().map((node) => node.getId())),
    );
    const key = (source: number, target: number) =>
      `${Math.min(source, target)}:${Math.max(source, target)}`;
    const previous = new Map(
      this.topologyData.corridorSegments
        .flatMap(corridorPathToSegments)
        .map((segment) => [key(segment.sourceNodeId, segment.targetNodeId), segment]),
    );
    const sections = new Map<string, number[]>();
    this.trainrunSectionService.getTrainrunSections().forEach((section) => {
      const sectionKey = key(section.getSourceNodeId(), section.getTargetNodeId());
      const ids = sections.get(sectionKey) ?? [];
      ids.push(section.getId());
      sections.set(sectionKey, ids);
    });
    const segments = topology.corridorSegments.flatMap((corridor) => {
      const parts = corridorPathToSegments(corridor);
      if (parts.length <= 1 || corridor.resourceId === undefined) return parts;
      const trackCount = this.getCorridorTrackCount(corridor.resourceId);
      return parts.map((part, index) =>
        index === 0
          ? part
          : {...part, resourceId: this.resourceService.createTrackResource(trackCount).getId()},
      );
    });
    const segmentKeys = new Set(
      segments.map((segment) => key(segment.sourceNodeId, segment.targetNodeId)),
    );
    if (includeMissing) {
      this.trainrunSectionService.getTrainrunSections().forEach((section) => {
        const source = section.getSourceNodeId();
        const target = section.getTargetNodeId();
        const sectionKey = key(source, target);
        if (segmentKeys.has(sectionKey)) return;
        const sourceNode = this.nodeService.getNodeFromId(source);
        const targetNode = this.nodeService.getNodeFromId(target);
        if (!sourceNode || !targetNode) {
          throw new Error(`Missing node for corridor segment ${sectionKey}`);
        }
        const segment: CorridorPathDto = {
          sourceNodeId: source,
          targetNodeId: target,
          sourcePosition: {
            x: sourceNode.getPositionX() + sourceNode.getNodeWidth() / 2,
            y: sourceNode.getPositionY() + sourceNode.getNodeHeight() / 2,
          },
          targetPosition: {
            x: targetNode.getPositionX() + targetNode.getNodeWidth() / 2,
            y: targetNode.getPositionY() + targetNode.getNodeHeight() / 2,
          },
          drawNodes: [],
          visualPath: null,
          visualTrainrunSectionPaths: [],
        };
        segments.push(...corridorPathToSegments(segment));
        segmentKeys.add(sectionKey);
      });
    }
    const usedResourceIds = new Set<number>();
    const corridors = segments.map((segment) => {
      const segmentKey = key(segment.sourceNodeId, segment.targetNodeId);
      const currentIds = [...(sections.get(segmentKey) ?? [])].sort((a, b) => a - b);
      const currentIdSet = new Set(currentIds);
      const previousIds = new Set(previous.get(segmentKey)?.trainrunSectionIds ?? currentIds);
      const addedIds = currentIds.filter((id) => !previousIds.has(id));
      const resourceId =
        segment.resourceId ??
        previous.get(segmentKey)?.resourceId ??
        this.resourceService.createTrackResource().getId();
      const resource = this.resourceService.getResource(resourceId);
      if (!resource || resource.getTrackCount() === undefined || usedResourceIds.has(resourceId)) {
        throw new Error(`Invalid track resource ${resourceId} for corridor segment ${segmentKey}`);
      }
      usedResourceIds.add(resourceId);
      if (segment.visualPath !== undefined) {
        if (!Array.isArray(segment.visualTrainrunSectionPaths)) {
          throw new CorridorTopologyError("Missing visualTrainrunSectionPaths");
        }
        const visualTrainrunSectionPaths = segment.visualTrainrunSectionPaths.filter((path) =>
          currentIdSet.has(path.trainrunSectionId),
        );
        const visual = this.asVisualSegment({
          ...segment,
          ...(segment.manual === true ? {keepWhenUnused: true} : {}),
          visualTrainrunSectionPaths,
        });
        // Validate before pruning, so invalid point references are never hidden.
        const runtime = toRuntimeVisualSegment(
          visual,
          currentIds,
          segment.sourcePosition,
          segment.targetPosition,
        );
        const referenced = new Set([
          ...(segment.visualPath?.drawNodeIds ?? []),
          ...visualTrainrunSectionPaths.flatMap((path) => path.drawNodeIds),
        ]);
        return {
          ...runtime,
          resourceId,
          drawNodes: runtime.drawNodes.flatMap((node) => {
            const id = node.id;
            if (id === undefined) throw new CorridorTopologyError("Missing DrawNode ID");
            if (!referenced.has(id)) return [];
            return [
              {
                ...node,
                trainrunSectionIds: currentIds.filter((sectionId) => {
                  const path = visualTrainrunSectionPaths.find(
                    (item) => item.trainrunSectionId === sectionId,
                  );
                  return (path?.drawNodeIds ?? segment.visualPath?.drawNodeIds ?? []).includes(id);
                }),
              },
            ];
          }),
        };
      }
      const normalized = {
        ...segment,
        resourceId,
        trainrunSectionIds: currentIds,
        drawNodes: segment.drawNodes.flatMap((node) => {
          const ids =
            node.trainrunSectionIds === undefined
              ? currentIds
              : node.trainrunSectionIds.filter((id) => currentIdSet.has(id));
          const updated = new Set(ids);
          const excludedExisting =
            node.shared !== false &&
            currentIds.some((id) => previousIds.has(id) && !updated.has(id));
          const shared = node.shared !== false && !excludedExisting;
          if (shared) addedIds.forEach((id) => updated.add(id));
          // A legacy point already unused on migration is still user data.
          const retainWhenEmpty =
            updated.size === 0 || (node.retainWhenEmpty ?? node.shared !== false);
          return [
            {
              ...node,
              ...(excludedExisting ? {shared: false} : {}),
              ...(retainWhenEmpty !== (node.retainWhenEmpty ?? node.shared !== false)
                ? {retainWhenEmpty}
                : excludedExisting
                  ? {retainWhenEmpty}
                  : {}),
              trainrunSectionIds: [...updated].sort((a, b) => a - b),
            },
          ];
        }),
      };
      const visual = migrateLegacyVisualSegment(normalized, currentIds);
      return toRuntimeVisualSegment(
        visual,
        currentIds,
        segment.sourcePosition,
        segment.targetPosition,
      );
    });
    this.topologyData = {corridorSegments: corridors};
  }

  getCorridorTrackCount(resourceId: number): TrackCount {
    const resource = this.resourceService.getResource(resourceId);
    const count = resource?.getTrackCount();
    if (count === undefined) {
      throw new Error(`Missing track resource ${resourceId}`);
    }
    return count;
  }

  setCorridorTrackCount(sourceNodeId: number, targetNodeId: number, trackCount: TrackCount) {
    this.setCorridorTrackCounts([{sourceNodeId, targetNodeId}], trackCount);
  }

  setCorridorTrackCounts(
    endpoints: Array<{sourceNodeId: number; targetNodeId: number}>,
    trackCount: TrackCount,
  ) {
    const changes = endpoints.map(({sourceNodeId, targetNodeId}) => {
      const segment = this.getTopologyData().corridorSegments.find(
        (corridor) =>
          (corridor.sourceNodeId === sourceNodeId && corridor.targetNodeId === targetNodeId) ||
          (corridor.sourceNodeId === targetNodeId && corridor.targetNodeId === sourceNodeId),
      );
      if (!segment || segment.resourceId === undefined) {
        throw new Error(`Missing corridor segment ${sourceNodeId}:${targetNodeId}`);
      }
      const resource = this.resourceService.getResource(segment.resourceId);
      if (!resource || resource.getTrackCount() === undefined) {
        throw new Error(`Missing track resource ${segment.resourceId}`);
      }
      return {segment, resource};
    });
    changes.forEach(({segment, resource}) => {
      resource.setTrackCount(trackCount);
      segment.manual = true;
      segment.keepWhenUnused = true;
    });
  }

  cloneCorridorResource(resourceId: number): number {
    return this.resourceService.createTrackResource(this.getCorridorTrackCount(resourceId)).getId();
  }

  private validateImportedDrawNodeSections(dto: NetzgrafikDto, checkMappedNodes = true) {
    if (!dto.topology) return;
    const sectionCounts = new Map<number, number>();
    dto.trainrunSections.forEach((section) =>
      sectionCounts.set(section.id, (sectionCounts.get(section.id) ?? 0) + 1),
    );
    sectionCounts.forEach((count, id) => {
      if (count !== 1) {
        throw new CorridorTopologyError(`Cannot map imported trainrun section ${id}`);
      }
    });
    const topology = dto.topology as TopologyDto | LegacyTopologyDto;
    const importedSegments =
      "corridorSegments" in topology
        ? topology.corridorSegments
        : (topology.corridors ?? []).flatMap((corridor) =>
            "corridorSegments" in corridor ? corridor.corridorSegments : [corridor],
          );
    importedSegments.forEach((segment) => {
      const elements = "visualElements" in segment ? segment.visualElements : segment;
      if (!elements || typeof elements !== "object" || Array.isArray(elements)) {
        throw new CorridorTopologyError("Invalid visualElements");
      }
      const visualTrainrunSectionPaths = readVisualTrainrunSectionPaths(elements);
      if (elements.visualPath !== undefined && visualTrainrunSectionPaths === undefined) {
        throw new CorridorTopologyError("Missing visualTrainrunSectionPaths");
      }
      visualTrainrunSectionPaths?.forEach(({trainrunSectionId}) => {
        if (sectionCounts.get(trainrunSectionId) !== 1) {
          throw new CorridorTopologyError(
            `Cannot map imported trainrun section ${trainrunSectionId}`,
          );
        }
      });
    });
    this.validateCorridorSegments(
      this.readCorridorSegments(dto.topology, undefined, dto.trainrunSections),
      new Set(dto.nodes.map((node) => node.id)),
    );
    if (checkMappedNodes) {
      const nodeNames = new Map(dto.nodes.map((node) => [node.id, node.betriebspunktName]));
      const mappedSegments = new Set<string>();
      this.readCorridorSegments(dto.topology, undefined, dto.trainrunSections)
        .flatMap(corridorPathToSegments)
        .forEach((segment) => {
          const source = nodeNames.get(segment.sourceNodeId);
          const target = nodeNames.get(segment.targetNodeId);
          const mappedKey = JSON.stringify([source, target].sort());
          if (source === target || mappedSegments.has(mappedKey)) {
            throw new CorridorTopologyError(
              $localize`:@@app.view.editor-main-view.corridor.duplicate-mapped-segment:Corridor endpoints are ambiguous after matching node names: ${source}:source: – ${target}:target:`,
            );
          }
          mappedSegments.add(mappedKey);
        });
    }
    this.readCorridorSegments(dto.topology, undefined, dto.trainrunSections).forEach((corridor) => {
      [...corridor.drawNodes, ...(corridor.pathPoints ?? [])].forEach((node) => {
        node.trainrunSectionIds?.forEach((id) => {
          if (sectionCounts.get(id) !== 1) {
            throw new CorridorTopologyError(
              $localize`:@@app.view.editor-main-view.corridor.missing-section:Cannot map imported trainrun section ${id}:section:`,
            );
          }
        });
      });
      corridorPathToSegments(corridor).forEach((segment) => {
        segment.drawNodes.forEach((node) => {
          node.trainrunSectionIds?.forEach((id) => {
            const section = dto.trainrunSections.find((candidate) => candidate.id === id);
            if (
              section &&
              !(
                (section.sourceNodeId === segment.sourceNodeId &&
                  section.targetNodeId === segment.targetNodeId) ||
                (section.sourceNodeId === segment.targetNodeId &&
                  section.targetNodeId === segment.sourceNodeId)
              )
            ) {
              throw new CorridorTopologyError(
                $localize`:@@app.view.editor-main-view.corridor.section-off-segment:Imported trainrun section ${id}:section: is not on its corridor`,
              );
            }
          });
        });
      });
    });
  }

  private validateCorridorSegments(corridors: CorridorPathDto[], nodeIds: ReadonlySet<number>) {
    const seen = new Set<string>();
    corridors.forEach((corridor) => {
      if (corridor.visualPath !== undefined && corridor.pathPoints?.length) {
        throw new CorridorTopologyError("Visual corridor paths require direct segments");
      }
      const endpoints = [
        corridor.sourceNodeId,
        ...(corridor.pathPoints ?? []).flatMap((point) =>
          point.nodeId === undefined ? [] : [point.nodeId],
        ),
        corridor.targetNodeId,
      ];
      endpoints.forEach((nodeId) => {
        if (!nodeIds.has(nodeId)) {
          throw new CorridorTopologyError(
            $localize`:@@app.view.editor-main-view.corridor.invalid-endpoint:Corridor endpoint ${nodeId}:node: is not a real node`,
          );
        }
      });
      endpoints.slice(1).forEach((target, index) => {
        const source = endpoints[index];
        if (source === target) {
          throw new CorridorTopologyError(
            $localize`:@@app.view.editor-main-view.corridor.same-endpoints:Corridor endpoints must differ: ${source}:node:`,
          );
        }
        const key = `${Math.min(source, target)}:${Math.max(source, target)}`;
        if (seen.has(key)) {
          throw new CorridorTopologyError(
            $localize`:@@app.view.editor-main-view.corridor.duplicate-segment:Duplicate corridor segment ${key}:segment:`,
          );
        }
        seen.add(key);
      });
    });
  }

  private validateMergedSectionRoutes(dto: NetzgrafikDto) {
    if (!dto.topology) return;
    const incoming = this.readCorridorSegments(
      dto.topology,
      undefined,
      dto.trainrunSections,
    ).flatMap(corridorPathToSegments);
    const existing = this.topologyData.corridorSegments.flatMap(corridorPathToSegments);
    const key = (source: number, target: number) =>
      `${Math.min(source, target)}:${Math.max(source, target)}`;
    const geometry = (segment: CorridorPathDto | undefined, sectionId: number) => {
      if (!segment) return [];
      const visual = this.asVisualSegment({
        ...segment,
        trainrunSectionIds: segment.trainrunSectionIds ?? [sectionId],
      });
      const points = new Map(visual.drawNodes.map((point) => [point.id, point]));
      return visualPathForSection(visual, sectionId).map((id) => {
        const point = points.get(id);
        if (!point) throw new CorridorTopologyError(`Unknown DrawNode ID: ${id}`);
        return {x: point.x, y: point.y};
      });
    };
    const mappedNodes = new Map(
      dto.nodes.map((node) => [
        node.id,
        this.nodeService
          .getNodes()
          .find((existingNode) => existingNode.getBetriebspunktName() === node.betriebspunktName)
          ?.getId(),
      ]),
    );

    const nodeNames = new Map(dto.nodes.map((node) => [node.id, node.betriebspunktName]));
    const incomingTargets = new Set<string>();
    dto.trainrunSections.forEach((section) => {
      const train = dto.trainruns.find((item) => item.id === section.trainrunId);
      if (!train) return;
      const sourceName = nodeNames.get(section.sourceNodeId);
      const targetName = nodeNames.get(section.targetNodeId);
      if (sourceName !== undefined && targetName !== undefined) {
        const target = JSON.stringify([
          train.name,
          train.categoryId,
          ...[sourceName, targetName].sort(),
        ]);
        if (incomingTargets.has(target)) {
          throw new CorridorTopologyError(
            `Cannot merge multiple imported trainrun sections onto the same section`,
          );
        }
        incomingTargets.add(target);
      }
      const existingTrain = this.trainrunService
        .getTrainruns()
        .find(
          (item) =>
            item.getTitle() === train.name && item.getTrainrunCategory().id === train.categoryId,
        );
      if (!existingTrain) return;
      const source = mappedNodes.get(section.sourceNodeId);
      const target = mappedNodes.get(section.targetNodeId);
      if (source === undefined || target === undefined) return;
      const original = this.trainrunSectionService
        .getTrainrunSections()
        .find(
          (item) =>
            item.getTrainrunId() === existingTrain.getId() &&
            key(item.getSourceNodeId(), item.getTargetNodeId()) === key(source, target),
        );
      if (!original) return;
      const incomingSegment = incoming.find(
        (segment) =>
          key(segment.sourceNodeId, segment.targetNodeId) ===
          key(section.sourceNodeId, section.targetNodeId),
      );
      if (!incomingSegment) return;
      const existingSegment = existing.find(
        (segment) =>
          key(segment.sourceNodeId, segment.targetNodeId) ===
          key(original.getSourceNodeId(), original.getTargetNodeId()),
      );
      const sourceGeometry = geometry(incomingSegment, section.id);
      const targetGeometry = geometry(existingSegment, original.getId());
      if (mappedNodes.get(incomingSegment.sourceNodeId) !== existingSegment?.sourceNodeId) {
        sourceGeometry.reverse();
      }
      if (JSON.stringify(sourceGeometry) !== JSON.stringify(targetGeometry)) {
        throw new CorridorTopologyError(
          $localize`:@@app.view.editor-main-view.corridor.conflicting-geometry:Cannot merge conflicting geometry for trainrun section ${section.id}:section:`,
        );
      }
    });
  }

  private mergeTopologyData(
    topology: TopologyDto | LegacyTopologyDto | undefined,
    nodeMap: Map<number, number>,
    resources: ResourceDto[] = [],
    importedSections: TrainrunSectionDto[] = [],
  ): (sectionMap: Map<number, number>) => void {
    if (!topology) {
      return () => {};
    }
    const corridorKey = (corridor: CorridorPathDto) =>
      `${Math.min(corridor.sourceNodeId, corridor.targetNodeId)}:${Math.max(corridor.sourceNodeId, corridor.targetNodeId)}`;
    const existing = this.getTopologyData().corridorSegments;
    const reservedNodeIds = new Set([
      ...this.nodeService.getNodes().map((node) => node.getId()),
      ...existing.flatMap((corridor) => [
        corridor.sourceNodeId,
        corridor.targetNodeId,
        ...(corridor.pathPoints ?? []).flatMap((point) =>
          point.nodeId === undefined ? [] : [point.nodeId],
        ),
      ]),
    ]);
    const orphanNodeIds = new Map<number, number>();
    let nextOrphanNodeId = -1;
    const mapNodeId = (id: number): number => {
      const mappedNodeId = nodeMap.get(id) ?? orphanNodeIds.get(id);
      if (mappedNodeId !== undefined) {
        return mappedNodeId;
      }
      while (reservedNodeIds.has(nextOrphanNodeId)) {
        nextOrphanNodeId--;
      }
      const orphanNodeId = nextOrphanNodeId--;
      reservedNodeIds.add(orphanNodeId);
      orphanNodeIds.set(id, orphanNodeId);
      return orphanNodeId;
    };
    const sourceCorridors = this.readCorridorSegments(
      topology,
      (id) => nodeMap.get(id),
      importedSections,
    );
    const sectionIdsByCorridor = new Map<string, number[]>();
    sourceCorridors.flatMap(corridorPathToSegments).forEach((corridor) => {
      const sourceKey = corridorKey(corridor);
      const mappedKey = `${Math.min(mapNodeId(corridor.sourceNodeId), mapNodeId(corridor.targetNodeId))}:${Math.max(mapNodeId(corridor.sourceNodeId), mapNodeId(corridor.targetNodeId))}`;
      sectionIdsByCorridor.set(
        mappedKey,
        importedSections
          .filter(
            (section) =>
              `${Math.min(section.sourceNodeId, section.targetNodeId)}:${Math.max(section.sourceNodeId, section.targetNodeId)}` ===
              sourceKey,
          )
          .map((section) => section.id),
      );
    });
    const mappedCorridors = sourceCorridors.map((corridor) => {
      return {
        ...corridor,
        sourceNodeId: mapNodeId(corridor.sourceNodeId),
        targetNodeId: mapNodeId(corridor.targetNodeId),
        drawNodes: corridor.drawNodes.map((point) => ({
          ...point,
          ...(point.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...point.trainrunSectionIds]}),
        })),
        pathPoints: corridor.pathPoints?.map((point) => ({
          ...point,
          position: {...point.position},
          ...(point.nodeId === undefined ? {} : {nodeId: mapNodeId(point.nodeId)}),
          ...(point.trainrunSectionIds === undefined
            ? {}
            : {trainrunSectionIds: [...point.trainrunSectionIds]}),
        })),
        sourcePosition: {...corridor.sourcePosition},
        targetPosition: {...corridor.targetPosition},
      };
    });
    const merged = new Map<string, CorridorPathDto>();
    const importedNodes = new Map<
      string,
      {corridor: CorridorPathDto; existing: boolean; previousSectionIds: number[]}
    >();
    existing.flatMap(corridorPathToSegments).forEach((corridor) => {
      merged.set(corridorKey(corridor), corridor);
    });
    mappedCorridors.flatMap(corridorPathToSegments).forEach((corridor) => {
      const key = corridorKey(corridor);
      const previous = merged.get(key);
      if (!previous) {
        const source =
          corridor.resourceId === undefined
            ? undefined
            : resources.find((resource) => resource.id === corridor.resourceId);
        if (corridor.resourceId !== undefined && source?.trackCount === undefined) {
          throw new Error(`Missing imported track resource ${corridor.resourceId}`);
        }
        const resource = this.resourceService.createTrackResource(source?.trackCount ?? 2);
        importedNodes.set(key, {
          corridor,
          existing: false,
          previousSectionIds: [],
        });
        merged.set(key, {
          ...corridor,
          resourceId: resource.getId(),
          trainrunSectionIds: [],
          drawNodes: [],
          visualPath: null,
          visualTrainrunSectionPaths: [],
        });
      } else {
        importedNodes.set(key, {
          corridor,
          existing: true,
          previousSectionIds: [...(previous.trainrunSectionIds ?? [])],
        });
        if (corridor.manual && !previous.manual) {
          merged.set(key, {
            ...previous,
            manual: true,
            keepWhenUnused: true,
          });
        }
      }
    });
    this.setTopologyData({corridorSegments: [...merged.values()]});
    return (sectionMap) => {
      this.setTopologyData(this.topologyData);
      const segments = this.topologyData.corridorSegments.map((segment) => {
        const key = corridorKey(segment);
        const imported = importedNodes.get(key);
        if (!imported) return segment;
        const sourceIds = sectionIdsByCorridor.get(key) ?? [];
        const mappedIds = new Map(
          sourceIds.map((id) => {
            const mapped = sectionMap.get(id);
            if (mapped === undefined) {
              throw new CorridorTopologyError(`Cannot map imported trainrun section ${id}`);
            }
            if (!segment.trainrunSectionIds?.includes(mapped)) {
              throw new CorridorTopologyError(
                `Imported trainrun section ${id} is not on corridor ${key}`,
              );
            }
            return [id, mapped] as const;
          }),
        );
        const incoming = this.asVisualSegment({
          ...imported.corridor,
          trainrunSectionIds: sourceIds,
        });
        let visual: VisualCorridorSegment;
        if (!imported.existing) {
          visual = {
            ...incoming,
            resourceId: segment.resourceId,
            visualTrainrunSectionPaths: incoming.visualTrainrunSectionPaths.map((path) => {
              const trainrunSectionId = mappedIds.get(path.trainrunSectionId);
              if (trainrunSectionId === undefined) {
                throw new CorridorTopologyError(
                  `Cannot map imported trainrun section ${path.trainrunSectionId}`,
                );
              }
              return {...path, trainrunSectionId};
            }),
          };
        } else {
          visual = this.asVisualSegment(segment);
          const added = sourceIds.filter(
            (id) => !imported.previousSectionIds.includes(mappedIds.get(id)),
          );
          const usedByAdded = new Set(
            added.flatMap((id) => [...visualPathForSection(incoming, id)]),
          );
          const existingIds = new Set(visual.drawNodes.map((point) => point.id));
          const pointMap = new Map<string, string>();
          const currentDefault = visual.visualPath?.drawNodeIds ?? [];
          const incomingDefault = incoming.visualPath?.drawNodeIds ?? [];
          const sourcePoints = new Map(incoming.drawNodes.map((point) => [point.id, point]));
          const targetPoints = new Map(visual.drawNodes.map((point) => [point.id, point]));
          if (
            currentDefault.length === incomingDefault.length &&
            incomingDefault.every((id, index) => {
              const source = sourcePoints.get(id);
              const target = targetPoints.get(currentDefault[index]);
              return (
                id === currentDefault[index] &&
                source &&
                target &&
                source.x === target.x &&
                source.y === target.y
              );
            })
          ) {
            incomingDefault.forEach((id, index) => pointMap.set(id, currentDefault[index]));
          }
          let nextId = 0;
          const points = incoming.drawNodes.flatMap((point) => {
            const mapped = pointMap.get(point.id);
            if (mapped !== undefined) {
              return [];
            }
            const target = targetPoints.get(point.id);
            if (
              !usedByAdded.has(point.id) &&
              target &&
              target.x === point.x &&
              target.y === point.y
            ) {
              return [];
            }
            if (!usedByAdded.has(point.id)) {
              return [];
            }
            let id = point.id;
            if (existingIds.has(id)) {
              while (existingIds.has(`p${nextId}`)) nextId++;
              id = `p${nextId++}`;
            }
            existingIds.add(id);
            pointMap.set(point.id, id);
            return [{...point, id}];
          });
          visual = {
            ...visual,
            ...(incoming.keepWhenUnused ? {keepWhenUnused: true} : {}),
            drawNodes: [...visual.drawNodes, ...points],
            visualTrainrunSectionPaths: [
              ...visual.visualTrainrunSectionPaths.filter(
                (path) => !added.some((id) => mappedIds.get(id) === path.trainrunSectionId),
              ),
              ...added.flatMap((id) => {
                const drawNodeIds = visualPathForSection(incoming, id).map((pointId) => {
                  const mapped = pointMap.get(pointId);
                  if (mapped === undefined) {
                    throw new CorridorTopologyError(`Cannot map DrawNode ${pointId}`);
                  }
                  return mapped;
                });
                const hasOverride = incoming.visualTrainrunSectionPaths.some(
                  (path) => path.trainrunSectionId === id,
                );
                if (
                  !hasOverride &&
                  drawNodeIds.length === currentDefault.length &&
                  drawNodeIds.every((pointId, index) => pointId === currentDefault[index])
                ) {
                  return [];
                }
                return [{trainrunSectionId: mappedIds.get(id), drawNodeIds}];
              }),
            ],
          };
        }
        return toRuntimeVisualSegment(
          visual,
          segment.trainrunSectionIds ?? [],
          segment.sourcePosition,
          segment.targetPosition,
        );
      });
      this.setTopologyData({corridorSegments: segments});
    };
  }

  removeCorridorsForNode(nodeId: number) {
    const corridors = this.getTopologyData()
      .corridorSegments.flatMap(corridorPathToSegments)
      .filter((corridor) => corridor.sourceNodeId !== nodeId && corridor.targetNodeId !== nodeId);
    this.setTopologyData({corridorSegments: corridors});
  }

  getTrainruns(): Trainrun[] {
    return this.trainrunService.getTrainruns();
  }

  getTrainrunSections() {
    return this.trainrunSectionService.getTrainrunSections();
  }

  getTrainrunSectionsByTrainrunId(trainrunId: number) {
    return this.trainrunSectionService.getAllTrainrunSectionsForTrainrun(trainrunId);
  }

  getTrainrunCategory(categoryId: number): TrainrunCategory {
    const found = this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunCategories.find(
      (trainrunCategory) => trainrunCategory.id === categoryId,
    );
    if (found === undefined) {
      return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunCategories.at(0);
    }
    return found;
  }

  getTrainrunFrequency(frequencyId: number): TrainrunFrequency {
    const found = this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunFrequencies.find(
      (trainrunFrequency) => trainrunFrequency.id === frequencyId,
    );
    if (found === undefined) {
      return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunFrequencies.at(0);
    }
    return found;
  }

  getTrainrunTimeCategory(timeCategoryId: number): TrainrunTimeCategory {
    const found = this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunTimeCategories.find(
      (trainrunTimeCategory) => trainrunTimeCategory.id === timeCategoryId,
    );
    if (found === undefined) {
      return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunTimeCategories.at(0);
    }
    return found;
  }

  getTrainrunCategories(): TrainrunCategory[] {
    return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunCategories;
  }

  getTrainrunFrequencies(): TrainrunFrequency[] {
    return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunFrequencies;
  }

  getTrainrunTimeCategories(): TrainrunTimeCategory[] {
    return this.netzgrafikDtoStore.netzgrafikDto.metadata.trainrunTimeCategories;
  }

  getAnalyticsSettings(): AnalyticsSettingsDto {
    return (
      this.netzgrafikDtoStore.netzgrafikDto.metadata.analyticsSettings || {
        originDestinationSettings: {connectionPenalty: DEFAULT_CONNECTION_PENALTY},
      }
    );
  }

  setAnalyticsSettings(analyticsSettings: AnalyticsSettingsDto) {
    this.netzgrafikDtoStore.netzgrafikDto.metadata.analyticsSettings = analyticsSettings;
  }

  getTrafficSide(): TrafficSide {
    return this.netzgrafikDtoStore.netzgrafikDto.metadata.trafficSide || "leftHand";
  }

  setTrafficSide(trafficSideType: TrafficSide) {
    this.netzgrafikDtoStore.netzgrafikDto.metadata.trafficSide = trafficSideType || "leftHand";
    SimpleTrainrunSectionRouter.setTrafficSideType(trafficSideType);
  }

  getSectionRenderingStyle(): SectionRenderingStyle {
    return (
      this.netzgrafikDtoStore.netzgrafikDto.metadata.sectionRenderingStyle ||
      DEFAULT_SECTION_RENDERING_STYLE
    );
  }

  setSectionRenderingStyle(sectionRenderingStyleType: SectionRenderingStyle) {
    this.netzgrafikDtoStore.netzgrafikDto.metadata.sectionRenderingStyle =
      sectionRenderingStyleType || DEFAULT_SECTION_RENDERING_STYLE;
  }

  getDirections(): Direction[] {
    return Object.values(Direction);
  }

  getBetriebspunktNameBaseData(betriebspunktName: string): BaseData {
    return this.baseDataService.getBaseDataByBetriebspunktName(betriebspunktName);
  }

  /**
   * Returns an observable that emits if the current NetzgrafikDto in the editor is modified by the user.
   *
   * @param changeTimeout time [ms] to await further changes before emitting a change event
   */
  getNetzgrafikChangesObservable(changeTimeout: number): Observable<void> {
    return combineLatest([
      this.nodeService.nodes,
      this.trainrunSectionService.trainrunSections,
      this.trainrunService.trainruns,
      this.baseDataService.baseDataObservable,
      this.resourceService.resourceObservable,
      this.noteService.notes,
      this.labelService.labels,
      this.labelGroupService.labelGroups,
      this.filterService.filterSetting,
    ]).pipe(
      skip(1),
      map((): void => null),
      debounceTime(changeTimeout),
    );
  }

  getNetzgrafikLoadedInfo(): Observable<NetzgrafikLoadedInfo> {
    return this.netzgrafikLoadedInfo;
  }

  ensureAllResourcesLinkedToNetzgrafikObjects() {
    // Ensures that a resource has exactly one node attached. This function is important
    // to maintain the relationship between the resource and the node correctly and to
    // avoid errors.
    // fix: https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/522
    const resIds: number[] = [];
    // collect all resource (attached to node)
    this.nodeService.getNodes().forEach((n) => {
      resIds.push(n.getResourceId());
    });
    this.getTopologyData().corridorSegments.forEach((segment) => {
      if (segment.resourceId !== undefined) resIds.push(segment.resourceId);
    });
    // clean / fix resource objects which have no attechment.
    this.resourceService.clearUnlinkedResources(resIds);
  }
}
