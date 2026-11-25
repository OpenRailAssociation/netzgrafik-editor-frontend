import {buildNetwork, setPortOrder} from "./port-ordering.test-helpers";
import {insertGaps, STRAIGHT_LINES_WEIGHTS} from "./port-ordering.gaps";
import {Node} from "../../models/node.model";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {LockedSlotGetter} from "./port-ordering.placement";
import {optimizePorts} from "./port-ordering.algo";

// Returns [trainrunId, positionIndex] for each port of a side, in order:
const getSide = (node: Node, side: PortAlignment) =>
  node
    .getPorts()
    .filter((p) => p.getPositionAlignment() === side)
    .sort((a, b) => a.getPositionIndex() - b.getPositionIndex())
    .map((p) => [p.getTrainrunSection().getTrainrunId(), p.getPositionIndex()]);

const run = (node: Node, getLockedSlot?: LockedSlotGetter) => ({
  clutter: Math.round(insertGaps(node, STRAIGHT_LINES_WEIGHTS, getLockedSlot) * 1000) / 1000,
  left: getSide(node, PortAlignment.Left),
  right: getSide(node, PortAlignment.Right),
});

describe("insertGaps", () => {
  it("leaves compact sides untouched when straight transitions are already aligned", () => {
    const {nodesMap, trainrunIDs} = buildNetwork({
      nodes: {A: {x: 0, y: 100}, B: {x: 100, y: 100}, C: {x: 200, y: 100}},
      trainruns: [
        ["A", "B", "C"],
        ["A", "B", "C"],
      ],
    });
    const [t0, t1] = trainrunIDs;
    const b = nodesMap.get("B");
    setPortOrder(b, "left", [t0, t1]);
    setPortOrder(b, "right", [t0, t1]);

    expect(run(b)).toEqual({
      clutter: 0,
      left: [
        [t0, 0],
        [t1, 1],
      ],
      right: [
        [t0, 0],
        [t1, 1],
      ],
    });
  });

  it("adds a leading gap to align a straight transition", () => {
    // T0 runs A-B-C straight through B, T1 ends at B coming from D (west), above T0
    const {nodesMap, trainrunIDs} = buildNetwork({
      nodes: {A: {x: 0, y: 100}, B: {x: 100, y: 100}, C: {x: 200, y: 100}, D: {x: 0, y: 90}},
      trainruns: [
        ["A", "B", "C"],
        ["D", "B"],
      ],
    });
    const [t0, t1] = trainrunIDs;
    const b = nodesMap.get("B");
    setPortOrder(b, "left", [t1, t0]);
    setPortOrder(b, "right", [t0]);

    expect(run(b)).toEqual({
      clutter: STRAIGHT_LINES_WEIGHTS.leadingGaps,
      left: [
        [t1, 0],
        [t0, 1],
      ],
      right: [[t0, 1]],
    });
  });

  it("adds a middle gap to align a straight transition", () => {
    // T0 and T2 run A-B-C straight through B, T1 ends at B coming from D (west), between them
    const {nodesMap, trainrunIDs} = buildNetwork({
      nodes: {A: {x: 0, y: 100}, B: {x: 100, y: 100}, C: {x: 200, y: 100}, D: {x: 0, y: 90}},
      trainruns: [["A", "B", "C"], ["D", "B"], ["A", "B", "C"]],
    });
    const [t0, t1, t2] = trainrunIDs;
    const b = nodesMap.get("B");
    setPortOrder(b, "left", [t0, t1, t2]);
    setPortOrder(b, "right", [t0, t2]);

    expect(run(b)).toEqual({
      clutter: STRAIGHT_LINES_WEIGHTS.middleGaps,
      left: [
        [t0, 0],
        [t1, 1],
        [t2, 2],
      ],
      right: [
        [t0, 0],
        [t2, 2],
      ],
    });
  });

  describe("with locked ports", () => {
    // T0 runs A-B-C straight through B, T1 ends at B coming from D (west), above T0
    const setup = () => {
      const {nodesMap, trainrunIDs} = buildNetwork({
        nodes: {A: {x: 0, y: 100}, B: {x: 100, y: 100}, C: {x: 200, y: 100}, D: {x: 0, y: 90}},
        trainruns: [
          ["A", "B", "C"],
          ["D", "B"],
        ],
      });
      const [t0, t1] = trainrunIDs;
      const b = nodesMap.get("B");
      setPortOrder(b, "left", [t1, t0]);
      setPortOrder(b, "right", [t0]);
      const rightT0 = b.getPorts().find((p) => p.getPositionAlignment() === PortAlignment.Right);
      return {b, t0, t1, rightT0};
    };

    it("does not align a straight transition when a locked port prevents it", () => {
      const {b, t0, t1, rightT0} = setup();
      expect(run(b, (p) => (p === rightT0 ? 0 : undefined))).toEqual({
        clutter: 0.1,
        left: [
          [t1, 0],
          [t0, 1],
        ],
        right: [[t0, 0]],
      });
    });

    it("aligns a free port on its locked partner", () => {
      const {b, t0, t1, rightT0} = setup();
      expect(run(b, (p) => (p === rightT0 ? 2 : undefined))).toEqual({
        // One middle gap on the left, two leading gaps on the right:
        clutter: 0.15,
        left: [
          [t1, 0],
          [t0, 2],
        ],
        right: [[t0, 2]],
      });
    });
  });
});

describe("optimizePorts with gaps weights", () => {
  it("inserts a gap to keep a trainrun straight through a node", () => {
    // T0 runs A-B-C straight through B, T1 ends at B coming from D (west), above T0
    const {nodesMap, nodesArray, trainrunIDs} = buildNetwork({
      nodes: {A: {x: 0, y: 100}, B: {x: 100, y: 100}, C: {x: 200, y: 100}, D: {x: 0, y: 90}},
      trainruns: [
        ["A", "B", "C"],
        ["D", "B"],
      ],
    });
    const [t0, t1] = trainrunIDs;
    const b = nodesMap.get("B");

    optimizePorts(nodesArray, STRAIGHT_LINES_WEIGHTS);

    expect({
      left: getSide(b, PortAlignment.Left),
      right: getSide(b, PortAlignment.Right),
    }).toEqual({
      left: [
        [t1, 0],
        [t0, 1],
      ],
      right: [[t0, 1]],
    });
  });
});
