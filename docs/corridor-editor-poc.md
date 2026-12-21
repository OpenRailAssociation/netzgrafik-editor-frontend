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

- Draw a corridor using the same dock-to-dock mouse drag gesture used to draw a new trainrun section. An existing direct segment is selected instead of duplicated; a new direct segment is allowed even when another route already connects the same nodes indirectly, so cycles can be drawn. Degree-two nodes are grouped through only when no train starts or ends there and adjacent track counts match. At a three-way junction, each of its three incident segments starts a separate group; each group continues through degree-two nodes until its next boundary.
- Networks with branches and cycles are supported. Each direct node pair is represented by at most one segment; distinct connections such as A-B, B-C, B-D, A-D, and C-A can coexist.
- Create missing segments automatically for trainrun sections. Automatically created segments disappear when their last trainrun section is removed; manually drawn or edited segments remain until explicitly deleted or an endpoint node is deleted. Drawing an existing automatic segment marks it as manual without duplicating it.
- Use graduated pastel blues for track counts in light themes and neutral grays in dark and print themes. Show bands semi-transparently at rest; hover strengthens the theme color and selection uses the editor's selection color. During DrawNode creation or dragging, keep the affected segment at its normal brightness and dim unrelated segments and trains to 25% of their normal opacity. Controls at both ends set track counts. By default they affect the hovered segment or the selected Corridor, with an explicit scope switch for the next change. On segments without trainrun sections, align the controls with the segment's line.
- Render segment bands along the actual train routes, filling between trains sharing the same DrawNode route and covering the full DrawNode area in the segment color. Empty segments use the free corridor route. Draw a connecting band inside a real node only when both adjacent links belong to the same corridor group, independently of trainrun transitions.
- Render the normal TrainrunSection view, including its layered frequency patterns, names, arrows and stops, on the corridor-routed paths. Hide arrival, departure and travel times and their backgrounds in corridor mode, and show stop semicircles as with the arrival/departure time filter. The semi-transparent corridor bands are drawn behind the view. The view uses the normal filters, level of detail and viewport culling; it does not intercept pointer events in corridor mode. DrawNodes and corridor controls are separate interaction layers, not a second train renderer.
- Route a trainrun through its assigned DrawNodes using link paths and virtual transitions, then render the combined route with the normal TrainrunSection view. Keep a single TrainrunSection in the model and show its name only once.
- Real-node trainrun transitions use the same DrawNode-aware endpoint port assignments as the routed sections, without changing the saved ports. Corridor view shows all visible trainrun transitions at normal opacity, including those between different corridor groups.
- Real-node display dimensions also account for the DrawNode-aware endpoint ports, so every routed port fits its side. These dimensions are derived and do not change saved node positions or ports.
- Keep existing transition buttons visible as references, but disable their trainrun-editing interactions in corridor mode. Corridor starts and ends at a junction do not create transitions; only an actual trainrun transition in that node has a transition button.
- Clicking a corridor selects it; clicking it again, pressing Escape, or clicking empty canvas deselects it. Escape first deselects a selected DrawNode without deleting it; Delete removes the selected DrawNode. Selected empty corridors show endpoint handles and internal hexagonal transition handles. Corridors with trains do not show these topology-editing handles.
- Double-click a corridor to add a geometry point. Drag geometry points or the corridor body; attached trainrun routes follow the corridor as a group. After corridor geometry or topology changes, refresh node, connection, transition, and TrainrunSection views so every affected section is rerouted.
- Both editor modes display the same grid when moving nodes, DrawNodes or notes. They move smoothly; a subtle outline shows the snap position applied on release. Nearby compatible DrawNode ports take precedence over the grid. Moving a mixed selection preserves its relative positions.
- While moving a DrawNode, render train lines without their labels and arrows, as when moving a node; restore the details on release.
- Moving or drawing a DrawNode onto the same grid cells as another DrawNode on the same segment, or into cells directly above, below, left or right of it, shows a dotted outline around both DrawNodes. Diagonal-only neighbors do not qualify. Both points and their train assignments remain separate until release; dragging away cancels the preview.
- Keep corridor bands clearly visible. While creating or dragging a DrawNode, mute unrelated segments and their trains, keep the affected segment prominent and restore the normal view at the end.
- Moving a real node adjusts the affected segments' geometry independently along the horizontal and vertical axes. Displacement is distributed proportionally along links whose dominant direction matches the axis; perpendicular links keep their relative coordinates. If no link matches an axis, displacement is distributed across the points. Router minimum clearance is not enforced by this deformation. Positions are calculated from the start of the drag; undo restores both node positions and corridor geometry. Dragging a DrawNode uses the same coupling within its segment if its corridor is selected; otherwise only that DrawNode moves.
- Corridor bands, trainrun lines, DrawNodes and handles use the editor's viewport culling, including the full-render mode used for exports.
- Train filters do not hide or split DrawNodes; moving or deleting a point also affects assigned filtered trains. The accessible point name counts affected trains; deleting a point that affects filtered trains requires confirmation. Before moving, there is no equivalent visible count. The separate DrawNode filter hides points without changing routes. “Show only corridors and nodes” also hides DrawNodes, train lines, transitions, connections and notes; the bands remain continuous in their segment colors. Turning it off restores the separate DrawNode filter's effect. Resetting display filters shows DrawNodes and disables corridor-only without resetting train or label filters; resetting all filters also clears both options.
- DrawNodes route with the regular node port-span and port-ordering rules, without reserving a station-name area: each trainrun section gets separate incoming and outgoing ports, and source/target sides follow the first/last corridor segment. Neighboring DrawNodes preserve the port order across their shared link. Render them as flat corridor-colored areas with the same rounded outer corners as nodes, without a station card, with an opaque editor-colored outline on hover. DrawNodes remain geometry only: they do not create network topology, trainrun sections, or transitions. A dragged train line follows the pointer from 3 screen pixels; beyond 32 pixels a new DrawNode and its routes are previewed. Releasing without a DrawNode restores the line. Dragging the corridor body more than 32 screen pixels also previews a new DrawNode; returning within that distance removes the preview, and releasing outside commits it. Double-clicking a corridor remains an alternate way to add one. Drag a DrawNode's area to reposition it, press Delete to remove the selected point, or drop it inside a real node to remove it. Shift-dragging the corridor body moves all its DrawNodes together.
- Hovering a DrawNode reveals its visible train pins, which grow on hover. Drag a pin to preview detaching its train or attaching it to another DrawNode on the same segment, without a distance threshold. The original DrawNode remains visible during the drag. Releasing inside it keeps the assignment; releasing outside detaches or reattaches the train. An empty point is kept or removed according to `retainWhenEmpty`, which defaults to `shared !== false`.
- Hovering also reveals a move handle on the left and a node-conversion control on the right. Clicking it or pressing `S` converts the DrawNode into a real node, routes only sections using that DrawNode through it as non-stop transitions, and opens the node editor. Other sections retain their direct route, and other DrawNodes and their assignments are retained. The [illustrated interaction guide](./interaktionen.md) summarizes these and the other editor gestures.
- The entire corridor area is selectable and draggable; hovering highlights the corridor band behind the train lines.
- Inserting a stop node with `S` splits the stored corridor geometry at that node before trainrun sections are updated, so the rebuilt corridor topology and routes follow the new node immediately.
- Drag endpoint and transition pins to reattach or merge an empty corridor. Before applying the edit, all affected source and target segments are checked against all train sections; occupied segments and existing target connections are rejected without changing trains or discarding corridor geometry.
- A real node can be inserted with the existing topology editor. When placed on a corridor, split the corridor and route each affected trainrun through the inserted node.
- Deleting a node follows existing behavior for connected trainrun sections and removes corridor segments attached to that node.
- Clicking a corridor selects and highlights it. Delete removes a selected DrawNode first; otherwise it removes an entirely empty selected corridor group, even when hovering another DrawNode. A group containing trainrun sections is retained with a warning. Without a selection, Delete removes the hovered DrawNode or an empty corridor. Deleting a DrawNode only removes that geometry point.
- Ctrl+Z undoes corridor geometry and topology edits, including affected trainrun sections. Dragging records the completed edit on release rather than intermediate positions.
- Right-drag selection includes visible DrawNodes. Dragging a selected DrawNode, node or note translates the selection together; the arrow keys and alignment buttons align selected DrawNodes and nodes by their outer edges.
- Ctrl+A, Ctrl+C and Ctrl+V include corridor geometry along with the copied network. Ctrl+A in corridor mode switches to the existing multi-selection mode; pasted geometry is used for routing immediately and can be undone.
- When opening or pasting, a node pair has at most one corridor segment. If a pasted segment matches an existing one, retain its existing geometry; an automatic segment without DrawNodes may accept the pasted geometry. Trainrun sections use that corridor rather than creating another.
- Deleting the final DrawNode restores normal router geometry for that corridor, without deleting a train Section.

