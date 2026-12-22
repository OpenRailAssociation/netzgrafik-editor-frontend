import {CorridorPathDto} from "./business.data.structures";

export interface VisualDrawNode {
  id: string;
  x: number;
  y: number;
}

export interface VisualPath {
  drawNodeIds: string[];
}

export interface VisualTrainrunSectionPath extends VisualPath {
  trainrunSectionId: number;
}

export interface VisualCorridorSegment {
  sourceNodeId: number;
  targetNodeId: number;
  resourceId?: number;
  keepWhenUnused?: boolean;
  drawNodes: VisualDrawNode[];
  visualPath: VisualPath | null;
  visualTrainrunSectionPaths: VisualTrainrunSectionPath[];
}

export interface VisualSegmentMergeSection {
  sectionId: number;
  firstSectionId: number;
  secondSectionId: number;
}

export class VisualPathValidationError extends Error {}

export function migrateLegacyVisualSegment(
  segment: CorridorPathDto,
  sectionIds: readonly number[],
): VisualCorridorSegment {
  const drawNodes = segment.drawNodes.map((node, index) => ({
    id: `p${index}`,
    x: node.x,
    y: node.y,
  }));
  const defaultIds = segment.drawNodes.flatMap((node, index) =>
    node.shared !== false ? [drawNodes[index].id] : [],
  );
  const visualTrainrunSectionPaths = sectionIds.flatMap((sectionId) => {
    const drawNodeIds = segment.drawNodes.flatMap((node, index) =>
      node.trainrunSectionIds === undefined || node.trainrunSectionIds.includes(sectionId)
        ? [drawNodes[index].id]
        : [],
    );
    return drawNodeIds.length === defaultIds.length &&
      drawNodeIds.every((id, index) => id === defaultIds[index])
      ? []
      : [{trainrunSectionId: sectionId, drawNodeIds}];
  });
  return {
    sourceNodeId: segment.sourceNodeId,
    targetNodeId: segment.targetNodeId,
    ...(segment.resourceId === undefined ? {} : {resourceId: segment.resourceId}),
    keepWhenUnused: segment.manual === true,
    drawNodes,
    visualPath: defaultIds.length ? {drawNodeIds: defaultIds} : null,
    visualTrainrunSectionPaths,
  };
}

export function toRuntimeVisualSegment(
  segment: VisualCorridorSegment,
  sectionIds: readonly number[],
  sourcePosition: {x: number; y: number},
  targetPosition: {x: number; y: number},
): CorridorPathDto {
  validateVisualSegment(segment, new Set(sectionIds));
  const defaultIds = new Set(segment.visualPath?.drawNodeIds ?? []);
  return {
    ...segment,
    sourcePosition,
    targetPosition,
    manual: segment.keepWhenUnused,
    trainrunSectionIds: [...sectionIds],
    drawNodes: segment.drawNodes.map((point) => ({
      ...point,
      trainrunSectionIds: sectionIds.filter((id) =>
        visualPathForSection(segment, id).includes(point.id),
      ),
      shared: defaultIds.has(point.id),
      retainWhenEmpty: defaultIds.has(point.id),
    })),
  };
}

export function validateVisualSegment(
  segment: VisualCorridorSegment,
  sectionIds: ReadonlySet<number>,
): void {
  if (!Array.isArray(segment.drawNodes)) {
    throw new VisualPathValidationError("DrawNodes must be an array");
  }
  if (!Array.isArray(segment.visualTrainrunSectionPaths)) {
    throw new VisualPathValidationError("Section visual paths must be an array");
  }
  if (segment.keepWhenUnused !== undefined && typeof segment.keepWhenUnused !== "boolean") {
    throw new VisualPathValidationError("Invalid corridor keepWhenUnused flag");
  }
  if (segment.sourceNodeId === segment.targetNodeId) {
    throw new VisualPathValidationError("Corridor endpoints must differ");
  }
  const pointIds = new Set<string>();
  segment.drawNodes.forEach((point) => {
    if (!point || typeof point.id !== "string" || !point.id || pointIds.has(point.id)) {
      if (!point) throw new VisualPathValidationError("Invalid DrawNode");
      throw new VisualPathValidationError(`Duplicate or empty DrawNode ID: ${point.id}`);
    }
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new VisualPathValidationError(`Invalid DrawNode position: ${point.id}`);
    }
    pointIds.add(point.id);
  });
  const validatePath = (path: VisualPath) => {
    if (!path || !Array.isArray(path.drawNodeIds)) {
      throw new VisualPathValidationError("DrawNode path must be an array");
    }
    const visited = new Set<string>();
    path.drawNodeIds.forEach((id) => {
      if (!pointIds.has(id)) throw new VisualPathValidationError(`Unknown DrawNode ID: ${id}`);
      if (visited.has(id)) {
        throw new VisualPathValidationError(`Repeated DrawNode ID in path: ${id}`);
      }
      visited.add(id);
    });
  };
  if (segment.visualPath !== null) validatePath(segment.visualPath);
  const assignedSections = new Set<number>();
  segment.visualTrainrunSectionPaths.forEach((path) => {
    if (!path) throw new VisualPathValidationError("Invalid section visual path");
    if (!sectionIds.has(path.trainrunSectionId)) {
      throw new VisualPathValidationError(
        `Section ${path.trainrunSectionId} does not belong to this segment`,
      );
    }
    if (assignedSections.has(path.trainrunSectionId)) {
      throw new VisualPathValidationError(
        `Duplicate visual path for section ${path.trainrunSectionId}`,
      );
    }
    assignedSections.add(path.trainrunSectionId);
    validatePath(path);
  });
}

