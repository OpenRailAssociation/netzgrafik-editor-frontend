# Corridor editor POC

The consolidated requirements and integration plan are documented in
[requirements](./corridor-editor.md) and
[implementation roadmap](./corridor-editor-implementation.md). For a quick visual summary see the
[overview](./corridor-editor-overview.md).
The interaction between real nodes, virtual nodes, routing and UI is illustrated in
[routing and UX sketches](./corridor-editor-routing-ux.md).

## Goal

The corridor editor is a topology-oriented view for shaping shared infrastructure. A corridor segment is one edge between two nodes and may exist without any train using it. Every trainrun section belongs to a segment. Corridor groups are derived from connected segments: in A-B-C, AB and BC remain two stored corridor segments, while degree-two B is folded into one displayed corridor from A to C unless a train starts or ends at B or the track counts differ. With A-B-C and B-D, B has three incident segments (AB, BC, BD), so three separate corridor groups start at B. More generally, each segment at a junction with more than two incident segments starts a separate corridor group, which continues through degree-two nodes to the next boundary. A direct segment between an unordered pair of nodes is unique, while a network can contain many segments and cycles.

The normal editor and router remain available. The corridor view is opened with the new button in the lower toolbar.

## Terms

| Term                | Meaning                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Node                | Real network node.                                                                                                          |
| CorridorSegment     | Undirected connection between two real nodes, with zero or more ordered DrawNodes.                                          |
| Corridor            | Derived path of connected CorridorSegments.                                                                                 |
| DrawNode            | Virtual geometry point within a CorridorSegment, without network topology.                                                  |
| CorridorRoutingLink | Proposed name for a derived routing connection between consecutive real nodes or DrawNodes; not a separately stored object. |
| TrainrunSection     | A train's connection between two real nodes; it can be routed through the segment's DrawNodes.                              |

The stored endpoint order determines the order of DrawNodes, not a travel direction. Reversing the endpoints also reverses that order.

## Behavior

- Draw a corridor using the same dock-to-dock mouse drag gesture used to draw a new trainrun section. An existing direct segment is selected instead of duplicated; a new direct segment is allowed even when another route already connects the same nodes indirectly, so cycles can be drawn. Degree-two nodes are automatically merged into one corridor group unless a train starts or ends there. At a three-way junction, each of its three incident segments starts a separate group; each group continues through degree-two nodes until its next boundary.
- Networks with branches and cycles are supported. Each direct node pair is represented by at most one segment; distinct connections such as A-B, B-C, B-D, A-D, and C-A can coexist.
- Create missing segments automatically for trainrun sections. Automatically created segments disappear when their last trainrun section is removed; manually drawn or edited segments remain until explicitly deleted or an endpoint node is deleted. Drawing an existing automatic segment marks it as manual without duplicating it.
- Color corridor segments light red for one track, light gray for two, and light yellow for four. Show bands semi-transparently at rest, including after switching modes; selection uses the editor's selection color. During DrawNode creation or dragging, keep the affected segment at its normal brightness and dim unrelated segments and trains to 25% of their normal opacity. Controls at both ends of a segment select its track count and show a localized title explaining the maximum tracks on the segment. On segments without trainrun sections, align the controls with the segment's line.
- Render each corridor link as one filled SVG path covering its actual trainrun routes, with one port-span of width around each route. Use the same width for an empty link. Draw a connecting band inside a real node only when both adjacent links belong to the same corridor group, independently of trainrun transitions.
- Render the normal TrainrunSection view, including its layered frequency patterns, names, arrows and stops, on the corridor-routed paths. Hide arrival, departure and travel times and their backgrounds in corridor mode, and show stop semicircles as with the arrival/departure time filter. The semi-transparent corridor bands are drawn above the view. The view uses the normal filters, level of detail and viewport culling; it does not intercept pointer events in corridor mode. DrawNodes and corridor controls are separate interaction layers, not a second train renderer.
- Route a trainrun through DrawNodes using link paths and virtual transitions, then render the combined route with the normal TrainrunSection view. Keep a single TrainrunSection in the model and show its name only once.
- Real-node trainrun transitions use the same DrawNode-aware endpoint port assignments as the routed sections, without changing the saved ports. In corridor view, show those trainrun transitions only where both sections belong to the same corridor group.
- Keep existing transition buttons visible as references, but disable their trainrun-editing interactions in corridor mode. Corridor starts and ends at a junction do not create transitions; only an actual trainrun transition in that node has a transition button. When a corridor is selected, each direct segment has rounded handles covering the trainrun bundle at both ends, including at internal nodes. Separate handles appear for routes on different sides of a node. Internal pass-through transition pins are hexagons.
- Clicking a corridor or endpoint pin selects it; clicking it again, pressing Escape, or clicking empty canvas deselects it. Escape removes a selected DrawNode. Draw corridor previews and handle outlines in the theme's edit color. Dragging a segment handle leaves the handles in place and grays out its original segment in the theme's background color while previewing one line; returning to the original node restores the segment. Dropping reattaches only that segment. A white hexagonal transition handle sits at the center of the corridor's path through an internal node and fills with the edit color on hover; it cannot toggle a train stop. Dragging it to another node reattaches both adjacent segments and their trains, while dropping it in empty space merges the adjacent segments and through-train sections without deleting the original node. If an affected train section cannot be merged, confirm before deleting it. A target node already used by an affected train is rejected.
- Double-click a corridor to add a geometry point. Drag geometry points or the corridor body; attached trainrun routes follow the corridor as a group. After corridor geometry or topology changes, refresh node, connection, transition, and TrainrunSection views so every affected section is rerouted.
- Keep corridor bands clearly visible. While creating or dragging a DrawNode, mute unrelated segments and their trains, keep the affected segment prominent and restore the normal view at the end.
- Moving a real node adjusts the affected segments' geometry independently along the horizontal and vertical axes. Displacement is distributed proportionally along links whose dominant direction matches the axis; perpendicular links keep their relative coordinates. If no link matches an axis, displacement is distributed across the points. Router minimum clearance is not enforced by this deformation. Positions are calculated from the start of the drag; undo restores both node positions and corridor geometry. Dragging a DrawNode uses the same coupling within its segment if its corridor is selected; otherwise only that DrawNode moves.
- Corridor bands, trainrun lines, DrawNodes and handles use the editor's viewport culling, including the full-render mode used for exports.
- DrawNodes route with the regular node port-span and port-ordering rules, without reserving a station-name area: each trainrun section gets separate incoming and outgoing ports, and source/target sides follow the first/last corridor segment. Neighboring DrawNodes preserve the port order across their shared link. Render them as flat corridor-colored areas with the same rounded outer corners as nodes, without a station card, with an opaque editor-colored outline on hover. DrawNodes remain geometry only: they do not create network topology, trainrun sections, or transitions. Drag on a corridor segment to add a DrawNode, with live routing while dragging; drag the area to reposition it, press Escape to remove the selected point, or drop it inside a real node to remove it. Moved DrawNodes snap to the node-position grid on release. Shift-dragging the corridor body moves all its DrawNodes together; double-click remains an alternate way to add one.
- The entire corridor area is selectable and draggable; hovering reveals that same pick area.
- Inserting a stop node with `S` splits the stored corridor geometry at that node before trainrun sections are updated, so the rebuilt corridor topology and routes follow the new node immediately.
- Drag a segment pin onto another real node to reattach that segment and its trainrun sections; an internal transition pin reattaches both adjacent segments. Drag a segment pin onto empty canvas to remove that segment. If it has trainrun sections, ask once before deleting those sections as well.
- A real node can be inserted with the existing topology editor. When placed on a corridor, split the corridor and route each affected trainrun through the inserted node.
- Deleting a node follows existing behavior for connected trainrun sections and removes corridor segments attached to that node.
- Clicking a corridor selects and highlights it. Delete removes the selected corridor group, even when hovering a DrawNode; if it has trainrun sections, ask once before deleting them as well. Without a selected corridor, Delete removes the hovered DrawNode or corridor. Deleting a DrawNode only removes that geometry point.
- Ctrl+Z undoes corridor geometry and topology edits, including affected trainrun sections. Dragging records the completed edit on release rather than intermediate positions.
- Ctrl+A, Ctrl+C and Ctrl+V include corridor geometry along with the copied network. Ctrl+A in corridor mode switches to the existing multi-selection mode; pasted geometry is used for routing immediately and can be undone.
- When opening or pasting, a node pair has at most one corridor segment. If a pasted segment matches an existing one, retain the existing segment's geometry; trainrun sections use that corridor rather than creating another.
- Deleting the final DrawNode restores normal router geometry for that corridor.