## JSON schema

Persist corridor topology as direct segments in the optional top-level `topology` object. Each segment stores its endpoint node IDs, user-drawn geometry and whether it was manually created or edited. Real-node endpoint positions are derived; positions of dangling ends remain stored. The following is an excerpt from the current format, not a complete network DTO:

```json
{
  "resources": [{"id": 55, "capacity": 2, "trackCount": 2}],
  "topology": {
    "corridorSegments": [
      {
        "sourceNodeId": 10,
        "targetNodeId": 15,
        "drawNodes": [{"x": 220, "y": 40}],
        "manual": true,
        "resourceId": 55
      }
    ]
  }
}
```

Older JSON without `topology` remains valid. `corridors` (flat or nested) and older grouped records with `pathPoints` are expanded into direct segments when read; new writes store the flat `topology.corridorSegments`. Segments without `manual: true`, including legacy records with no origin marker, are treated as automatic. Runtime corridor groups are derived from the segment graph, trainrun ends and track counts, independently of segment origin. Trainrun transitions remain stored on their nodes and are not replaced by corridor geometry; corridor endpoints never synthesize transitions.

## POC interaction

1. Switch to corridor view.
2. Drag from one dockable node to another to create a segment. Drag more than 32 screen pixels on a segment and release to add a DrawNode; double-click is an alternate way to add one. Existing direct segments are not duplicated; an indirect connection does not prevent adding a segment or closing a cycle.
3. Drag DrawNodes to shape the path, Shift-drag the corridor to move all DrawNodes together, or press Delete with a DrawNode selected to remove it. Escape deselects the point. Dropping a DrawNode inside a real node removes it. On a selected empty corridor, use endpoint and hexagonal handles to reattach or merge its segments.
4. Click a corridor to select it and press Delete to remove it when it has no trains, or deselect it and hover a DrawNode to delete only that point. A corridor with trains cannot be deleted here.
5. Use the existing topology editor to add a real node. Placing it on a corridor splits the corridor and inserts the node into affected trainrun routes.
6. Use `1`, `2` or `4` to set tracks. The default scope is the segment when unselected and the entire selected Corridor otherwise; the contextual switch can override it for the next change. See the [illustrated examples](./interaktionen.md#korridore).

The POC does not yet validate corridor capacity or add length constraints. Track count is stored separately from operational capacity on the segment's resource.
