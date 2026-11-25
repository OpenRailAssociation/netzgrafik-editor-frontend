import {Port} from "../../models/port.model";
import {PortAlignment} from "../../data-structures/technical.data.structures";
import {
  mergeWithLockedPorts,
  movePortToSide,
  placePorts,
  placePortsKeepingGaps,
  placeSide,
} from "./port-ordering.placement";

const makePorts = (count: number) => Array.from({length: count}, () => new Port());

// Creates ports from [alignment, positionIndex] pairs:
const makeSidePorts = (defs: [PortAlignment, number][]) =>
  defs.map(([alignment, index]) => {
    const port = new Port();
    port.setPositionAlignment(alignment);
    port.setPositionIndex(index);
    return port;
  });

const getPlacement = (ports: Port[]) =>
  ports.map((p) => [p.getPositionAlignment(), p.getPositionIndex()]);

describe("placeSide", () => {
  it("places free ports contiguously", () => {
    const [a, b, c] = makePorts(3);
    placeSide([a, b, c]);
    expect([a, b, c].map((p) => p.getPositionIndex())).toEqual([0, 1, 2]);
  });

  it("keeps the slot of a locked port, leaving gaps before it", () => {
    const [a, l, b] = makePorts(3);
    placeSide([a, l, b], (p) => (p === l ? 2 : undefined));
    expect([a, l, b].map((p) => p.getPositionIndex())).toEqual([0, 2, 3]);
  });

  it("moves free ports that don't fit before a locked port right after it", () => {
    const [a, b, l, c] = makePorts(4);
    placeSide([a, b, l, c], (p) => (p === l ? 1 : undefined));
    expect([a, l, b, c].map((p) => p.getPositionIndex())).toEqual([0, 1, 2, 3]);
  });

  it("throws when two ports are locked on the same slot", () => {
    const [l1, l2] = makePorts(2);
    expect(() => placeSide([l1, l2], () => 0)).toThrow();
  });
});

describe("placePorts", () => {
  it("places each side contiguously, following the array order", () => {
    const ports = makeSidePorts([
      [PortAlignment.Left, 4],
      [PortAlignment.Right, 0],
      [PortAlignment.Left, 1],
    ]);
    placePorts(ports);
    expect(getPlacement(ports)).toEqual([
      [PortAlignment.Left, 0],
      [PortAlignment.Right, 0],
      [PortAlignment.Left, 1],
    ]);
  });
});

describe("movePortToSide", () => {
  it("puts the moved port after the last port of its new side", () => {
    const ports = makeSidePorts([
      [PortAlignment.Left, 7],
      [PortAlignment.Top, 0],
      [PortAlignment.Top, 2],
    ]);
    movePortToSide(ports[0], ports, PortAlignment.Top);
    expect(getPlacement(ports)).toEqual([
      [PortAlignment.Top, 3],
      [PortAlignment.Top, 0],
      [PortAlignment.Top, 2],
    ]);
  });

  it("puts the moved port on slot 0 of an empty side", () => {
    const ports = makeSidePorts([[PortAlignment.Left, 7]]);
    movePortToSide(ports[0], ports, PortAlignment.Right);
    expect(getPlacement(ports)).toEqual([[PortAlignment.Right, 0]]);
  });

  it("keeps the index of a port that stays on its side", () => {
    const ports = makeSidePorts([
      [PortAlignment.Left, 7],
      [PortAlignment.Left, 9],
    ]);
    movePortToSide(ports[0], ports, PortAlignment.Left);
    expect(getPlacement(ports)).toEqual([
      [PortAlignment.Left, 7],
      [PortAlignment.Left, 9],
    ]);
  });
});

describe("placePortsKeepingGaps", () => {
  it("keeps gaps", () => {
    const ports = makeSidePorts([
      [PortAlignment.Left, 1],
      [PortAlignment.Left, 3],
    ]);
    placePortsKeepingGaps(ports);
    expect(getPlacement(ports)).toEqual([
      [PortAlignment.Left, 1],
      [PortAlignment.Left, 3],
    ]);
  });

  it("moves ports away from a taken slot, shifting the next ones", () => {
    const ports = makeSidePorts([
      [PortAlignment.Top, 0],
      [PortAlignment.Top, 2],
      [PortAlignment.Top, 2],
      [PortAlignment.Top, 3],
      [PortAlignment.Top, 5],
    ]);
    placePortsKeepingGaps(ports);
    expect(getPlacement(ports).map(([, index]) => index)).toEqual([0, 2, 3, 4, 5]);
  });

  it("moves free ports away from locked slots", () => {
    const ports = makeSidePorts([
      [PortAlignment.Top, 1],
      [PortAlignment.Top, 1],
    ]);
    const [free, locked] = ports;
    placePortsKeepingGaps(ports, (p) => (p === locked ? 1 : undefined));
    expect([free, locked].map((p) => p.getPositionIndex())).toEqual([2, 1]);
  });
});

describe("mergeWithLockedPorts", () => {
  it("inserts free ports among locked ports, keeping the order of free ports", () => {
    const [a, b, l] = makePorts(3);
    // b and a disagree on which side of l they should be, so a wins as it comes first:
    const ranks = new Map([
      [b, 0],
      [l, 1],
      [a, 2],
    ]);
    const merged = mergeWithLockedPorts(
      [a, b],
      [l],
      (x, y) => ranks.get(x) - ranks.get(y),
      (p) => (p === l ? 0 : undefined),
    );
    expect(merged).toEqual([l, a, b]);
  });
});
