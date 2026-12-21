# Corridor editor: data model

> This describes the current POC, not a production-readiness claim. DTO fields and synchronization are implemented in [business.data.structures.ts](../src/app/data-structures/business.data.structures.ts) and [data.service.ts](../src/app/services/data/data.service.ts).
> [Requirements](./corridor-editor.md) · [Roadmap](./corridor-editor-implementation.md) · [Routing and UX](./corridor-editor-routing-ux.md)

## 1. Overview

The network's business data and its visual routing geometry have different responsibilities:

```text
Netzgrafik
├── nodes[]                         real operational points
├── trainruns[]                     train services
├── trainrunSections[]              business sections between Nodes
├── resources[]                     Node and CorridorSegment resources
└── topology
    └── corridorSegments[]          one per unordered Node pair
        ├── sourceNodeId / targetNodeId
        ├── drawNodes[]             ordered geometry points
        └── resourceId              references resources[]
```

The flat segment list is the **serialized** representation and the only stored corridor data. Corridors are not stored: the editor derives visual Corridor groups at runtime from direct segments, train endpoints, branches and track counts. The editor also uses a flat list (`CorridorSegmentTopologyDto.corridorSegments`), with additional runtime endpoint positions and derived Section IDs; per-DrawNode assignments select the route for each Section.

## 2. Objects and ownership

| Object                                  | Identity / ownership                                              | Persisted fields and role                                                                                                      |
| --------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `Node`                                  | Existing unique Node ID                                           | Real operational point, business Ports and Transitions, possibly train stops. A Node can be the endpoint of multiple segments. |
| `Trainrun`                              | Existing unique Trainrun ID                                       | Train service and timetable; consists of business Sections.                                                                    |
| `TrainrunSection`                       | Existing unique Section ID; belongs to a Trainrun                 | Connects two real Nodes. Its assignments to segment geometry do not change its times or create stops.                          |
| `TopologyDto`                           | Optional on older network files                                   | `corridorSegments` is the flat list of serialized direct segments.                                                             |
| `CorridorSegmentDto`                    | Unordered endpoint Node pair in the POC; no persistent segment ID | Ordered DrawNodes, optional manual origin and Resource ID; endpoint positions are retained for dangling ends.                  |
| `DrawNode`                              | No persistent Node ID; a geometry point owned by a segment        | `x`, `y`, Section IDs and optional `shared`; virtual routing only, with no business ports, train times or stops.               |
| `Resource`                              | Existing unique Resource ID                                       | Each segment must have its own Resource. `trackCount` is 1, 2 or 4; `capacity` is separate.                                    |
| Virtual Port / Transition / RoutingLink | Derived during routing, not a stored business object              | Lays out each Section through a DrawNode without modifying stored Node Ports or Transitions.                                   |

```mermaid
erDiagram
    TOPOLOGY ||--o{ CORRIDOR_SEGMENT : contains
    NODE ||--o{ CORRIDOR_SEGMENT : "source endpoint"
    NODE ||--o{ CORRIDOR_SEGMENT : "target endpoint"
    CORRIDOR_SEGMENT ||--o{ DRAW_NODE : "contains ordered"
    CORRIDOR_SEGMENT ||--|| RESOURCE : "owns reference"
    CORRIDOR_SEGMENT ||--o{ TRAINRUN_SECTION : carries
    TRAINRUN ||--o{ TRAINRUN_SECTION : contains
```

The diagram describes intended cardinalities for synchronized, valid data, not a schema validator. The Section-to-segment relation is derived from endpoint pairs; it is not a stored segment reference. The DTO permits missing Resource and DrawNode Section references for compatibility; normalization supplies them. The editor uses an unordered endpoint pair as its key, but this alone is not proof that arbitrary imported duplicate pairs are rejected by every data path.

## 3. JSON representation

This example shows only the relevant fields. IDs 10, 15, 20 and 101–104 must refer to actual Nodes and Sections in the complete network.

