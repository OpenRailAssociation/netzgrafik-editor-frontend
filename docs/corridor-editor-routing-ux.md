# Corridor editor: routing and interaction sketches

> These diagrams illustrate the target, not pixel-perfect screenshots or proof of implementation.
> [Overview](./corridor-editor-overview.md) · [Requirements](./corridor-editor.md) · [Roadmap](./corridor-editor-implementation.md) · [POC](./corridor-editor-poc.md)

## Shared geometry

A real **Node** is an operational point. A **DrawNode** shapes only the shared route. Both use four-sided routing, but a DrawNode is not an operational point or a stop.

![Schematic of two train routes sharing a DrawNode and CorridorSegment](./corridor-editor-routing-ux.svg)

```text
Business data:  Node A ─── TrainrunSection S1 ─── Node B
                Node A ─── TrainrunSection S2 ─── Node B
                              same segment
Geometry:      [Node A] ═════ ◇ D1 ═════ ◇ D2 ═════ [Node B]
```

The drawing is symbolic, not a prescribed crossing or spacing. A segment may contain **no trains**. Stored DrawNode order follows stored endpoints, not travel direction; a train in the opposite direction traverses the points in reverse.

| Component       | Business responsibility                                                                    | Drawing responsibility                                                      |
| --------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Real Node       | Operational point with saved ports, business transitions and optional stops.               | Segment and Section endpoint; routing respects the visible connection side. |
| CorridorSegment | Undirected Node pair with shared geometry, Section assignments and its own track Resource. | Ordered intermediate points; multiple trains share the route.               |
| DrawNode        | Geometry point within a segment, not a business Node.                                      | Four-sided virtual routing node with temporary ports and transitions.       |
| TrainrunSection | Business section between real Nodes, including train and time data.                        | One continuous visual path assembled from routed segment points.            |
| Section router  | Existing connection and transition rules.                                                  | Routes links between real/virtual nodes and through DrawNodes.              |
| Corridor view   | Interaction with the shared path.                                                          | Derives groups, bands, handles, buttons and temporary routing assignments.  |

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

![Reconstruction of the requested bundle-spanning handle](./corridor-editor-handles.svg)

An endpoint handle affects only its segment; an internal transition handle affects both adjacent segments. The preview and valid target must be clear. Reject invalid targets and incompatible track-count merges **before** mutation. Confirm where Sections cannot be retained. Cancellation and rejected operations leave no partial changes; undo restores geometry, Sections and Resources.

## Edge cases

| Situation                                         | Expected behavior                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------- |
| Reversed endpoints or travel                      | Traverse points in the right order; keep sides and assignment consistent.     |
| Dense ports or neighboring DrawNodes              | Stable ordering; do not overwrite real Node ports.                            |
| Segment without trains                            | Keep manually defined geometry editable without creating a train.             |
| Last DrawNode removed                             | Restore normal routing; do not leave a business Section behind.               |
| Branch, train start/end or differing track counts | Split groups without changing business trains.                                |
| Short or dense segment                            | Controls must not obscure Nodes or each other; fallback remains attributable. |
| Zoom, filters, read-only and export               | Respect filters, prevent read-only edits and fully render exports.            |
| Escape, undo and save/load                        | Preserve selection/edit semantics and restore geometry and references.        |

## Relation to #1147

[#1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) proposes additional DrawNode and Section interactions. Individual geometry and lifetime do not always match shared segments. Resolve the differences using the [issue matrix](./corridor-editor-implementation.md#5-proposed-updates-to-1147); do not introduce a second geometry source by assumption.