export function visualPathForSection(
  segment: VisualCorridorSegment,
  sectionId: number,
): readonly string[] {
  return (
    segment.visualTrainrunSectionPaths.find((path) => path.trainrunSectionId === sectionId)
      ?.drawNodeIds ??
    segment.visualPath?.drawNodeIds ??
    []
  );
}

export function mergeVisualSegments(
  first: VisualCorridorSegment,
  second: VisualCorridorSegment,
  intermediateNodeId: number,
  sections: readonly VisualSegmentMergeSection[],
): VisualCorridorSegment {
  const outerNode = (segment: VisualCorridorSegment) => {
    if (segment.sourceNodeId === intermediateNodeId) return segment.targetNodeId;
    if (segment.targetNodeId === intermediateNodeId) return segment.sourceNodeId;
    throw new VisualPathValidationError("Segments do not meet at the intermediate node");
  };
  const firstOuter = outerNode(first);
  const secondOuter = outerNode(second);
  if (firstOuter === secondOuter) {
    throw new VisualPathValidationError("Merged corridor endpoints must differ");
  }
  const sourceNodeId = Math.min(firstOuter, secondOuter);
  const targetNodeId = Math.max(firstOuter, secondOuter);
  const ordered = firstOuter === sourceNodeId ? [first, second] : [second, first];
  const originalIds = new Set([...first.drawNodes, ...second.drawNodes].map((point) => point.id));
  const usedIds = new Set<string>();
  const mappings = new Map<VisualCorridorSegment, Map<string, string>>();
  let nextId = 0;
  const drawNodes = ordered.flatMap((segment) => {
    const mapping = new Map<string, string>();
    mappings.set(segment, mapping);
    return segment.drawNodes.map((point) => {
      let id = point.id;
      if (usedIds.has(id)) {
        while (usedIds.has(`p${nextId}`) || originalIds.has(`p${nextId}`)) nextId++;
        id = `p${nextId++}`;
      }
      usedIds.add(id);
      mapping.set(point.id, id);
      return {...point, id};
    });
  });
  const orient = (segment: VisualCorridorSegment, from: number, ids: readonly string[]) => {
    const oriented = segment.sourceNodeId === from ? ids : [...ids].reverse();
    return oriented.map((id) => {
      const mapped = mappings.get(segment)?.get(id);
      if (mapped === undefined) throw new VisualPathValidationError(`Unknown DrawNode ID: ${id}`);
      return mapped;
    });
  };
  const joined = (firstIds: readonly string[], secondIds: readonly string[]) => {
    return [
      ...orient(ordered[0], sourceNodeId, ordered[0] === first ? firstIds : secondIds),
      ...orient(ordered[1], intermediateNodeId, ordered[1] === first ? firstIds : secondIds),
    ];
  };
  const defaultIds = joined(
    first.visualPath?.drawNodeIds ?? [],
    second.visualPath?.drawNodeIds ?? [],
  );
  const visualTrainrunSectionPaths = sections.flatMap((section) => {
    const ids = joined(
      visualPathForSection(first, section.firstSectionId),
      visualPathForSection(second, section.secondSectionId),
    );
    const individual =
      first.visualTrainrunSectionPaths.some(
        (path) => path.trainrunSectionId === section.firstSectionId,
      ) ||
      second.visualTrainrunSectionPaths.some(
        (path) => path.trainrunSectionId === section.secondSectionId,
      );
    return !individual &&
      ids.length === defaultIds.length &&
      ids.every((id, index) => id === defaultIds[index])
      ? []
      : [{trainrunSectionId: section.sectionId, drawNodeIds: ids}];
  });
  return {
    sourceNodeId,
    targetNodeId,
    ...(first.resourceId === undefined ? {} : {resourceId: first.resourceId}),
    keepWhenUnused: first.keepWhenUnused || second.keepWhenUnused,
    drawNodes,
    visualPath:
      first.visualPath === null && second.visualPath === null ? null : {drawNodeIds: defaultIds},
    visualTrainrunSectionPaths,
  };
}