## JSON schema

Persist corridor topology as direct segments in the optional top-level `topology` object. Each segment stores its endpoint node IDs, endpoint positions, user-drawn geometry points and whether it was manually created or edited. The following is an excerpt, not a complete network DTO:

```json
{
  "resources": [{"id": 55, "capacity": 2, "trackCount": 2}],
  "topology": {
    "corridors": [
      {
        "corridorSegments": [
          {
            "sourceNodeId": 10,
            "targetNodeId": 15,
            "sourcePosition": {"x": 100, "y": 120},
            "targetPosition": {"x": 300, "y": 180},
            "drawNodes": [{"x": 220, "y": 40}],
            "manual": true,
            "resourceId": 55,
            "trainrunSectionIds": [101, 102]
          }
        ]
      }
    ]
  }
}
```

Older JSON without `topology` remains valid. Flat `corridors` and older grouped records with `pathPoints` are expanded into direct segments when read; new writes group direct segments under `corridors[].corridorSegments`. Segments without `manual: true`, including legacy records with no origin marker, are treated as automatic. Runtime corridor groups are derived from the segment graph, trainrun ends and track counts, independently of segment origin. Trainrun transitions remain stored on their nodes and are not replaced by corridor geometry; corridor endpoints never synthesize transitions.

## POC interaction

1. Switch to corridor view.
2. Drag from one dockable node to another to create a segment. Drag on a segment and release to add a DrawNode; double-click is an alternate way to add one. Existing direct segments are not duplicated; an indirect connection does not prevent adding a segment or closing a cycle.
3. Drag DrawNodes to shape the path, Shift-drag the corridor to move all DrawNodes together, or press Escape with a DrawNode selected to remove it. Dropping a DrawNode inside a real node removes it. Drag an internal transition handle to reattach the adjacent segments or merge them by dropping it on empty space; drag an endpoint handle to reattach its segment.
4. Click a corridor to select it and press Delete to remove it, or deselect it and hover a DrawNode to delete only that point. Confirm deletion if the corridor has attached trainrun sections.
5. Use the existing topology editor to add a real node. Placing it on a corridor splits the corridor and inserts the node into affected trainrun routes.

The POC does not yet validate corridor capacity or add length constraints. Track count is stored separately from operational capacity on the segment's resource.
