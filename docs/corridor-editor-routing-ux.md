# Corridor editor: routing and interaction sketches

> These diagrams illustrate the target, not pixel-perfect screenshots or proof of implementation.
> [Overview](./corridor-editor-overview.md) · [Requirements](./corridor-editor.md) · [Roadmap](./corridor-editor-implementation.md) · [POC](./corridor-editor-poc.md) · [UX concept](./ux-design-konzept.md)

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

For sections sharing two DrawNodes, the ordering also follows their direct connection when other,
unrelated DrawNodes occur between those points in the stored corridor geometry. In a junction with
multiple distinct incoming groups, port geometry may still constrain the possible order.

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

### UX consistency review

The existing editor on `main` remains the reference for established visuals and interactions.
The [interaction guide](./interaktionen.md) explains the editor's gestures with schematics and
representative demo screenshots. The early Adobe XD prototype is design context, not a specification
for redesigning that editor:
[screen 51](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/3dd4e945-8e5d-4b5c-8722-fe38cc5c1569/) illustrates direct line drawing and
[screen 53](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/ed8fd8c6-dede-4423-8b56-51052272ed3d/) illustrates filtered intermediate stops. A filtered real Node remains an operational Node; a DrawNode is only visual geometry.

- Use the existing editor's selection colors, Node move icon, toolbar treatment and filter panel rather than introducing a separate visual language. The conversion control uses a node-plus symbol rather than the Node edit pencil because it changes the model.
- Keep corridor editing and the corridor-only display filter distinct: the former changes the editing context, the latter hides other display layers without changing routes.
- Escape deselects a selected DrawNode; Delete removes it. A selected point takes precedence over its selected corridor, while a selected corridor still takes precedence over a merely hovered point.
- Moving or deleting a shared point also affects assigned trains hidden by train filters. The accessible point label reports the number of affected trains when moving, including other points that move with a selected corridor or multi-selection. There is no equivalent visible count before moving for sighted mouse users. Removing a point that affects filtered trains requires confirmation with separately named confirm and cancel actions; cancelling leaves it in place.
- In corridor mode, select a point with Enter and move it one grid step with the arrow keys or its directional controls. Keyboard activation of a directional control retains focus on that control after the redraw. This changes geometry, not train routes or stops.
- The node-plus control converts a DrawNode into a real Node. Its action text is visible on hover and keyboard focus; the localized accessible label names the action.
- The 1/2/4 control expresses track count, not capacity. The contextual Segment/Corridor selector, highlighted bands, title and accessible button labels identify whether the change applies to one segment or the whole derived Corridor. Read-only controls expose their disabled state. Its background, text color and typeface use the existing Node theme tokens and font. Keyboard use, meaning, other themes and dense networks still need further validation.
- Corridor controls have German, English and French labels. Changing language updates existing DrawNode and track-control labels without replacing the controls or changing the selection.

#### Visual comparison with the XD interaction principles

![Schematic light and dark corridor controls and DrawNode filter information](interactions-images/corridor-ux-states.svg)

This illustration is an independently drawn schematic, not an Adobe XD screen or a pixel-perfect
screenshot. The XD prototype provides context for the interaction principles, not approval of these
new controls:

| XD reference                                                                                                                                                                                                                                                                     | Principle                                                  | Corridor / DrawNode application                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [50: lines](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/b5ed9deb-0306-4d66-96cf-43dae05dd2ee/)                                                                                                                                                    | Keep train lines and their information legible.            | Subtle theme-aware bands; control labels appear only on hover or focus. Validate overlaps in dense diagrams.    |
| [51: drawing](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/3dd4e945-8e5d-4b5c-8722-fe38cc5c1569/) and [55–62: connection states](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/aaea466d-c516-44e9-ae5f-a7e99b20eb33/) | Reveal contextual actions and feedback during interaction. | DrawNode pins and controls appear contextually; track-count hover/focus identifies the actual scope.            |
| [53: filtered view](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/ed8fd8c6-dede-4423-8b56-51052272ed3d/)                                                                                                                                            | Distinguish the displayed view from the underlying model.  | Editing and display filtering are named separately; filtered trains affected by point edits are counted.        |
| [63: dense node](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/23325384-2292-4089-a7ad-bfaa953c65f4/)                                                                                                                                               | Dense routing raises open layout questions.                | Treat collision, zoom, touch and accessibility checks as remaining validation, not as resolved XD requirements. |