```json
{
  "resources": [
    {"id": 55, "capacity": 2, "trackCount": 2},
    {"id": 56, "capacity": 2, "trackCount": 2}
  ],
  "topology": {
    "corridorSegments": [
      {
        "sourceNodeId": 10,
        "targetNodeId": 15,
        "drawNodes": [{"x": 220, "y": 40, "trainrunSectionIds": [101], "shared": false}],
        "manual": true,
        "resourceId": 55
      },
      {
        "sourceNodeId": 15,
        "targetNodeId": 20,
        "drawNodes": [],
        "manual": true,
        "resourceId": 56
      }
    ]
  }
}
```

Two tracks do not imply `capacity: 2`; the value shown is just an independent Resource field. Segment Section IDs are derived from the unordered Node pair at runtime, including an empty set for an unused segment; serialization does not write that derived list. Normalization orders endpoints by Node ID and reverses the DrawNode sequence when needed. A train travelling in reverse traverses its assigned points in reverse order.

Each DrawNode's `trainrunSectionIds` specifies the Sections using it. Missing IDs in older files mean all Sections on that segment; synchronization writes the current, sorted IDs. Missing `shared` is treated like true: newly associated Sections join shared DrawNodes, but previously excluded Sections remain excluded. `shared: false` can still list multiple Sections; it does not automatically gain new ones. During synchronization, `retainWhenEmpty` controls whether an unassigned point remains; when omitted it defaults to `shared !== false`. Explicitly detaching the last train uses the same lifetime rule. Merging unions assignments; the result is shared if either point was shared. The model supports different subsets of the segment's ordered points, not arbitrary independently ordered paths or parallel segment identities.

Saved filter settings may contain optional `filterDrawNodes`; true hides DrawNodes without changing routes. `corridorOnly` also hides DrawNodes regardless of that setting. Turning it off restores the separate DrawNode filter's effect. Display reset and reset-all clear both flags; display reset preserves train and label filters. Visual and export validation remains open.

## 4. Grouping and identity

```text
  Same track count, no train starts or ends at B:
  Corridor 1: [ A──B (2 tracks), B──C (2 tracks) ]

  Different track counts, or a train begins/ends at B:
  Corridor 1: [ A──B (2 tracks) ]
  Corridor 2: [ B──C (4 tracks) ]
```

A degree-two Node can be inside a group only when no train starts or ends there and both adjacent segments have the same track count. Branches form group boundaries. Groups are derived again when the topology changes; a track change may merge or split them. The current path builder handles cycles by emitting unvisited cycle edges as separate paths. No persistent Corridor ID is promised.

A direct segment is identified by its unordered endpoint pair. An indirect connection does not prevent another direct connection; different direct pairs and cycles are permitted. Separate parallel direct segments and per-train alternatives between the same endpoints require a future explicit identity and are not assumed here.

## 5. Lifecycle and operations

### Creation and deletion

- An existing Section can cause a missing automatic segment to be created, with its own default two-track Resource.
- A manually created or edited segment can remain with zero Sections. The corridor view filters out an automatic segment with no Sections when rebuilding its corridors; synchronization alone does not perform that filter.
- Deleting a DrawNode removes only geometry. Corridor deletion is blocked if any selected segment carries a Section; empty segments can be removed. Deleting a real Node follows existing business rules.

### Split, merge and reattachment

```text
  Before:  [A] ───── R1, 4 tracks ───── [C]
  Split:   [A] ── R1, 4 ── [B] ── R2, 4 ── [C]
  Edit:    [A] ── R1, 1 ── [B] ── R2, 4 ── [C]
                                  ^ independent resource
```

The implemented split copies the track count to independent Resources; inserting a real Node also splits affected train Sections. Corridor handles may reattach empty corridors, but reject occupied source or destination segments and existing target connections. Explicitly changing train Sections through those handles is deferred.

### Copy, import and undo

