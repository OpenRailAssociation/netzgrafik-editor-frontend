# Corridor editor: routing and interaction sketches

> These diagrams illustrate the target, not pixel-perfect screenshots or proof of implementation.
> [Overview](./corridor-editor-overview.md) · [Requirements](./corridor-editor.md) · [Roadmap](./corridor-editor-implementation.md) · [POC](./corridor-editor-poc.md)

## Shared geometry

A real **Node** is an operational point. A **DrawNode** shapes the route of its assigned Sections and may be shared or individual. Both use four-sided routing, but a DrawNode is not an operational point or a stop.

![Schematic of two train routes sharing a DrawNode and CorridorSegment](./corridor-editor-routing-ux.svg)

```text
Business data:  Node A ─── TrainrunSection S1 ─── Node B
                Node A ─── TrainrunSection S2 ─── Node B
                              same segment
Geometry:      [Node A] ═════ ◇ D1 ═════ ◇ D2 ═════ [Node B]
```

The drawing is symbolic, not a prescribed crossing or spacing. A segment may contain **no trains**. Stored DrawNode order follows stored endpoints, not travel direction; a train in the opposite direction traverses the points in reverse.

| Component       | Business responsibility                                                                                               | Drawing responsibility                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Real Node       | Operational point with saved ports, business transitions and optional stops.                                          | Segment and Section endpoint; routing respects the visible connection side. |
| CorridorSegment | Undirected Node pair with segment-owned geometry and its own track Resource. Sections are derived from the Node pair. | Ordered intermediate points; each Section uses its assigned subset.         |
| DrawNode        | Geometry point within a segment, not a business Node.                                                                 | Four-sided virtual routing node with temporary ports and transitions.       |
| TrainrunSection | Business section between real Nodes, including train and time data.                                                   | One continuous visual path assembled from routed segment points.            |
| Section router  | Existing connection and transition rules.                                                                             | Routes links between real/virtual nodes and through DrawNodes.              |
| Corridor view   | Interaction with the shared path.                                                                                     | Derives groups, bands, handles, buttons and temporary routing assignments.  |

Virtual ports and transitions are **layout only**: they do not save business Sections or transitions, or change stops or times. Topology edits involving real Nodes still follow business split/merge rules.

## A continuous train route

```mermaid
flowchart TD
    A["Section and segment A–B"] --> B["Order DrawNodes in travel direction"]
    B --> C["Calculate entry/exit sides and port ordering"]
    C --> D["Calculate temporary endpoint port assignments"]
    D --> E["Route A → D1 and virtual transition through D1"]
    E --> F["Route remaining links and transitions to B"]
    F --> G["Combine links into one Section path"]
    G --> H["Derive lines, bands, handles and buttons"]
```

Port order must remain deterministic between adjacent DrawNodes, avoiding arbitrary jumps and unnecessary crossings. Temporary layout assignments must not overwrite saved business ports. At real Nodes, the Section connection and visible business transition use the same temporary assignment.

For each trainrun-section update, the editor prepares corridor routing once and reuses it when drawing the corridor. Band geometry is reused within each render pass; viewport culling still applies to visible elements.

## Four sides, shared routing

```text
                  top
                   ↑
             ┌───────────┐
     left  ← │ DrawNode  │ →  right
             └───────────┘
                   ↓
                 bottom
```

Entry and exit can use any side; neighboring geometry and router rules determine the choice. Each passing Section has its own virtual entry/exit ports and transition. Port spacing and ordering follow real Nodes, but DrawNodes need no station card or name area. Orthogonal routing adds its usual corners; four-sided routing does not require the entire route to be horizontal or vertical.

## Interactions

In the normal editor, drag a train line to create an individual point or join an existing point on the same segment. Hover a DrawNode to reveal white, train-coloured pins for visible trains; the selected train's pin uses the edit colour. Drag a pin away to detach that train or onto another point to reattach it. Points remain visible independently of the train filter, including trainless points; moving or deleting a point affects all assigned Sections. The separate DrawNode filter and corridor-only mode hide DrawNodes without changing routes; switching corridor-only off restores the separate filter's effect. Display reset clears both options without changing train or label filters. Where corridor bands are displayed, the DrawNode area is filled in the segment color whether the point is visible or hidden; bands also fill between trains following the same route.