The [#1147 discussion](./corridor-editor-issue-1147-analysis.md) contains alternative interaction and model proposals, including different views on whether a DrawNode can represent an infrastructure fork. Those proposals are not a settled team decision. The POC keeps a fork as a real Node and a DrawNode as visual geometry. This review covers representative screens and the POC; it is not a full usability or export certification.

An expert walkthrough with demo data exercised corridor hover and selection, the track scope selector,
repeated keyboard movement and cancellation of a filtered-point deletion. It is not a study with
real users. The demo delete dialog reported the affected and filtered train counts; its actions have
distinct accessible names. A visible count before moving is still absent. Dense layouts, touch,
screen-reader use, contrast and export require further validation.

In the normal editor, drag a train line to create an individual point or join an existing point on the same segment. Hover a DrawNode to reveal white, train-coloured pins for visible trains; the selected train's pin uses the edit colour. Drag a pin away to detach that train or onto another point to reattach it. Points remain visible independently of the train filter, including trainless points; moving or deleting a point affects all assigned Sections. The separate DrawNode filter and corridor-only mode hide DrawNodes without changing routes. Temporarily disabling filtering also bypasses these options; their settings take effect again when filtering is restored. Display reset clears both options without changing train or label filters. Where corridor bands are displayed, the DrawNode area is filled in the segment color whether the point is visible or hidden; bands also fill between trains following the same route. Bevelled band joins fill the corner without oversized circular halos at wide corridor bundles.

Corridor track-count bands use graduated pastel blue shades in light themes and graduated neutral grays in dark themes, with the same 1/2/4 mapping. Their reduced opacity keeps the bands subtle while distinguishing track counts. Print mode uses three distinguishable grays. A blue-gray DrawNode surface stays visually separate from track count, while the existing theme edit color marks hover and point selection. Selecting a Corridor no longer makes every DrawNode look individually selected.
In corridor mode, a thin theme-aware outline distinguishes each DrawNode from the corridor band; it is absent in the normal editor.

Line and corridor-body drags show a new point only after moving more than 32 screen pixels from the start. Returning within that radius removes the new-point preview; releasing there creates no point. The 32-pixel threshold does not apply when detaching or reattaching a train at an existing DrawNode.

Hover highlights the DrawNode's border and reveals its train pins; a hovered pin grows. Dragging the area moves the DrawNode, while dragging a pin previews that train's route. The original DrawNode remains visible throughout the drag, even if its last train is temporarily outside. Releasing inside leaves its assignment unchanged; releasing outside removes the assignment. If no trains remain, `retainWhenEmpty` determines whether the point is kept.

Hover also reveals a move handle below left and a conversion button below right, behind the
two-pixel hover outline. Clicking the node-plus control, or pressing `S` over the DrawNode,
replaces it with a real node, splits only sections using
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

Both controls on a segment edit the same Resource. Hover reveals that segment's controls; selection reveals the entire Corridor's controls. By default an unselected Corridor changes one segment and a selected Corridor changes all its segments; the contextual selector can explicitly choose either scope for the next change. A checkmark identifies the chosen option independently of its color; in segment scope, the other segments of a selected Corridor recede while the affected segment is highlighted. The override resets when the control loses both hover and focus, or after a change. A merged Corridor remains selected. Hide controls during DrawNode drag. On occupied segments controls follow the drawn lane but remain horizontal or vertical; on empty segments they rotate with the line. The selector can overlap nearby nodes or lines in dense layouts; collision avoidance, touch and screen-reader testing remain open. See [D1–D6](./corridor-editor.md#d-display-and-interaction) and the [schematic and demo example](./interaktionen.md#korridore).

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
