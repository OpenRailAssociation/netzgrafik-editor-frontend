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
    └── corridors[]
        └── corridorSegments[]
            ├── sourceNodeId / targetNodeId
            ├── drawNodes[]         ordered geometry points
            ├── resourceId          references resources[]
            └── trainrunSectionIds  references trainrunSections[]
```

The hierarchy is the **serialized** representation. Corridor groups are derived from direct segments, train endpoints, branches and track counts and are rebuilt when serializing; they are not separately identified business entities. The editor uses an internal flat `CorridorSegmentTopologyDto.corridorSegments` collection while performing edits and derives visual Corridor groups from it. Both representations refer to the same segment-owned geometry; per-DrawNode assignments select the route for each Section.

## 2. Objects and ownership

| Object                                  | Identity / ownership                                              | Persisted fields and role                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Node`                                  | Existing unique Node ID                                           | Real operational point, business Ports and Transitions, possibly train stops. A Node can be the endpoint of multiple segments.     |
| `Trainrun`                              | Existing unique Trainrun ID                                       | Train service and timetable; consists of business Sections.                                                                        |
| `TrainrunSection`                       | Existing unique Section ID; belongs to a Trainrun                 | Connects two real Nodes. Its assignments to segment geometry do not change its times or create stops.                              |
| `TopologyDto`                           | Optional on older network files                                   | `corridors` is the list of serialized groups.                                                                                      |
| `CorridorDto`                           | No persistent Corridor ID                                         | `corridorSegments` lists the direct segments of one derived group in path order. Group membership may change as the graph changes. |
| `CorridorSegmentDto`                    | Unordered endpoint Node pair in the POC; no persistent segment ID | Endpoint positions, ordered DrawNodes, optional manual origin, Resource ID and Section IDs.                                        |
| `DrawNode`                              | No persistent Node ID; a geometry point owned by a segment        | `x`, `y`, Section IDs and optional `shared`; virtual routing only, with no business ports, train times or stops.                   |
| `Resource`                              | Existing unique Resource ID                                       | Each segment must have its own Resource. `trackCount` is 1, 2 or 4; `capacity` is separate.                                        |
| Virtual Port / Transition / RoutingLink | Derived during routing, not a stored business object              | Lays out each Section through a DrawNode without modifying stored Node Ports or Transitions.                                       |

```mermaid
erDiagram
    TOPOLOGY ||--o{ CORRIDOR : contains
    CORRIDOR ||--|{ CORRIDOR_SEGMENT : "contains ordered"
    NODE ||--o{ CORRIDOR_SEGMENT : "source endpoint"
    NODE ||--o{ CORRIDOR_SEGMENT : "target endpoint"
    CORRIDOR_SEGMENT ||--o{ DRAW_NODE : "contains ordered"
    CORRIDOR_SEGMENT ||--|| RESOURCE : "owns reference"
    CORRIDOR_SEGMENT ||--o{ TRAINRUN_SECTION : carries
    TRAINRUN ||--o{ TRAINRUN_SECTION : contains
```

The diagram describes intended cardinalities for synchronized, valid data, not a schema validator. The DTO permits missing Resource and Section references for compatibility; normalization supplies them. The editor uses an unordered endpoint pair as its key, but this alone is not proof that arbitrary imported duplicate pairs are rejected by every data path.

## 3. JSON representation

This example shows only the relevant fields. IDs 10, 15, 20 and 101–104 must refer to actual Nodes and Sections in the complete network.

```json
{
  "resources": [
    {"id": 55, "capacity": 2, "trackCount": 2},
    {"id": 56, "capacity": 2, "trackCount": 2}
  ],
  "topology": {
    "corridors": [
      {
        "corridorSegments": [
          {
            "sourceNodeId": 10,
            "targetNodeId": 15,
            "sourcePosition": {"x": 100, "y": 120},
            "targetPosition": {"x": 300, "y": 180},
            "drawNodes": [{"x": 220, "y": 40, "trainrunSectionIds": [101], "shared": false}],
            "manual": true,
            "resourceId": 55,
            "trainrunSectionIds": [101, 102]
          },
          {
            "sourceNodeId": 15,
            "targetNodeId": 20,
            "sourcePosition": {"x": 300, "y": 180},
            "targetPosition": {"x": 500, "y": 180},
            "drawNodes": [],
            "manual": true,
            "resourceId": 56,
            "trainrunSectionIds": [103, 104]
          }
        ]
      }
    ]
  }
}
```