Copy and import remap Node and Section IDs and create independent Resources for new segments. Partial copies retain only copied Section assignments and discard individual DrawNodes with no remaining assignment. Existing target geometry and its Resource win; an automatic segment without DrawNodes can accept copied geometry. For an existing segment, its track count currently wins as well; whether that is the desired conflict policy remains open.

Undo snapshots include Nodes, Sections, segment geometry, origin, Resources and assignments. Completed drags are recorded as one action in the tested flows. `getNetzgrafikDto()` synchronizes before serialization: it can create missing segments and Resources, update assignments and remove unused individual points. It is therefore not a pure read. `setTopologyData()` also synchronizes and removes previously referenced segment Resources that are no longer used by a segment or Node. These side effects and intermediate states remain design risks; test success is not a general transaction guarantee.

## 6. Migration and compatibility

The reader accepts the flat `topology.corridorSegments` list, the earlier nested `topology.corridors[].corridorSegments` form and older `topology.corridors` arrays whose entries are direct segment records. An older grouped path may contain `pathPoints` with real Node IDs. It is expanded into direct segments; if one legacy Resource spans several resulting segments, the additional segments receive independent Resources with the same track count. Files without topology are accepted. A segment without a Resource reference receives a two-track Resource; an explicit reference to a missing Resource or one without `trackCount` is an error, not a default. Explicit track counts other than 1, 2 or 4 are rejected.

New output uses the flat `topology.corridorSegments`, not `corridors` or `pathPoints`. Serialization omits the derived segment Section list; per-DrawNode Section IDs and segment Resource references remain. Earlier files may contain the segment list. `manual` and `shared` remain optional. Resources belonging to ordinary Nodes may omit `trackCount`.

```text
Legacy: topology.corridors[] → segment, nested segments or pathPoints
                      ↓ migrate / normalize
Editor: corridorSegments[] → direct segments and resources
                      ↓ omit derived Section IDs and real-node endpoint positions
New:    topology.corridorSegments[]
```

## 7. Routing and interaction

Each Section uses the DrawNodes assigned to it on the segment. For each DrawNode, the router computes virtual entry/exit sides and ordered ports, routes links and a virtual transition using the normal router rules, then combines them into one visual Section path. The real Node's business ports and transitions remain authoritative.

A hovered DrawNode shows per-train pins for detaching a train or moving it between DrawNodes on the same real segment. Moving or drawing a DrawNode shows a dotted outline around both DrawNodes when their occupied grid cells overlap or are horizontally or vertically adjacent on that segment. Both points and their assignments remain separate during the drag. Release commits the merge; dragging apart cancels the preview.

In both modes DrawNode areas are behind train paths and their hover pins remain above. Train filtering does not hide points, including points without trains; moving or deleting a point affects all its assigned Sections, including filtered trains. The separate DrawNode display filter and corridor-only mode hide the points without deleting them or changing their routes; visible corridor bands cover the full DrawNode area in the segment color. Visual and export validation remains open.

Track controls are visible on the hovered segment and on every segment of a selected Corridor. By default an unselected control affects its segment and a selected Corridor's control affects all its segments; the contextual selector can override that scope for the next change. A change affecting all segments is one action; if it merges adjacent Corridors, selection moves to the resulting Corridor. All controls are hidden while a DrawNode is dragged. See the [routing and UX sketches](./corridor-editor-routing-ux.md) for diagrams and edge cases.

## 8. Validation and open questions

- Automated tests cover nested/legacy data, assignments, copy/import, undo and routing; they do not prove all combinations.
- Verify split/merge, track-count changes, repeated serialization, filters and full-render exports for representative production networks.
- Verify runtime grouping after branches, train starts/ends and track changes; groups are not serialized.
- Confirm treatment of independently ordered routes, parallel direct segments, copy/import track conflicts, auto-layout and scaling.
- #1147 proposes some different lifetime and per-train geometry rules; reconcile it with [the issue matrix](./corridor-editor-implementation.md#5-proposed-updates-to-1147).
