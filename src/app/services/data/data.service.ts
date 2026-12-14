import {Injectable, OnDestroy} from "@angular/core";
import {
  CorridorPathDto,
  CorridorDrawNodeDto,
  CorridorSegmentTopologyDto,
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
  SectionRenderingStyle,
} from "src/app/data-structures/technical.data.structures";
import {
  buildCorridorPaths,
  corridorPathToSegments,
} from "../../view/editor-main-view/data-views/corridor.path";

export class NetzgrafikLoadedInfo {
  constructor(
    public load: boolean,
    public preview: boolean,
  ) {}
}

export const DEFAULT_CONNECTION_PENALTY = 5;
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

  loadNetzgrafikDto(netzgrafikDto: NetzgrafikDto, preview = false) {
    this.netzgrafikLoadedInfoSubject.next(new NetzgrafikLoadedInfo(true, preview));

    DataMigration.migrateNetzgrafikDto(netzgrafikDto);
    netzgrafikDto.topology ??= {corridors: []};

    this.netzgrafikDtoStore.netzgrafikDto = netzgrafikDto;
    SimpleTrainrunSectionRouter.setTrafficSideType(
      this.netzgrafikDtoStore.netzgrafikDto.metadata.trafficSide,
    );
    this.resourceService.setResourceData(this.netzgrafikDtoStore.netzgrafikDto.resources);
    this.topologyData = {
      corridorSegments: this.readCorridorSegments(netzgrafikDto.topology),
    };
    this.nodeService.setNodeData(this.netzgrafikDtoStore.netzgrafikDto.nodes);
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
    this.nodeService.unselectAllNodes();
    const nodeMap = this.nodeService.mergeNodes(netzgrafikDto.nodes);
    const finishTopology = this.mergeTopologyData(
      netzgrafikDto.topology,
      nodeMap,
      netzgrafikDto.resources,
    );
    const trainrunMap = this.trainrunService.mergeTrainruns(netzgrafikDto.trainruns);
    const sectionMap = new Map<number, number>();
    netzgrafikDto.trainrunSections.forEach((section) => {
      const before = this.trainrunSectionService.getTrainrunSections();
      const existing = before.find(
        (candidate) =>
          candidate.getTrainrunId() === trainrunMap.get(section.trainrunId) &&
          ((candidate.getSourceNodeId() === section.sourceNodeId &&
            candidate.getTargetNodeId() === section.targetNodeId) ||
            (candidate.getSourceNodeId() === section.targetNodeId &&
              candidate.getTargetNodeId() === section.sourceNodeId)),
      );
      if (existing) {
        const source = nodeMap.get(section.sourceNodeId);
        const target = nodeMap.get(section.targetNodeId);
        if (
          !(
            (existing.getSourceNodeId() === source && existing.getTargetNodeId() === target) ||
            (existing.getSourceNodeId() === target && existing.getTargetNodeId() === source)
          )
        ) {
          throw new Error(`Cannot safely merge imported trainrun section ${section.id}`);
        }
      }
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
      topology: this.getGroupedTopology(),
    };
  }

  private readCorridorSegments(topology: TopologyDto | LegacyTopologyDto): CorridorPathDto[] {
    return topology.corridors.flatMap((corridor) =>
      "corridorSegments" in corridor ? corridor.corridorSegments : [corridor],
    );
  }

  private getGroupedTopology(): TopologyDto {
    const segments = this.topologyData.corridorSegments;
    const key = (source: number, target: number) =>
      `${Math.min(source, target)}:${Math.max(source, target)}`;
    const byKey = new Map(
      segments.map((segment) => [key(segment.sourceNodeId, segment.targetNodeId), segment]),
    );
    const graph = new Map<number, Set<number>>();
    segments.forEach((segment) => {
      const {sourceNodeId: source, targetNodeId: target} = segment;
      if (source === target) {
        throw new Error(`Invalid corridor segment ${source}:${target}`);
      }
      if (!graph.has(source)) graph.set(source, new Set());
      if (!graph.has(target)) graph.set(target, new Set());
      graph.get(source).add(target);
      graph.get(target).add(source);
    });
    const boundaries = new Set<number>();
    this.trainrunSectionService.getTrainrunSections().forEach((section) => {
      [section.getSourceNodeId(), section.getTargetNodeId()].forEach((nodeId) => {
        const node = this.nodeService.getNodeFromId(nodeId);
        if (node?.isEndNode(section)) boundaries.add(nodeId);
      });
    });
    graph.forEach((neighbors, nodeId) => {
      if (neighbors.size !== 2) return;
      const counts = [...neighbors].map((neighbor) => {
        const segment = byKey.get(key(nodeId, neighbor));
        if (!segment || segment.resourceId === undefined) {
          throw new Error(`Missing resource for corridor segment ${nodeId}:${neighbor}`);
        }
        return this.getCorridorTrackCount(segment.resourceId);
      });
      if (counts[0] !== counts[1]) boundaries.add(nodeId);
    });
    return {
      corridors: buildCorridorPaths(graph, boundaries).map((nodes) => ({
        corridorSegments: nodes.slice(1).map((nodeId, index) => {
          const segment = byKey.get(key(nodes[index], nodeId));
          if (!segment) throw new Error(`Missing corridor segment ${nodes[index]}:${nodeId}`);
          const {pathPoints: _pathPoints, ...directSegment} = segment;
          return directSegment;
        }),
      })),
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
      return {
        ...segment,
        resourceId,
        trainrunSectionIds: currentIds,
        drawNodes: segment.drawNodes.flatMap((node) => {
          const ids =
            node.trainrunSectionIds === undefined
              ? currentIds
              : node.trainrunSectionIds.filter((id) => currentIdSet.has(id));
          const updated = new Set(ids);
          if (node.shared !== false) addedIds.forEach((id) => updated.add(id));
          if (!(node.retainWhenEmpty ?? node.shared !== false) && updated.size === 0) return [];
          return [{...node, trainrunSectionIds: [...updated].sort((a, b) => a - b)}];
        }),
      };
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
    });
  }

  cloneCorridorResource(resourceId: number): number {
    return this.resourceService.createTrackResource(this.getCorridorTrackCount(resourceId)).getId();
  }

  private validateImportedDrawNodeSections(dto: NetzgrafikDto) {
    if (!dto.topology) return;
    const counts = new Map<number, number>();
    dto.trainrunSections.forEach((section) =>
      counts.set(section.id, (counts.get(section.id) ?? 0) + 1),
    );
    this.readCorridorSegments(dto.topology).forEach((corridor) => {
      [...corridor.drawNodes, ...(corridor.pathPoints ?? [])].forEach((node) => {
        node.trainrunSectionIds?.forEach((id) => {
          if (counts.get(id) !== 1) {
            throw new Error(`Cannot map imported trainrun section ${id}`);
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
              throw new Error(`Imported trainrun section ${id} is not on its corridor`);
            }
          });
        });
      });
    });
  }

  private mergeTopologyData(
    topology: TopologyDto | LegacyTopologyDto | undefined,
    nodeMap: Map<number, number>,
    resources: ResourceDto[] = [],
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
    const mappedCorridors = this.readCorridorSegments(topology).map((corridor) => {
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
    const importedNodes = new Map<string, CorridorDrawNodeDto[]>();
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
        importedNodes.set(key, corridor.drawNodes);
        merged.set(key, {
          ...corridor,
          resourceId: resource.getId(),
          trainrunSectionIds: [],
          drawNodes: corridor.drawNodes.map(({x, y}) => ({x, y})),
        });
      } else {
        const importDrawNodes =
          !previous.manual && previous.drawNodes.length === 0 && corridor.drawNodes.length > 0;
        if (importDrawNodes) importedNodes.set(key, corridor.drawNodes);
        if (importDrawNodes || (corridor.manual && !previous.manual)) {
          merged.set(key, {
            ...previous,
            ...(corridor.manual ? {manual: true} : {}),
            ...(importDrawNodes ? {drawNodes: corridor.drawNodes.map(({x, y}) => ({x, y}))} : {}),
          });
        }
      }
    });
    this.setTopologyData({corridorSegments: [...merged.values()]});
    return (sectionMap) => {
      this.setTopologyData(this.topologyData);
      const segments = this.topologyData.corridorSegments.map((segment) => {
        const nodes = importedNodes.get(corridorKey(segment));
        if (!nodes) return segment;
        const drawNodes = nodes.map((node) => ({
          ...node,
          ...(node.trainrunSectionIds === undefined
            ? {}
            : {
                trainrunSectionIds: node.trainrunSectionIds.map((id) => {
                  const mapped = sectionMap.get(id);
                  if (mapped === undefined) {
                    throw new Error(`Cannot map imported trainrun section ${id}`);
                  }
                  if (!segment.trainrunSectionIds?.includes(mapped)) {
                    throw new Error(
                      `Imported trainrun section ${id} is not on corridor ${corridorKey(segment)}`,
                    );
                  }
                  return mapped;
                }),
              }),
        }));
        return {...segment, drawNodes};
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
