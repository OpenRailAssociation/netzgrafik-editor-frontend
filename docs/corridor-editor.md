# Corridor editor: requirements

> This is a working requirements document, not a production release of the POC or an agreement by all #1147 participants. The corridor-only filter has focused tests; visual and export validation remain open.
> [Visual overview](./corridor-editor-overview.md) · [Data model](./corridor-editor-data-model.md) · [Implementation roadmap](./corridor-editor-implementation.md) · [Routing and UX sketches](./corridor-editor-routing-ux.md) · [POC](./corridor-editor-poc.md)

## 1. Goal and scope

The corridor editor makes shared infrastructure and train paths visible and editable, including infrastructure without trains. The existing network model remains authoritative for timetables, trainruns and real operational points.

- This document describes shared CorridorSegments with shared or section-specific DrawNodes.
- [Issue #1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) motivates individual visual detours; its proposed data model and unconditional DrawNode lifetime differ from this POC.
- Individual visual routes do not change train times, operational itineraries or capacity.
- Open decisions below are not completed functionality.

### Current implementation status

| Area                                         | Status                       | Boundary                                                                                                                                                                                 |
| -------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Segment resources, track counts and topology | Implemented in the POC       | Groups are derived, not persistently identified. Serialization synchronizes and may mutate topology and Resources. See the [data model](./corridor-editor-data-model.md).                |
| Shared and individual visual routing         | Implemented in the POC       | Sections use subsets of one ordered point list. Visual deviations do not change the business route and can suggest a different route incorrectly.                                        |
| DrawNode interaction and snap                | Implemented in the POC       | DrawNode areas render behind trains, pins above; a snap preview separates again when dragged away before release. Browser coverage is limited.                                           |
| Empty/occupied corridors                     | Partially implemented        | Empty corridors can be edited; occupied corridor deletion and reattachment are blocked. Automatic empty-segment cleanup is performed by the corridor view, not by every synchronization. |
| Copy, import and undo                        | Implemented for tested cases | Existing target geometry and Resource normally win; the automatic-empty geometry exception is described in the data model. Atomicity across every lifecycle is not established.          |
| #1147 and product readiness                  | Partial / not established    | Candidate states, exact dimensions, mixed selection and per-link labels remain open. Dense layouts, exports, accessibility and production/publishing quality need further validation.    |

## 2. Terms and data model

| Term                | Meaning                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Node                | Real operational point with business ports, transitions and optionally stops.                                               |
| Trainrun            | Train service with an ordered itinerary and timetable.                                                                      |
| TrainrunSection     | Business section between two real Nodes. A DrawNode creates neither a stop nor an additional Section.                       |
| CorridorSegment     | Direct, undirected connection between a pair of real Nodes, with shared geometry, Section assignments and its own Resource. |
| Corridor            | Ordered group of connected CorridorSegments; it is not an additional train Section.                                         |
| DrawNode            | Virtual geometry point inside a CorridorSegment. It uses four-sided Node-like routing but is not an operational point.      |
| CorridorRoutingLink | Derived visual connection between consecutive real Nodes and/or DrawNodes, not a separately stored business object.         |
| Resource            | Independent resource referenced by a CorridorSegment; `trackCount` describes its number of tracks.                          |

```text
             Corridor A–C
  ┌───────────────────────────────────────────────┐
  │  CorridorSegment A–B   CorridorSegment B–C   │
  │  Resource R1: 2 tracks Resource R2: 2 tracks │
  │  Sections [101, 102]   Sections [103, 104]   │
  └───────────────────────────────────────────────┘
     [Node A] ───── ◇ ───── [Node B] ───── [Node C]
                  DrawNode: geometry only
```

### 2.1 Responsibilities and cardinalities

The following describes the **target invariants**, not a guarantee that every existing lifecycle path is already correct.

| Object / field                               | Responsibility and invariant                                                                                                                                                                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TopologyDto.corridorSegments`               | Flat list of direct segments; the only serialized corridor data. Corridors are not stored.                                                                                                                                                                                        |
| `CorridorSegmentDto`                         | Shared geometry and infrastructure for an unordered pair of Nodes; at most one segment per pair in the POC, with no separate segment ID.                                                                                                                                          |
| `sourceNodeId`, `targetNodeId`               | Real endpoints. Their stored order determines the order of `drawNodes`, not travel direction.                                                                                                                                                                                     |
| `drawNodes`                                  | Geometry; endpoints are derived from the Node centers and not stored (only dangling ends keep `sourcePosition`/`targetPosition`). Each ordered DrawNode has coordinates and optional Section assignments and `shared` flag, without persistent Node IDs, business ports or stops. |
| `manual`                                     | `true` marks manually created or edited geometry that survives without trains. Absent or false denotes automatic origin.                                                                                                                                                          |
| `resourceId`                                 | Refers to the segment's own Resource in the root `resources` array. The DTO field is optional for older files.                                                                                                                                                                    |
| `trainrunSectionIds`                         | Segment-level IDs are derived from the Node pair internally and omitted by serialization. DrawNode-level IDs specify the Sections using that point.                                                                                                          |
| `ResourceDto`                                | `trackCount` is 1, 2 or 4; `capacity` is a separate business property. Segment resources must be independent.                                                                                                                                                                     |
| `CorridorSegmentTopologyDto`                 | Internal flat segment collection used by editing operations; same shape as the serialized list.                                                                                                                                                                                   |
| `CorridorPathDto.pathPoints`                 | Legacy grouped path, also used temporarily for routing. Legacy files are expanded to direct segments, not kept as a second authoritative geometry.                                                                                                                                |
| Virtual ports, transitions and routing links | Derived for layout only; they do not add real stops, Sections or business transitions.                                                                                                                                                                                            |

```mermaid
erDiagram
    TOPOLOGY ||--o{ CORRIDOR_SEGMENT : contains
    NODE ||--o{ CORRIDOR_SEGMENT : "source"
    NODE ||--o{ CORRIDOR_SEGMENT : "target"
    CORRIDOR_SEGMENT ||--o{ DRAW_NODE_POINT : "contains ordered"
    CORRIDOR_SEGMENT ||--|| TRACK_RESOURCE : "references exclusively"
    CORRIDOR_SEGMENT ||--o{ TRAINRUN_SECTION : carries
    TRAINRUN ||--o{ TRAINRUN_SECTION : contains
```

These cardinalities describe the desired consistent state after migration or a completed edit, not every intermediate DTO. Changes to Sections, assignments and resources must be treated consistently. Stored business ports and temporary routing ports are distinct; see [routing and UX](./corridor-editor-routing-ux.md).

### 2.2 JSON example

This is an excerpt, **not** a complete network file. Section IDs must reference existing Sections between the corresponding Nodes.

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

`capacity: 2` does not mean that two tracks imply a capacity of two trains. Older `topology.corridors` records (flat or nested `corridors[].corridorSegments`) and legacy `pathPoints` are accepted on load; new output uses the flat `topology.corridorSegments`. Corridors are derived at runtime from the segment graph, train endpoints and track counts.

## 3. Functional requirements and acceptance criteria

### A. Segments, groups and lifecycle

| ID  | Requirement                                                                                                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | At most one direct segment exists for each unordered pair of real Nodes: A–B and B–A are the same segment. Indirect paths do not prevent another direct connection; branches and cycles are allowed.                         |
| A2  | Each TrainrunSection belongs to exactly one segment for its Node pair. A segment may contain zero, one or several Sections; each DrawNode can be shared or assigned only to selected Sections.                               |
| A3  | Missing automatic segments are created for Sections. An exclusively automatic, unedited segment disappears when its last Section is removed.                                                                                 |
| A4  | A manually created or edited segment survives without trains and is removed only explicitly or with an endpoint Node. Editing an automatic segment does not duplicate it.                                                    |
| A5  | A Corridor continues through a degree-two Node only if no train starts or ends there and adjacent track counts match. A branch, train endpoint or different track count forms a boundary; `manual` does not affect grouping. |
| A6  | Changing one segment's track count recomputes groups without changing trainruns or business transitions.                                                                                                                     |
| A7  | A Corridor is selectable and can be grabbed along its geometry. Dock-to-dock creates connections; an existing direct connection is selected rather than duplicated.                                                          |

```text
Same track count / train passes through:    Different track counts:
[A] === 2 === [B] === 2 === [C]           [A] === 2 === [B] === 1 === [C]
          one Corridor                         Corridor 1 | Corridor 2

Train starts/ends at B:                     Branch at B:
[A] ===== [B] ===== [C]                         [A] === [B] === [C]
 Corridor 1 | Corridor 2                                 ║
                                                        [D]
                                              one group per branch
```

### B. Track counts and resources

| ID  | Requirement                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Every direct segment references its **own** Resource; its Sections are derived from its Node pair rather than stored on the segment.                    |
| B2  | Valid track counts are `1`, `2`, `4`; new or migrated segments default to `2`. Explicitly invalid saved values must be reported, not silently replaced. |
| B3  | `trackCount` is the number of physical tracks, not `capacity` or a train occupancy calculation.                                                         |
| B4  | A split copies the track count to both independently editable segment resources.                                                                        |
| B5  | Reattaching a segment retains its Resource. Reject existing target edges **before side effects** so their geometry and Resources remain intact.         |
| B6  | Resources and Section IDs remain consistent across delete, copy, paste, import, save/load and undo. Remap copied resource IDs when necessary.           |

### C. DrawNodes and routing

| ID  | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | DrawNodes have no name, transfer or stop time; they create no stop, business Section or transition and do not appear as real operational points in other views.                                                                                                                                                                                                                                                                                                                                                           |
| C2  | DrawNodes use the same four docking sides and routing logic as real Nodes. Virtual ports and transitions are only for display and do not replace saved business ports.                                                                                                                                                                                                                                                                                                                                                    |
| C3  | Each Section follows only its assigned DrawNodes in segment order, reversed for opposite travel. Shared DrawNodes can serve multiple Sections; individual points can be bypassed.                                                                                                                                                                                                                                                                                                                                         |
| C4  | DrawNodes can be created, moved and deleted; moved points snap to the existing node grid on release. Selection, hover, drag and rounded corners are visible.                                                                                                                                                                                                                                                                                                                                                              |
| C5  | Moving a real Node adjusts geometry from the drag's initial state, treating horizontal and vertical displacement separately. With the Corridor selected, DrawNodes in the segment move together; otherwise only the grabbed DrawNode moves.                                                                                                                                                                                                                                                                               |
| C6  | Inserting a real Node splits geometry and affected business Sections. Inserting or deleting a DrawNode alone never creates or deletes a business stop or Section.                                                                                                                                                                                                                                                                                                                                                         |
| C7  | Dragging a train line more than 32 screen pixels previews a new individual DrawNode and route. Returning within the threshold removes the preview; releasing outside creates the point or merges it according to C9. A Section can also attach to an existing point on the same segment. A click still selects the train and a subsequent click opens its existing detail view.                                                                                                                                           |
| C8  | Hover reveals pins for visible assigned Sections. Dragging a pin previews detachment or reattachment on the same segment; the original point remains visible during the drag. After the last Section is detached, the point is retained or removed according to `retainWhenEmpty`, defaulting to `shared !== false`.                                                                                                                                                                                                      |
| C9  | Moving or drawing a DrawNode previews a merge with a DrawNode on the same real segment when their occupied grid cells overlap or are directly adjacent above, below, left or right, including for multi-cell DrawNodes. Diagonal-only contact does not qualify. A dotted outline surrounds both unchanged points; dragging apart cancels it. Releasing commits one DrawNode with the combined assignments, movable as one object and undoable. Hover and Delete remove a point only when no train or Section is selected. |
| C10 | Legacy DrawNodes without assignments apply to the segment's Sections. Shared points accept newly added Sections; previously excluded Sections remain excluded. `retainWhenEmpty` controls the lifetime of an unassigned point and defaults to `shared !== false`.                                                                                                                                                                                                                                                         |
| C11 | DrawNodes remain visible independently of the train filter, including points without assigned trains. Moving or deleting one affects all assigned trains, including filtered trains. The separate DrawNode display filter and corridor-only mode hide the points without changing their routes; visible corridor bands cover the full DrawNode area in the segment color. Resetting display filters clears both options without changing train or label filters.                                                                                                                                                                              |

### D. Display and interaction

| ID  | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Segment colors: **1 track light red**, **2 light gray**, **4 light yellow**. Color is per direct segment; selection and hover remain visible.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D2  | Both ends of the hovered segment show `1 / 2 / 4` immediately and hide promptly after hover ends. A selected Corridor shows controls for all its segments; changing a control updates every segment in that selected Corridor as one action. If this merges Corridors, the resulting Corridor remains selected. Hide the controls while dragging a DrawNode. Controls remain usable while moving the pointer to them and appear on keyboard focus. The active value is highlighted; hover/focus enlarges the number and a localized title explains the maximum tracks on the segment. |
| D3  | White button backgrounds stay in front of corridor hover/selection. Controls must not cover Nodes or each other; handles are shown only for selected empty Corridors.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| D4  | Each control group is at most **64 SVG coordinate units** long. On segments with TrainrunSections, buttons are horizontal or vertical, never diagonally rotated, and aligned with the actual drawn corridor lane.                                                                                                                                                                                                                                                                                                                                                                     |
| D5  | On a segment **without** TrainrunSections, buttons are centered on and rotated with the local line. If space is insufficient, avoid overlaps and keep the fallback position clearly attributable.                                                                                                                                                                                                                                                                                                                                                                                     |
| D6  | Read-only mode blocks changes. Click and keyboard use must not accidentally drag a Corridor or select a Node.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D7  | Corridor mode renders the normal TrainrunSection view on corridor routes, including frequency patterns, colors and names according to the normal editor's filters and level of detail. Arrival, departure and travel times and their backgrounds are hidden. Semi-transparent corridor bands are drawn behind the view. It adds no duplicate train graphics, and TrainrunSections do not intercept pointer events.                                                                                                                                                                    |
| D8  | Real business transitions remain distinguishable from virtual DrawNode transitions. An empty Corridor's transition handle is not a stop/non-stop toggle.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| D9  | Show stop semicircles as when arrival and departure times are filtered out, using the normal TrainrunSection renderer and level of detail. Direction arrows follow the normal filters and level of detail. The same routed path continues through virtual DrawNodes.                                                                                                                                                                                                                                                                                                                  |
| D10 | Corridor bands use their normal semi-transparent appearance at rest, including immediately after entering Corridor mode. While creating or dragging a DrawNode, keep the affected segment at its normal brightness and dim unrelated segments and trains to 25% of their normal opacity; restore the normal view when the gesture ends.                                                                                                                                                                                                                                               |
| D11 | Both editor modes show the same grid when moving Nodes, DrawNodes or notes. Movement remains smooth; a subtle outline previews the position snapped to the grid on release. Mixed selections retain their relative positions.                                                                                                                                                                                                                                                                                                                                                         |
| D12 | While moving a DrawNode, render train lines without their labels and arrows, as when moving a Node. Restore these details on release.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

```text
Hovered occupied segment:   [Node] [1 2 4] ═══ train ═══ [1 2 4] [Node]
Hovered empty segment:      [Node] ╱ [1 2 4] ╱ [Node]  (rotated with line)
```

### E. Topology operations and safety

| ID  | Requirement                                                                                                                                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Endpoint and internal transition handles allow reattaching an entirely empty Corridor; Corridors containing train Sections have no such handles.                                                                                                                                   |
| E2  | Empty Corridor segments may be merged when the resulting connection does not already exist; a handle must not change or delete any train Section.                                                                                                                                  |
| E3  | Check all affected source and target segments, including hidden train Sections, before an edit; reject occupied segments with an explanation and no partial changes.                                                                                                               |
| E4  | Deleting a Corridor containing Sections is blocked with an explanation; an entirely empty Corridor can be deleted. Deleting a real Node follows existing business rules.                                                                                                           |
| E5  | Ctrl+Z restores geometry, Node/Section topology, Resources, track count and assignments together. A drag records one undo step on completion; QWERTZ and text input are respected.                                                                                                 |
| E6  | Copy/paste and import retain appropriate geometry and track count, remap Node/Section/Resource IDs and are undoable together. Existing target geometry wins; an automatic segment without DrawNodes may accept copied geometry. Track-count conflicts remain an explicit decision. |

### F. Persistence, display and quality

| ID  | Requirement                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | `topology.corridorSegments` stores direct segments with DrawNodes and Resource references; corridors are derived, not stored. Files without topology or newer fields, `corridors` (flat or nested), and older `pathPoints` remain loadable. |
| F2  | Save/load and undo/redo retain assignments, track counts, order and origin. Repeated serialization must not cause business changes or extra undo steps.                                                                                     |
| F3  | Corridor bands, trains, DrawNodes, handles and buttons respect viewport culling; SVG/PNG export uses full rendering.                                                                                                                        |
| F4  | Support dark/light themes, zoom, filters, large networks and read-only variants without unreadable or obscured controls.                                                                                                                    |
| F5  | Automated tests cover the new data invariants and key user flows. Change an old expectation only when the business rule justifies it; fix real regressions.                                                                                 |

## 4. #1147 as an integration enabler

This comparison does not modify the GitHub issue.

| Issue topic                                                                | Decision / clarification needed                                                                                                                 |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Virtual DrawNode without stops, transfers or times                         | Retain the invariant and distinguish routing geometry from train topology.                                                                      |
| Four-sided ports, ordering, routing and rendering                          | Reuse Node-compatible rules. Verify the proposed 32×32 and 16 px SectionHand against the POC rather than assuming equivalence.                  |
| Individual-train geometry or removing one Section from a DrawNode          | Segment-owned DrawNodes carry Section assignments; one Section can bypass a point without a second authoritative geometry store.                |
| DrawNode only with a train / automatic deletion                            | Planned geometry may exist without trains; `retainWhenEmpty` controls whether an unassigned point remains.                                      |
| `BaseNode`, DrawNode IDs, saved ports/transitions, `intermediateDrawNodes` | Proposal, not a decision. Agree ownership, identity, migration and lifetime first.                                                              |
| Candidates, individual DrawHandle, #1334 / #1545                           | Direct line dragging and per-train pins are supported; the issue's separate candidate and handle designs are not implied.                       |
| Section names, times and collapsed stops                                   | Reuse the normal view; hide arrival, departure and travel times in Corridor mode.                                                               |
| Copy/duplicate                                                             | Resolve the issue's contradiction between not copying DrawNodes and copying trains with elbows; preserve shared segment geometry and resources. |
| Selection, deletion and reattachment                                       | Distinguish virtual geometry from business Sections. DrawNode deletion alone must not cascade to Sections.                                      |
| Import/export, layout and scaling                                          | Specify compatibility, migration, copy/paste, undo and treatment of shared geometry.                                                            |
| Resources and `trackCount`                                                 | Add segment ownership, values 1/2/4, Section assignments, split/merge rules and separation from `capacity`.                                     |

Proposed issue guardrail: “DrawNodes are reusable routing geometry without business stops. Support shared segment geometry, including segments without trains, assignments of multiple TrainrunSections and lossless migration; do not require a second authoritative per-train geometry.”

## 5. Open decisions

1. **Parallel segments / route order:** individual Sections can use different subsets of ordered points. Independent point order or parallel direct segments would need additional identity and model rules.
2. **Copy/import track-count conflicts:** keep the existing value, ask or abort? Existing geometry wins, but the track-count rule remains open.
3. **#1147 UX:** decide candidates, states, sizes, section labels and multi-selection outside Corridor mode.
4. **Auto-layout and scaling:** decide how virtual points are moved or protected.
5. **64-unit limit and zoom:** currently expressed in SVG coordinates; a fixed screen-pixel limit would need a separate UX decision.

## 6. Release criterion

The target is complete only when the selected scope, relevant open decisions, tests and browser/export checks in the [roadmap](./corridor-editor-implementation.md) are complete. The POC and previously failing tests are not release evidence.