Two tracks do not imply `capacity: 2`; the value shown is just an independent Resource field. A manually planned segment without trains has `"trainrunSectionIds": []`. Normalization orders endpoints by Node ID and reverses the DrawNode sequence when needed. A train travelling in reverse traverses its assigned points in reverse order.

Each DrawNode's `trainrunSectionIds` specifies the Sections using it. Missing IDs in older files mean all Sections on that segment; synchronization writes the current, sorted IDs. Missing `shared` is treated like true: newly associated Sections join shared DrawNodes, but previously excluded Sections remain excluded. An individual-created DrawNode has `shared: false`; it does not gain new Sections and is removed when its last Section is removed. Automatic synchronization preserves empty shared DrawNodes, but explicitly dragging the final train out deletes the empty DrawNode, shared or individual. Merging unions the assignments; the result is shared if either point was shared. The model supports different subsets of the segment's ordered points, not arbitrary independently ordered paths or parallel segment identities.

Saved filter settings may contain optional `filterDrawNodes`; missing or false shows DrawNodes and true hides them. This is a display setting and does not change topology or routing.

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

The reader accepts both the nested form and older `topology.corridors` arrays whose entries are direct segment records. An older grouped path may contain `pathPoints` with real Node IDs. It is expanded into direct segments; if one legacy Resource spans several resulting segments, the additional segments receive independent Resources with the same track count. Files without topology are accepted. A segment without a Resource reference receives a two-track Resource; an explicit reference to a missing Resource or one without `trackCount` is an error, not a default. Explicit track counts other than 1, 2 or 4 are rejected.

New output uses `corridors[].corridorSegments`, not legacy flat entries or `pathPoints`. On synchronized output, segment Resource and Section references and per-DrawNode Section IDs are populated; `manual` and `shared` remain optional. Resources belonging to ordinary Nodes may omit `trackCount`.

```text
Legacy: topology.corridors[] → segment or pathPoints
                      ↓ migrate / normalize
Editor: corridorSegments[] → direct segments and resources
                      ↓ derive groups on save
New:    topology.corridors[] → corridorSegments[]
```

## 7. Routing and interaction

Each Section uses the DrawNodes assigned to it on the segment. For each DrawNode, the router computes virtual entry/exit sides and ordered ports, routes links and a virtual transition using the normal router rules, then combines them into one visual Section path. The real Node's business ports and transitions remain authoritative.

A hovered DrawNode shows per-train pins for detaching a train or moving it between DrawNodes on the same real segment. Moving or drawing a DrawNode shows a dotted outline around both DrawNodes when their occupied grid cells overlap or are horizontally or vertically adjacent on that segment. Both points and their assignments remain separate during the drag. Release commits the merge; dragging apart cancels the preview.

In both modes semi-transparent DrawNode areas are behind train paths, while their hover pins remain above. In the normal editor trainless points are hidden. In Corridor mode the corridor bands remain above the train paths and trainless points remain available for planning. The display filter hides DrawNodes without changing the route.

Track controls are visible on the hovered segment and on every segment of a selected Corridor. Changing a selected Corridor's control changes all of its segments as one action; if that merges adjacent Corridors, selection moves to the resulting Corridor. All controls are hidden while a DrawNode is dragged. See the [routing and UX sketches](./corridor-editor-routing-ux.md) for diagrams and edge cases.

## 8. Validation and open questions

- Automated tests cover nested/legacy data, assignments, copy/import, undo and routing; they do not prove all combinations.
- Verify split/merge, track-count changes, repeated serialization, filters and full-render exports for representative production networks.
- Verify that the derived JSON grouping matches the editor grouping after branches, train starts/ends and track changes.
- Confirm treatment of independently ordered routes, parallel direct segments, copy/import track conflicts, auto-layout and scaling.
- #1147 proposes some different lifetime and per-train geometry rules; reconcile it with [the issue matrix](./corridor-editor-implementation.md#5-proposed-updates-to-1147).
