import {
  migrateLegacyVisualSegment,
  mergeVisualSegments,
  validateVisualSegment,
  VisualCorridorSegment,
  visualPathForSection,
} from "./corridor-visual-path";

describe("corridor visual paths", () => {
  it("migrates shared and individual legacy points without changing each section's path", () => {
    const segment = migrateLegacyVisualSegment(
      {
        sourceNodeId: 1,
        targetNodeId: 2,
        sourcePosition: {x: 0, y: 0},
        targetPosition: {x: 10, y: 0},
        drawNodes: [
          {x: 1, y: 0, trainrunSectionIds: [10, 11]},
          {x: 2, y: 0, trainrunSectionIds: [10], shared: false},
          {x: 3, y: 0, trainrunSectionIds: [11], shared: false},
        ],
        manual: true,
      },
      [10, 11],
    );

    validateVisualSegment(segment, new Set([10, 11]));
    expect(segment.visualPath).toEqual({drawNodeIds: ["p0"]});
    expect(visualPathForSection(segment, 10)).toEqual(["p0", "p1"]);
    expect(visualPathForSection(segment, 11)).toEqual(["p0", "p2"]);
    expect(visualPathForSection(segment, 12)).toEqual(["p0"]);
    expect(segment.keepWhenUnused).toBeTrue();
    expect(segment.drawNodes.map((point) => point.keepWhenUnused)).toEqual([true, false, false]);
  });

  it("keeps individual order and an explicitly empty path distinct from the common path", () => {
    const segment: VisualCorridorSegment = {
      sourceNodeId: 1,
      targetNodeId: 2,
      drawNodes: [
        {id: "p1", x: 1, y: 0},
        {id: "p2", x: 2, y: 0},
      ],
      visualPath: {drawNodeIds: ["p1", "p2"]},
      visualSectionPaths: [
        {sectionId: 10, drawNodeIds: ["p2", "p1"]},
        {sectionId: 11, drawNodeIds: []},
      ],
    };
    validateVisualSegment(segment, new Set([10, 11]));
    expect(visualPathForSection(segment, 10)).toEqual(["p2", "p1"]);
    expect(visualPathForSection(segment, 11)).toEqual([]);
    expect(visualPathForSection(segment, 12)).toEqual(["p1", "p2"]);
    segment.visualPath = null;
    expect(visualPathForSection(segment, 12)).toEqual([]);
  });

  it("rejects dangling point references and paths assigned to another segment", () => {
    const segment: VisualCorridorSegment = {
      sourceNodeId: 1,
      targetNodeId: 2,
      drawNodes: [{id: "p1", x: 1, y: 0}],
      visualPath: {drawNodeIds: ["missing"]},
      visualSectionPaths: [],
    };
    expect(() => validateVisualSegment(segment, new Set([10]))).toThrowError(
      "Unknown DrawNode ID: missing",
    );
    segment.visualPath = null;
    segment.visualSectionPaths = [{sectionId: 11, drawNodeIds: ["p1"]}];
    expect(() => validateVisualSegment(segment, new Set([10]))).toThrowError(
      "Section 11 does not belong to this segment",
    );
  });

  it("rejects repeated visits to a point instead of silently collapsing them", () => {
    const segment: VisualCorridorSegment = {
      sourceNodeId: 1,
      targetNodeId: 2,
      drawNodes: [{id: "p1", x: 1, y: 0}],
      visualPath: null,
      visualSectionPaths: [{sectionId: 10, drawNodeIds: ["p1", "p1"]}],
    };
    expect(() => validateVisualSegment(segment, new Set([10]))).toThrowError(
      "Repeated DrawNode ID in path: p1",
    );
  });

  it("joins ordered paths while remapping colliding segment-local point IDs", () => {
    const first: VisualCorridorSegment = {
      sourceNodeId: 1,
      targetNodeId: 2,
      drawNodes: [
        {id: "a", x: 10, y: 0},
        {id: "b", x: 20, y: 0},
      ],
      visualPath: {drawNodeIds: ["b", "a"]},
      visualSectionPaths: [{sectionId: 10, drawNodeIds: ["a", "b"]}],
    };
    const second: VisualCorridorSegment = {
      sourceNodeId: 3,
      targetNodeId: 2,
      drawNodes: [
        {id: "a", x: 30, y: 0},
        {id: "b", x: 40, y: 0},
      ],
      visualPath: {drawNodeIds: ["a", "b"]},
      visualSectionPaths: [{sectionId: 20, drawNodeIds: ["b", "a"]}],
    };
    const merged = mergeVisualSegments(first, second, 2, [
      {sectionId: 100, firstSectionId: 10, secondSectionId: 20},
    ]);
    const positions = new Map(merged.drawNodes.map((point) => [point.id, point.x]));
    expect(merged.visualPath.drawNodeIds.map((id) => positions.get(id))).toEqual([20, 10, 40, 30]);
    expect(visualPathForSection(merged, 100).map((id) => positions.get(id))).toEqual([
      10, 20, 30, 40,
    ]);
    expect(new Set(merged.drawNodes.map((point) => point.id)).size).toBe(4);
  });
});
