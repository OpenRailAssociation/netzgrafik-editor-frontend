# Corridor editor: implementation and integration roadmap

> This is a proposed delivery plan, not evidence that the POC is production-ready.
> [Requirements and acceptance IDs](./corridor-editor.md) · [Data model](./corridor-editor-data-model.md) · [Routing and UX sketches](./corridor-editor-routing-ux.md)
>
> **Scope update:** Corridor reattachment and merge handles are available only for empty Corridors and cannot target occupied segments. Deletion of a Corridor carrying trains is blocked. Train-changing reattachment is deferred. See the [German planning assessment](./fahrplanplanung-korridore-bewertung.md).
>
> **DrawNode update:** The current POC supports Section-specific assignments to segment-owned points, direct line dragging and pin-based detach/reattach. Earlier planning statements below about individual geometry being undecided are historical; see [requirements C7–C11](./corridor-editor.md#c-drawnodes-and-routing). Focused corridor-only filter tests now pass; visual and export validation remain open.

## 1. Delivery plan: epics, features and stories

These are proposed stories, not already-created issues. Sizes measure relative complexity and uncertainty, **not** person-days or dates: S = small, M = medium, L = large or cross-lifecycle, XL = split before implementation. Confirm estimates and scope during review. Acceptance IDs refer to the [requirements](./corridor-editor.md#3-functional-requirements-and-acceptance-criteria). Dependencies such as `03–06` mean all listed stories.

| No. | Epic           | Feature                        | Story / description                                                                                                                                             | Size | Depends on                    | Outcome / acceptance                                                                |
| --- | -------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------- | ----------------------------------------------------------------------------------- |
| 01  | E0 Decisions   | #1147 enabler                  | As a product/development team, reconcile #1147 with shared segments and decide what to adopt or separate.                                                       | M    | –                             | Conflicts recorded; [issue matrix](#5-proposed-updates-to-1147).                    |
| 02  | E0 Decisions   | Baseline failures              | As a developer, reproduce and classify each failing baseline test rather than weakening it blindly.                                                             | M    | –                             | Reproducible cases; F5.                                                             |
| 03  | E1 Model       | Segments and Sections          | As a user, each Section belongs to one shared segment for its Node pair, even when multiple trains use it.                                                      | L    | 01, 02                        | A1–A2, F1–F2; reverse direction and references tested.                              |
| 04  | E1 Model       | Resource and tracks            | As a user, each segment has its own Resource with track count 1/2/4, default 2, separate from capacity.                                                         | M    | 03                            | B1–B3; independent Resources.                                                       |
| 05  | E1 Model       | Legacy migration               | As a user, load old files without topology/track fields, `corridors` (flat or nested) and grouped paths and save the flat segment list without losing geometry. | L    | 03, 04                        | F1–F2; migration and error cases.                                                   |
| 06  | E2 Consistency | Atomic mutations and snapshots | As a user, reading/saving does not alter my data and an edit cannot leave partial topology.                                                                     | L    | 03, 04                        | F2, E5; investigate `getNetzgrafikDto()` side effects.                              |
| 07  | E2 Consistency | Segment lifetime               | As a planner, keep a manual segment without trains while an automatic segment can disappear with its last Section.                                              | M    | 03, 06                        | A3–A4; also without an active view.                                                 |
| 08  | E2 Consistency | Group boundaries               | As a planner, see groups split at branches, train starts/ends and different track counts.                                                                       | M    | 03, 04                        | A5–A6; trains unchanged.                                                            |
| 09  | E2 Consistency | Split and reattach             | Preserve Resources when inserting a Node or reattaching an empty Corridor; reject occupied segments.                                                            | L    | 04, 06                        | B4–B5, C6, E1; split Resources independent.                                         |
| 10  | E2 Consistency | Merge and delete               | Block Corridor deletion when trains use any selected segment; allow empty Corridor deletion and safe empty merges.                                              | L    | 06, 09                        | E2–E4; no partial deletion.                                                         |
| 11  | E3 Data flows  | Copy/paste and import          | As a user, retain geometry and track count with correctly remapped Node, Section and Resource IDs.                                                              | L    | 03–06                         | B6, E6; decide collision policy.                                                    |
| 12  | E3 Data flows  | Undo and restore               | As a user, undo a completed action including geometry, tracks, Resources and Sections in one step.                                                              | L    | 06, 09–11                     | E5, F2; drag, QWERTZ and read-only.                                                 |
| 13  | E4 Routing     | Node / DrawNode / Section      | As a user, Sections follow their assigned segment points through virtual four-sided ports without creating stops.                                               | L    | 03, 06                        | C1–C3; [routing sketches](./corridor-editor-routing-ux.md).                         |
| 14  | E4 Routing     | Ordering and reverse travel    | As a user, see stable aligned lines for many trains, reverse directions and neighboring DrawNodes.                                                              | L    | 13                            | C2–C3; all sides and transitions.                                                   |
| 15  | E4 Routing     | #1147 interactions             | As a user, use agreed DrawNode/Section interactions without creating a conflicting second geometry source.                                                      | XL   | 01, 13; #1334/#1545 as needed | Split after product decisions; C1–C4.                                               |
| 16  | E5 UX/HMI      | Colors and track buttons       | As a user, identify and change 1/2/4 tracks; selected Corridors apply the change to every segment.                                                              | L    | 04, 08                        | D1–D2, D6; hover, selection, merge-selection and undo.                              |
| 17  | E5 UX/HMI      | Natural placement              | As a user, find controls on their actual corridor lane without blocking Nodes or adjacent controls.                                                             | L    | 13, 16                        | D3–D5; occupied straight, empty rotated, ≤64 SVG units.                             |
| 18  | E5 UX/HMI      | Drag, snap and handles         | As a user, edit Nodes and DrawNodes with stable live preview, grid snap and clear cancellation.                                                                 | L    | 09, 12–14                     | C4–C6, E1–E5; hide track controls during DrawNode drag.                             |
| 19  | E5 UX/HMI      | Accessibility and views        | As a user, use keyboard, read-only, filters and themes without breaking the normal view.                                                                        | M    | 13, 16–18                     | D6–D8, F4; UI and browser tests.                                                    |
| 20  | E6 Quality     | Culling and export             | As a user, see the correct elements during zoom/pan and render the full network in SVG/PNG export.                                                              | L    | 13, 16–18                     | F3–F4; measure dense networks.                                                      |
| 21  | E6 Quality     | Auto-layout and scaling        | As a user, do not silently lose shared DrawNode geometry during layout or scaling.                                                                              | L    | 01, 13                        | F1–F4; decide behavior, then test.                                                  |
| 22  | E6 Quality     | Review and handover            | As a reviewer, receive passing targeted regressions, browser/export results and agreed open items.                                                              | M    | 02–21 for selected scope      | F5 and [definition of done](#7-definition-of-done); not automatic release approval. |

Independent preparation can run in parallel. Decisions are required before the affected implementation. Story 15 is intentionally not a single ready-to-build issue.

## 2. Current baseline and risks

| Area             | POC status                                                                                                                                                                                 | Remaining risk                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Topology         | Serialized `TopologyDto.corridorSegments` holds direct segments; the editor uses the same flat shape internally and derives corridors at runtime.                                          | Enforce invariants on all mutations and exercise legacy files.                                          |
| Resources        | `trackCount` is optional in the DTO and allows 1, 2 or 4; capacity is separate.                                                                                                            | Verify split independence, lifecycle, ID mapping and invalid values.                                    |
| Synchronization  | `DataService.getNetzgrafikDto()` calls `synchronizeCorridorTopology(..., true)` and may create or modify topology/resources.                                                               | Undo, intermediate states and repeated serialization need explicit transaction boundaries.              |
| Grouping/routing | The editor derives Corridor groups; serialization writes flat segments. `CorridorRouter` routes through virtual points in both editor views.                                               | Keep grouping consistent and avoid competing authoritative geometry.                                    |
| UI               | Bands, track controls and DrawNode dragging exist. DrawNode areas are behind trains; pins stay above. Topology handles are shown for empty Corridors.                                      | Validate dense Nodes, overlap, zoom, hover/selection, read-only and keyboard behavior in real browsers. |
| Tests            | An earlier full run passed 832 tests. Focused runs passed 290 tests for dialog, routing, filters, theme and editor view, then 219 for editor view and theme after the scope visual update. | Run broader regression and visual/export checks; independently verify remote CI.                        |

Key source files: [DTOs](../src/app/data-structures/business.data.structures.ts), [DataService](../src/app/services/data/data.service.ts), [ResourceService](../src/app/services/data/resource.service.ts), [CorridorView](../src/app/view/editor-main-view/data-views/corridor.view.ts), [path functions](../src/app/view/editor-main-view/data-views/corridor.path.ts), [CorridorRouter](../src/app/services/util/corridor.routing.ts), [TrainrunSectionsView](../src/app/view/editor-main-view/data-views/trainrunsections.view.ts), [CopyService](../src/app/services/data/copy.service.ts) and [UndoService](../src/app/services/data/undo.service.ts).

The earlier full run is historical; the latest focused run covers only the named specs. A complete visual check with the reported network and export validation remain open. Remote CI must be checked separately.

## 3. Target architecture

```mermaid
flowchart LR
    N[Real Node] --> S[Business TrainrunSection]
    S -->|one assignment| CS[CorridorSegment]
    T[Topology] --> CS
    CS -.->|runtime grouping| C[Corridor]
    CS -->|0..n points| DN[DrawNodes: virtual geometry]
    CS -->|one independent resource| R[Resource: 1 / 2 / 4 tracks]
    CS --> ROUTER[Shared router / virtual ports]
    ROUTER --> NORMAL[Normal network view]
    ROUTER --> CV[Corridor view]
    CS --> DTO[Persistence / copy / undo]
    R --> DTO
```

Invariants: one authoritative segment geometry, one segment assignment per Section, an independent segment Resource, and no business stops or transitions created by DrawNodes. Future alternative paths need an explicit model extension.

## 4. Implementation: step by step

### Step 0: decisions and reproducible baseline

1. Reconcile #1147 with the [requirements](./corridor-editor.md#4-1147-as-an-integration-enabler); agree conflicting criteria with the issue owners. This document does not modify the issue.
2. Prioritize individual paths, copy/import track conflicts, UX and scaling decisions.
3. Keep reference data for manual and automatic segments, a segment without trains, adjacent segments and 1/2/4 tracks.
4. Classify every baseline failure as a demonstrably outdated expectation, product bug or both.

**Acceptance:** decisions and reproduction cases are reviewable; no failing test is removed without a business reason.

### Step 1: data model and migration

1. Check DTOs and Resource against A1–A4, B1–B3 and F1. See the [detailed model](./corridor-editor-data-model.md).
2. Keep unordered Node pairs unique and Section assignments complete and valid.
3. Load missing topology/track fields, `corridors` (flat or nested) and old `pathPoints`; create independent default Resources and output the flat `corridorSegments`.
4. Report invalid track counts, missing referenced Resources and duplicate segment Resource use explicitly.
5. Keep JSON examples and compatibility documentation consistent.

**Tests:** old/new JSON roundtrip, empty segments, many Sections, reverse directions, missing/invalid Resources, unique IDs and repeated migration.

### Step 2: stabilize transactions and synchronization

1. Complete Node/Section changes, geometry, Resources and assignments as one business action.
2. Remove unwanted mutations and extra undo entries from read/snapshot operations without requiring an active Corridor view.
3. Separate `CorridorView.updateCorridors()` rendering/routing from necessary model mutations. Do not persist or clean transient split/import states as final.
4. Delete Resources only when no valid object references them at transaction completion.

**Tests:** repeated DTO/snapshot reads; create/delete without Corridor view; rejected operation without partial changes; final Resource cleanup.

### Step 3: segment lifecycle and grouping

1. Preserve manual versus automatic origin after geometry and track edits.
2. Derive groups from the segment graph, train endpoints and track count without deleting train connectivity.
3. Split geometry and Sections, inheriting track count into independent Resources.
4. Block deletion of any group containing train Sections and retain the whole group.
5. Allow deletion of empty segments and preserve consistent Resource references.
6. Permit empty Corridor reattachment and merge while rejecting occupied source and destination segments. Keep train-changing reattachment deferred as a possible explicit train-routing operation.

**Tests:** manual/automatic and trainless segments; split; empty and occupied deletion, including mixed groups and hidden trains.

```mermaid
flowchart TD
    A["Split A–C / 4 tracks"] --> B["Insert real Node B"]
    B --> C["A–B: Resource R1 / 4"]
    B --> D["B–C: Resource R2 / 4"]
    C --> E["Change R1 to 1"]
    D --> F["R2 remains 4"]
    E --> G["Group boundary at B"]
    F --> G
    G --> H["Retain independent segment resources"]
```

### Step 4: copy/paste, import and undo

1. Copy only applicable segments and Sections; use explicit Node, Section and Resource ID maps and independent new Resources.
2. Preserve incoming and existing Section geometry; reject conflicting geometry for the same reused Section. Existing target tracks win pending a track-conflict decision.
3. Test partial selection, repeated paste, missing endpoints and legacy DTOs.
4. Record one undo step per completed action; restore manual origin, assignments, track counts and Resource identity.
5. Claim redo only if the supported implementation is tested.

**Tests:** repeated paste, independent Resources, collisions, undo after paste/split/merge/reattach, import/export, QWERTZ and read-only/text focus.

### Step 5: shared routing and #1147

1. Connect the [CorridorRouter](../src/app/services/util/corridor.routing.ts) to existing four-sided geometry, port-ordering and transition rules without persisting business ports on DrawNodes.
2. Test shared geometry, reverse order and one business Section across multiple visual RoutingLinks.
3. Check normal and Corridor views separately; the same TrainrunSection view renders names and paths in both modes. Times are hidden and stop semicircles shown in Corridor mode, where semi-transparent bands are drawn behind the TrainrunSection view.
4. Validate #1334 and #1545 independently of existing Corridor dragging; agree candidate states, dimensions and SectionHand with #1147.
5. Test layout, scaling and exports without turning virtual points into operational points.

**Tests:** four docking sides, multiple trains, reverse direction, existing transitions, trainless DrawNodes, both views, filters and exports.

### Step 6: UI, placement and interaction

1. Apply segment colors and 1/2/4 control states. On hover show controls for the segment; show all controls for a selected Corridor, and hide them while dragging a DrawNode.
2. Track controls affect only their own segment, even when a Corridor is selected. Preserve selection when a segment change merges groups.
3. Occupied segments use straight horizontal/vertical controls on the drawn lane; empty segments use controls rotated with the local line.
4. Keep text/background above hover and selection layers. Avoid Nodes and other controls; retain attribution and the 64-SVG-unit limit.
5. Verify hover-to-control movement, focus, `aria-pressed`, Enter/Space, light/dark themes, read-only and event isolation.
6. Browser-test horizontal, vertical, diagonal, short and dense junction layouts; document observed results.

```text
Hovered:     [Node] [1 2 4] ═══ segment ═══ [1 2 4] [Node]
Selected:    show controls on all segments of the selected Corridor
DrawNode drag: hide controls until the drag ends
Empty:       [Node] ╱ [1 2 4] ╱ [Node]  (rotated with line)
```

### Step 7: performance and export

Measure culling for full bundles and controls; test full SVG/PNG rendering and return to normal culling. Measure dense networks and button collision checks before introducing spatial indexing. Check zoom, filters, panning and flicker.

### Step 8: regression and handover

Resolve or correctly update each baseline failure, rerun the same targeted suite, add the tests above, and document results. Run formatter, strict-null and relevant type/lint checks. Record actual browser/export/dark-mode results. Coordinate any #1147 issue update separately.

## 5. Proposed updates to #1147

| Issue section              | Proposed update                                                                                                                         | Requirements  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Description / goal         | Define DrawNodes as reusable shared-segment geometry; allow segments without trains.                                                    | A2–A4, C1–C3  |
| Characteristics / lifetime | Replace “only with train / auto-delete” with automatic versus manual lifetime; no business stops or transitions.                        | A3–A4, C1     |
| `BaseNode` / elbows        | Treat inheritance and separate `elbows` JSON as proposals, not a second authoritative store; decide ownership and migration.            | B1, F1–F2     |
| Individual-section actions | Route each Section through its assigned segment-owned DrawNodes; support pin-based detach/reattach on the same segment.                 | A1–A2, C7–C10 |
| Ports / routing            | Require Node-compatible four-sided routing; check proposed dimensions and SectionHand against the POC.                                  | C2            |
| Candidates / handles       | Validate #1334 and #1545 separately; specify view-specific states and selection.                                                        | C4, D6, D8    |
| Names, times and stops     | Reuse the normal TrainrunSection view and filters; hide times, show stop semicircles and disable Section interactions in Corridor mode. | D7            |
| Copy/paste / duplication   | Resolve contradictory issue statements and preserve shared geometry and Resources.                                                      | E6            |
| Delete / undo              | DrawNode deletion changes geometry, not business Sections; require confirmation and complete undo for business deletion.                | C1, E4–E5     |
| Import/export / layout     | Add migration, reference integrity, roundtrip, exports, auto-layout and scaling.                                                        | F1–F4         |
| Corridor / Resources       | Add segment identity, track counts, group boundaries and merge rejection.                                                               | A5–A6, B1–B6  |

The issue comments suggest `CorridorNode` and an alternative identified `drawNodes`/`intermediateDrawNodes` model; these are proposals, not proven POC decisions. Adrian's subsequent domain arguments, future vision and Louis's alternatives are summarized in the [issue analysis](./corridor-editor-issue-1147-analysis.md#issue-discussion-from-18-december-2026). Internal OSRD content linked from the issue was not assumed.

## 6. Validation commands and baseline

Requires existing dependencies and local Chrome:

```bash
npm run format
npm run lint:null
npx tsc --noEmit -p tsconfig.spec.json
npm test -- --include=src/app/services/ui/filter.service.spec.ts --include=src/app/view/editor-main-view/data-views/corridor.path.spec.ts --include=src/app/view/editor-main-view/data-views/trainrunsections.view.spec.ts --include=src/app/view/editor-main-view/data-views/transitions.view.spec.ts --watch=false
CHROME_BIN=/usr/bin/google-chrome npm test -- --include='src/app/services/data/{undo,copy,resource}.service.spec.ts' --include='src/app/view/editor-main-view/data-views/{trainrunsections,transitions}.view.spec.ts' --watch=false
git diff --check
```

The earlier targeted baselines had failures in undo, geometry, resources, copy and transition routing. A previous full local suite passed; later focused runs passed 290 dialog, routing, filter, theme and editor-view tests, then 219 editor-view and theme tests after the scope visual update. These do not replace a full regression run. Retain the focused commands above for broader investigation and confirm remote CI independently.

## 7. Definition of done

- [ ] Relevant A–F criteria and product decisions are verified for the chosen scope.
- [ ] Invariants hold without an active Corridor view, after legacy migration and on error/abort.
- [ ] Split/merge/reattach, copy/import and undo preserve tracks, Sections and Resources.
- [ ] Targeted tests are green, with any changed old expectations justified.
- [ ] Controls are usable in normal/dense layouts, light/dark themes, keyboard and read-only modes.
- [ ] Normal/Corridor views, filters, culling and SVG/PNG export are checked.
- [ ] #1147 and follow-up work are agreed with the owners; unresolved model conflicts remain visible.
