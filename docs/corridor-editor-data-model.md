# Corridor editor: data model

The POC stores operational train sections separately from their visual routing.
A corridor segment connects two real Nodes. A DrawNode is a visual point only:
it is not a station, does not create a train section, and does not change the
operational route or timetable.

[Requirements](./corridor-editor.md) ·
[Implementation](./corridor-editor-implementation.md) ·
[Routing and UX](./corridor-editor-routing-ux.md) ·
[Discussion history (German)](./corridor-editor-entwicklungsgeschichte.md)

## Persisted structure

`topology.corridorSegments` is a flat list of direct segments. At most one
segment exists for an unordered pair of real Nodes. Missing segments for
existing TrainrunSections are created during synchronization. Larger corridor
groups are derived for display; they are not stored.

```json
{
  "sourceNodeId": 10,
  "targetNodeId": 20,
  "resourceId": 55,
  "keepWhenUnused": true,
  "visualElements": {
    "drawNodes": [
      {"id": "P1", "x": 100, "y": 50},
      {"id": "P2", "x": 200, "y": 80},
      {"id": "P3", "x": 200, "y": 20}
    ],
    "visualPath": {"drawNodeIds": ["P1", "P2"]},
    "visualTrainrunSectionPaths": [
      {"trainrunSectionId": 102, "drawNodeIds": ["P1", "P3"]},
      {"trainrunSectionId": 103, "drawNodeIds": []}
    ]
  }
}
```

In the complete network, Nodes 10 and 20, Sections 102 and 103, and Resource 55
must exist. Each Section belongs to a Trainrun and connects those same two real
Nodes. A segment's Resource stores its track count independently of capacity.

| Field                          | Meaning                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `sourceNodeId`, `targetNodeId` | Real segment endpoints.                                                                             |
| `resourceId`                   | Reference to the segment's independent track Resource.                                              |
| `drawNodes`                    | Available visual points, each with a stable ID unique within this segment and `x`, `y` coordinates. |
| `visualPath`                   | Common ordered point IDs for Sections without an individual path, or `null`.                        |
| `visualTrainrunSectionPaths`   | Explicit ordered overrides, identified by `trainrunSectionId`.                                      |
| `keepWhenUnused`               | Optional segment flag for retaining a planned segment without Sections.                             |

Section 102 follows P1 → P3, not the common P1 → P2. Section 103 follows no
DrawNodes because its explicit empty path overrides the common one. A Section
with no override, including a newly created Section, follows P1 → P2. Changing
the common path later does not change an explicit override, even when both
currently have the same IDs.

`visualPath: null` means that no common visual path is defined. A Section
without an override then runs directly between the real Nodes. A common path
with `drawNodeIds: []` also has no visual points, but remains an explicit
common path. `drawNodes` is an array: use `[]` for a segment without points,
not `null`. An override with `drawNodeIds: []` is different from omitting the
override.

IDs are local to the segment. A DrawNode belongs only to its own segment;
the same ID on another segment identifies a different point. Within one
segment, several paths may refer to the same ID; moving that DrawNode changes
every referencing path, including filtered trains.
Different paths can use the same points in different orders. Paths are stored
in segment endpoint order and are traversed in reverse by a Section travelling
in the opposite direction. A single path cannot visit the same DrawNode twice;
such input is rejected rather than silently shortened.

There is no `requiredDrawNodeIds` list and no persisted `shared` flag. Sharing
is represented by references to the same point ID, not by whether a point is
part of the common path. Changing `visualPath` does not implicitly modify
individual paths.

## Lifetime and validation

A referenced DrawNode must be retained, including when a common path is used
as a plan without trains. Unreferenced DrawNodes are removed. A segment's
`keepWhenUnused: true` retains the segment without Sections but does not
retain unreferenced points or Section-specific overrides. Explicit deletion is a separate
operation and removes the affected visual references. In particular, a point
referenced by the common path remains in use even when every current Section
has an override.

Loading rejects duplicate segments, identical or missing real endpoints,
duplicate or empty point IDs, invalid coordinates, unknown point references,
repeated visits to a point, duplicate Section overrides and overrides for
Sections on another segment. A visual path cannot be combined with a legacy
grouped `pathPoints` record. Invalid imported geometry is rejected before
replacing or merging the network.

## Copy, merge, undo and migration

Copy retains the selected Sections' overrides, the common path and referenced
points. Paste remaps real Node and Section IDs. When
merging into an existing segment, colliding point IDs are remapped and each
imported Section keeps its ordered route. The destination segment retains its
common path; imported routes that differ are represented as overrides. A merge
that would reuse an existing Section with conflicting geometry is rejected.
Undo snapshots include the visual paths and point identities.

Older files using `shared`, `trainrunSectionIds`, `retainWhenEmpty`, `manual`,
grouped corridors or no topology remain readable. They are normalized into
direct segments and migrated to visual paths, preserving each existing
Section's referenced geometry. Unreferenced legacy points are removed.
Previously flat visual fields, including `visualSectionPaths` and `sectionId`,
are read and reserialized under `visualElements` using
`visualTrainrunSectionPaths` and `trainrunSectionId`. New serialized output
does not use legacy point membership or retention fields. The editor may still use derived point memberships
internally for routing and interaction; they are not another persisted source
of truth.

Converting a DrawNode to a real Node splits each affected Section's visual
path at that point. Points needed on both resulting segments are copied into
their segment-local namespaces. Sections that do not use the converted point
remain on the original direct segment.

Inserting a real Node into a corridor splits each selected Section at the
closest link of its own ordered visual path. Unselected Sections remain on
the direct segment. Ambiguous cuts and collisions with existing segments are
rejected with a warning instead of discarding geometry. When insertion starts
by placing a Node on the canvas, that Node remains separate if the split fails.
Merging adjacent segments joins their ordered paths and remaps colliding local
DrawNode IDs; an existing direct target segment is not overwritten.

Serialization synchronizes the topology and can create missing segments and
Resources or remove unused automatic points; it is not a pure read. As with
the rest of the POC, tests cover representative cases rather than proving every
combination of edits and imports.