DrawNode areas and the red, gray and yellow track-count bands use darker, subdued colours in dark themes while retaining the existing light-theme colours.
In corridor mode, a thin outline distinguishes each DrawNode from the corridor band; it is absent in the normal editor.

Line and corridor-body drags show a new point only after moving more than 32 screen pixels from the start. Returning within that radius removes the new-point preview; releasing there creates no point. The 32-pixel threshold does not apply when detaching or reattaching a train at an existing DrawNode.

Hover highlights the DrawNode's border and reveals its train pins; a hovered pin grows. Dragging the area moves the DrawNode, while dragging a pin previews that train's route. The original DrawNode remains visible throughout the drag, even if its last train is temporarily outside. Releasing inside leaves its assignment unchanged; releasing outside removes the assignment. If no trains remain, `retainWhenEmpty` determines whether the point is kept.

Hover also reveals a move handle below left and a conversion button below right, behind the
three-pixel hover outline. Clicking the
pencil, or pressing `S` over the DrawNode, replaces it with a real node, splits only sections using
that DrawNode through a non-stop transition and opens its editor. Other sections retain their direct
route, and other DrawNodes and their train assignments remain.
See the [illustrated interaction guide](./interaktionen.md) for all editor gestures.

### Shape a shared route

```text
  Before                 Add DrawNode              Drag DrawNode
  [A] ═══════ [B]        [A] ═══ ◇ ═══ [B]        [A] ══╗   ╔══ [B]
                                                            ╚═◇═╝
```

Drag on or double-click the Corridor to create a geometry point. Dragging updates the bundle live; release snaps to the existing node grid. With the Corridor selected, affected DrawNodes in the segment move together; otherwise only the grabbed point moves. A completed drag is one undo action. Deleting a DrawNode does not delete trains.

### Move or insert a real Node

```text
  Move:   [A] ═══ ◇ ═══ [B]  →  [A'] ═══ ◇' ═ [B]
  Insert: [A] ═══ ◇ ═══ [B]  →  [A] ═ ◇ ═ [X] ═══ [B]
```

Node drag adjusts geometry from the gesture's initial state, distributing horizontal and vertical displacement separately. Inserting a real Node is a topology change: split geometry and affected Sections, and copy the track count to independent Resources.

### Track controls

```text
             Segment A–B: 2 tracks           Segment B–C: 1 track
  [A]  [1  2  4] ═══ [1  2  4]  [B]  [1  2  4] ═══ [1  2  4]  [C]
```

Both controls on a segment edit the same Resource. Hover reveals that segment's controls; selection reveals the entire Corridor's controls and applies a change to all its segments. A merged Corridor remains selected. Hide controls during DrawNode drag. On occupied segments controls follow the drawn lane but remain horizontal or vertical; on empty segments they rotate with the line. Foreground placement, contrast and collision avoidance are required; see [D1–D6](./corridor-editor.md#d-display-and-interaction).

### Handles, reattachment and cancellation

Selected empty Corridors show endpoint and hexagonal internal transition handles for reattachment or merging. The operation rejects occupied source or destination segments, including hidden trains, and rejects an already existing target connection to preserve its geometry and properties. Occupied Corridors have no topology-editing handles and cannot be deleted here. Any future explicit train-routing operation needs a clear preview, validation and undo.

## Edge cases

| Situation                                         | Expected behavior                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| Reversed endpoints or travel                      | Traverse points in the right order; keep sides and assignment consistent.     |
| Dense ports or neighboring DrawNodes              | Stable ordering; do not overwrite real Node ports.                            |
| Segment without trains                            | Keep manually defined geometry editable without creating a train.             |
| Last DrawNode removed                             | Restore normal routing; do not create or delete a business Section.           |
| Branch, train start/end or differing track counts | Split groups without changing business trains.                                |
| Short or dense segment                            | Controls must not obscure Nodes or each other; fallback remains attributable. |
| Zoom, filters, read-only and export               | Respect filters, prevent read-only edits and fully render exports.            |
| Escape, undo and save/load                        | Preserve selection/edit semantics and restore geometry and references.        |

## Relation to #1147

[#1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) motivates individual train-path editing. This POC stores per-Section point assignments within segments rather than introducing a second geometry source. Its trainless shared geometry and explicit last-train removal rules differ from the issue's unconditional lifetime rule; see the [issue matrix](./corridor-editor-implementation.md#5-proposed-updates-to-1147).
