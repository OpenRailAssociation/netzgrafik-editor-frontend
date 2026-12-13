# Corridor editor: data model

> This document describes the POC's JSON and internal model, plus target invariants and known limitations. It is not a production-readiness claim.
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

The diagram states target cardinalities after a completed operation or migration. Optional DTO fields support older files and do not mean a fully synchronized segment should lack its Resource or Section assignments.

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

Two tracks do not imply `capacity: 2`; the value shown is just an independent Resource field. A manually planned segment without trains has `"trainrunSectionIds": []`. The saved endpoint order determines the DrawNode order, not the train's travel direction. A train travelling in reverse traverses those points in reverse order.

Each DrawNode's `trainrunSectionIds` specifies the Sections using it. Missing IDs in older files mean all Sections on that segment. Missing `shared` means true: new Sections automatically join shared DrawNodes, but previously excluded Sections remain excluded. An individual-created DrawNode has `shared: false`; it does not gain new Sections and is removed when its last Section is removed. Automatic synchronization preserves empty shared DrawNodes, but explicitly dragging the final train out deletes the empty DrawNode, shared or individual. The model supports different subsets of the segment's ordered points, not arbitrary independently ordered paths or parallel segment identities.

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
- A manually created or edited segment can remain with zero Sections. An exclusively automatic segment may be removed when its last Section is removed.
- Deleting a DrawNode removes only geometry. Corridor deletion is blocked if any selected segment carries a Section; empty segments can be removed. Deleting a real Node follows existing business rules.

### Split, merge and reattachment

```text
  Before:  [A] ───── R1, 4 tracks ───── [C]
  Split:   [A] ── R1, 4 ── [B] ── R2, 4 ── [C]
  Edit:    [A] ── R1, 1 ── [B] ── R2, 4 ── [C]
                                  ^ independent resource
```

The target split preserves track count and assigns independent Resources; a real Node also splits affected train Sections. Corridor handles may reattach or merge empty corridors, but must reject occupied source or destination segments. Explicitly changing train Sections through those handles is deferred.

### Copy, import and undo

Copy and import preserve applicable geometry and track counts while remapping Node, Section and Resource IDs. Partial copies retain only selected Section assignments and discard individual DrawNodes with no remaining assignment. Copied segments must not accidentally reference Resources in the destination network. Existing direct target geometry wins; the behavior for conflicting track counts is an open product decision.

Undo must restore Nodes, Sections, segment geometry, origin, Resources and assignments together. Dragging records one completed action. Repeated save/snapshot reads should not produce business changes; the current synchronization side effect remains a documented risk in the [roadmap](./corridor-editor-implementation.md).

## 6. Migration and compatibility

The reader accepts both the new nested form and older `topology.corridors` arrays whose entries are direct segment records. An older grouped path may contain `pathPoints` with real Node IDs. It is expanded into direct segments; if one legacy Resource spans several resulting segments, the additional segments receive independent Resources with the same track count. Files without topology are also accepted, and missing segment resources use the current default.

New output uses `corridors[].corridorSegments`, not legacy flat entries or `pathPoints`. The segment's optional `manual`, `resourceId` and `trainrunSectionIds`, and Resource's optional `trackCount`, exist for compatibility; the desired post-synchronization invariants are stricter.

```text
Legacy: topology.corridors[] → segment or pathPoints
                      ↓ migrate / normalize
Editor: corridorSegments[] → direct segments and resources
                      ↓ derive groups on save
New:    topology.corridors[] → corridorSegments[]
```

## 7. Routing and interaction

Each Section uses the DrawNodes assigned to it on the segment. For each DrawNode, the router computes virtual entry/exit sides and ordered ports, routes links and a virtual transition using the normal router rules, then combines them into one visual Section path. The real Node's business ports and transitions remain authoritative.

A hovered DrawNode shows per-train pins for detaching a train or moving it between DrawNodes on the same real segment. Dragging the DrawNode itself can merge it with another DrawNode on that segment; the merge is previewed live and committed on release.

In the normal editor trainless points are hidden and DrawNode areas are behind train paths, while their hover pins remain above. DrawNode areas remain semi-transparent in both modes. In Corridor mode the corridor overlay is above the train paths and trainless points remain available for planning. The display filter hides DrawNodes without changing the route.

Track controls are visible on the hovered segment and on every segment of a selected Corridor. Changing a selected Corridor's control changes all of its segments as one action; if that merges adjacent Corridors, selection moves to the resulting Corridor. All controls are hidden while a DrawNode is dragged. See the [routing and UX sketches](./corridor-editor-routing-ux.md) for diagrams and edge cases.

## 8. Validation and open questions

- Verify new nested JSON and old flat/grouped input with multiple Sections, reverse directions, empty/manual segments and independent Resources.
- Verify split/merge, track-count changes, copy/import, undo, repeated serialization, filters and full-render exports.
- Verify that the derived JSON grouping matches the editor grouping after branches, train starts/ends and track changes.
- Confirm treatment of independently ordered routes, parallel direct segments, copy/import track conflicts, auto-layout and scaling.
- #1147 proposes some different lifetime and per-train geometry rules; reconcile it with [the issue matrix](./corridor-editor-implementation.md#5-proposed-updates-to-1147).
