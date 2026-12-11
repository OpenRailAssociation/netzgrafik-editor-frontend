# Corridor-Editor: Umsetzung und Integrationsplan

> Stand: 11.12.2026, Branch `aeg/quick_experiment_topology_editor_with_corridor`, Commit `4182a1ed`.
> Verbindliches Zielbild und Akzeptanz-IDs: [Anforderungen](./corridor-editor.md).
> Skizzen zu Routing, virtuellen Ports und natürlicher Bedienung:
> [Routing- und UX-Skizzen](./corridor-editor-routing-ux.md).
> Die Schritte sind ein Arbeitsplan; ein vorhandener POC-Codepfad ist nicht gleichbedeutend mit einer abgeschlossenen oder freigegebenen Funktion.

## 1. Lieferplan: Epics, Features und Stories

Die Tabelle ist eine **vorgeschlagene Umsetzungsreihenfolge**, keine bereits angelegte Issue-Liste. Die Grössen schätzen relative fachlich-technische Komplexität und Unsicherheit, nicht Personentage oder Termine: **S** klein/eng begrenzt, **M** mittel, **L** gross oder mehrere Lebenszyklen, **XL** zuerst in Stories aufteilen. Grössen und Reihenfolge nach Review und Klärung der offenen Produktfragen bestätigen. Die Akzeptanz-IDs verweisen auf die [Anforderungen](./corridor-editor.md#3-fachliche-anforderungen-und-akzeptanzkriterien); technische Einzelaufgaben und Prüffälle stehen in [Abschnitt 4](#4-umsetzung--schritt-für-schritt).

| Nr. | Epic              | Feature                       | Story / Description                                                                                                                                                | Grösse | Abhängigkeit                    | Ergebnis / Akzeptanz                                                                                   |
| --- | ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 01  | E0 Entscheidungen | #1147 als Enabler             | Als Produkt-/Entwicklungsteam gleiche ich #1147 gegen den gemeinsamen Segmentansatz ab und entscheide, was übernommen, umgeschrieben oder separat bearbeitet wird. | M      | –                               | Konflikte und offene Entscheide sind festgehalten; [#1147-Matrix](#5-konkrete-überarbeitung-von-1147). |
| 02  | E0 Entscheidungen | Ausgangslage und Testfehler   | Als Entwickler kann ich alle zehn fehlgeschlagenen Tests einzeln reproduzieren und Ursachen von veralteten Erwartungen unterscheiden.                              | M      | –                               | Reproduzierbare Fälle; F5.                                                                             |
| 03  | E1 Datenmodell    | Segment und Section           | Als Nutzer ist jeder Zugabschnitt genau einem gemeinsamen Segment des Endknotenpaars zugeordnet, auch wenn mehrere Züge es benutzen.                               | L      | 01, 02                          | A1–A2, F1–F2; Referenzintegrität und Gegenrichtung getestet.                                           |
| 04  | E1 Datenmodell    | Ressource und Gleise          | Als Nutzer hat jedes Segment eine eigene Resource mit `trackCount` 1/2/4 und Standard 2; `capacity` bleibt fachlich getrennt.                                      | M      | 03                              | B1–B3; keine geteilte Segmentressource.                                                                |
| 05  | E1 Datenmodell    | Altdateien migrieren          | Als Nutzer kann ich Dateien ohne Topologie/Track-Felder und mit alten Gruppenpfaden laden und verlustfrei wieder speichern.                                        | L      | 03, 04                          | F1–F2; Migration und Fehlerfälle getestet.                                                             |
| 06  | E2 Konsistenz     | Atomare Mutation / Snapshot   | Als Nutzer verändert ein reiner Lese-/Speichervorgang meine Daten nicht; eine Bearbeitung hinterlässt keine halbfertige Topologie.                                 | L      | 03, 04                          | F2, E5; `getNetzgrafikDto()`-Seiteneffekte geklärt.                                                    |
| 07  | E2 Konsistenz     | Segment-Lebensdauer           | Als Planer kann ich einen manuellen Corridor ohne Zug behalten; ein rein automatisches Segment verschwindet mit seiner letzten Section.                            | M      | 03, 06                          | A3–A4; auch ohne aktive View getestet.                                                                 |
| 08  | E2 Konsistenz     | Gruppengrenzen                | Als Planer erkenne ich an Verzweigung, Zuganfang/-ende oder Gleiszahlwechsel getrennte Corridor-Gruppen.                                                           | M      | 03, 04                          | A5–A6; Züge bleiben unverändert.                                                                       |
| 09  | E2 Konsistenz     | Split und Umhängen            | Als Planer kann ich einen echten Node einfügen oder ein Segment umhängen, wobei Gleiszahl, Zugzuordnung und Ressourcen korrekt erhalten bleiben.                   | L      | 04, 06                          | B4, B5, C6, E1; neue Split-Ressourcen unabhängig.                                                      |
| 10  | E2 Konsistenz     | Merge und Löschen             | Als Planer werde ich vor Datenverlust gewarnt; inkompatible Gleiszahlen verhindern den Merge vollständig.                                                          | L      | 06, 09                          | B5, E2–E4; Zielkante und Abbruchpfad getestet.                                                         |
| 11  | E3 Datenflüsse    | Copy/Paste und Import         | Als Nutzer übernehme ich Geometrie und Gleiszahl mit korrekt neu zugeordneten Node-, Section- und Resource-IDs.                                                    | L      | 03–06                           | B6, E6; Kollisionsregel nach Produktentscheid.                                                         |
| 12  | E3 Datenflüsse    | Undo / Wiederherstellung      | Als Nutzer kann ich eine abgeschlossene Aktion samt Geometrie, Gleisen, Ressourcen und Sections in einem Schritt rückgängig machen.                                | L      | 06, 09–11                       | E5, F2; Drag, QWERTZ und Read-only getestet.                                                           |
| 13  | E4 Routing        | Node / DrawNode / Section     | Als Nutzer folgen alle Sections der gemeinsamen Geometrie durch virtuelle vierseitige Ports, ohne dass neue fachliche Halte entstehen.                             | L      | 03, 06                          | C1–C3; [Routing-Skizzen](./corridor-editor-routing-ux.md).                                             |
| 14  | E4 Routing        | Reihenfolge und Gegenrichtung | Als Nutzer sehe ich bei vielen Zügen, entgegengesetzter Richtung und benachbarten DrawNodes stabile, zusammenpassende Linien.                                      | L      | 13                              | C2–C3; Portzuordnung und Übergänge auf allen Seiten getestet.                                          |
| 15  | E4 Routing        | #1147-Interaktionen           | Als Nutzer kann ich abgestimmte DrawNode-/Section-Interaktionen verwenden, ohne eine zweite widersprüchliche Geometriequelle zu erzeugen.                          | XL     | 01, 13; #1334/#1545 nach Bedarf | Umfang nach Produktentscheid in kleinere Stories zerlegen; C1–C4.                                      |
| 16  | E5 UX/HMI         | Farben und Gleisbuttons       | Als Nutzer erkenne und ändere ich 1/2/4 Gleise pro Segment an beiden Enden; Farbe und aktiver Zustand sind eindeutig.                                              | L      | 04, 08                          | D1–D2, D6; beide Enden synchron und Undo.                                                              |
| 17  | E5 UX/HMI         | Natürliche Platzierung        | Als Nutzer finde ich beide Buttons auf ihrer Corridor-Spur; Nodes, benachbarte Buttons und Vordergrund bleiben bedienbar.                                          | L      | 13, 16                          | D3–D5; belegt gerade, zuglos gedreht, max. 64 SVG-Einheiten.                                           |
| 18  | E5 UX/HMI         | Drag, Snap und Griffe         | Als Nutzer bearbeite ich Nodes und DrawNodes mit erkennbarem Preview, stabilem Bündel, Raster-Snap und klarem Abbruch.                                             | L      | 09, 12–14                       | C4–C6, E1–E5; visuelle Regressionstests.                                                               |
| 19  | E5 UX/HMI         | Barrierefreiheit / Ansichten  | Als Nutzer funktionieren Tastatur, Read-only, Filter und Hell-/Dunkelmodus; die normale Ansicht bleibt konsistent.                                                 | M      | 13, 16–18                       | D6–D8, F4; UI- und Browserprüfung.                                                                     |
| 20  | E6 Qualität       | Culling und Export            | Als Nutzer sehe ich beim Zoomen/Pannen die richtigen Elemente; SVG-/PNG-Export rendert auch Inhalte ausserhalb des Viewports.                                      | L      | 13, 16–18                       | F3–F4; grosse/dichte Netze messen.                                                                     |
| 21  | E6 Qualität       | Auto-Layout / Skalierung      | Als Nutzer gehen gemeinsame DrawNode-Geometrien bei Layout oder Skalierung nicht unbemerkt verloren.                                                               | L      | 01, 13                          | F1–F4; Verhalten zuerst entscheiden, dann testen.                                                      |
| 22  | E6 Qualität       | Abschluss und Review          | Als Reviewer erhalte ich grüne gezielte Regressionstests, dokumentierte Browser-/Exportresultate und abgestimmte offene Punkte.                                    | M      | 02–21 für gewählten Umfang      | F5 und [Fertig-kriterien](#7-fertig-wenn-); kein impliziter Produktionsfreigabeschluss.                |

**Abhängigkeiten lesen:** `03–06` bedeutet alle Stories 03, 04, 05 und 06. Unabhängige Vorarbeiten können parallel laufen; E0-Entscheide sind vor der betreffenden Umsetzung verbindlich zu klären. Der XL-Eintrag 15 ist bewusst kein einzelner umsetzungsfertiger Auftrag.

## 2. Ausgangslage und Risiken

| Bereich             | Aktueller POC-Befund                                                                                                                                                                    | Noch zu tun / Risiko                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Topologie           | `CorridorSegmentDto` speichert Node-Paar, Punkte sowie optional `manual`, `resourceId`, `trainrunSectionIds`; `TopologyDto.corridors` hält die Segmente.                                | Invarianten bei allen Mutationen durchsetzen und ältere Daten vollständig testen.                                                                 |
| Ressource           | `ResourceDto.trackCount` ist optional und erlaubt `1`, `2` oder `4`; `capacity` bleibt separat. Neue Track-Ressourcen verwenden standardmässig `2`.                                     | Unabhängigkeit bei Split, Lebensdauer, ID-Neuzuordnung und Fehlerfälle systematisch absichern.                                                    |
| Synchronisation     | `DataService.getNetzgrafikDto()` ruft derzeit `synchronizeCorridorTopology(..., true)` auf und kann dabei Topologie/Ressourcen erzeugen oder ändern.                                    | Risiko für Undo, Zwischenzustände und wiederholtes Speichern: Synchronisationszeitpunkt und Seiteneffekte an stabilen Transaktionsgrenzen klären. |
| Gruppierung/Routing | `CorridorView.updateCorridors()` bildet Gruppen und persistiert Topologie; `CorridorRouter` routet über virtuelle Punkte. Die normale Netzgrafik ruft ebenfalls `prepareRouting()` auf. | Darstellung, Routing und Persistenz nicht zu konkurrierenden Datenquellen werden lassen; Gruppengrenzen und abhängige Views prüfen.               |
| UI                  | Farbige Bänder, 1/2/4-Buttons, Drag/Handles und eine Vordergrundebene sind im POC vorhanden.                                                                                            | Dichte Knoten, Überdeckung, Schrägen, Zoom, Filter, Hover/Selektion, Read-only und Tastatur in realen Browsern prüfen.                            |
| Tests               | Am 11.12.2026: gezielter Lauf **156 Tests, 10 fehlgeschlagen**: 2 Corridor-/Undo-/Geometrie-, 3 Resource- und 5 Copy-Tests.                                                             | Prüfen, welche Erwartungen aufgrund der neuen Invarianten veraltet sind und welche Fehler darstellen; keine pauschale Abschwächung.               |

Wichtige Ausgangsdateien: [DTOs](../src/app/data-structures/business.data.structures.ts), [DataService](../src/app/services/data/data.service.ts), [ResourceService](../src/app/services/data/resource.service.ts), [CorridorView](../src/app/view/editor-main-view/data-views/corridor.view.ts), [Corridor-Pfadfunktionen](../src/app/view/editor-main-view/data-views/corridor.path.ts), [CorridorRouter](../src/app/services/util/corridor.routing.ts), [TrainrunSectionsView](../src/app/view/editor-main-view/data-views/trainrunsections.view.ts), [CopyService](../src/app/services/data/copy.service.ts) und [UndoService](../src/app/services/data/undo.service.ts).

## 3. Zielarchitektur

```mermaid
flowchart LR
    N[Node: Betriebspunkt] --> S[TrainrunSection: fachlicher Abschnitt]
    S -->|genau eine Zuordnung| CS[CorridorSegment: gemeinsamer Weg]
    CS -->|0..n Punkte| DN[DrawNodes: virtuelle Geometrie]
    CS -->|genau eine eigene Resource| R[Resource: trackCount 1 / 2 / 4]
    CS --> CG[Corridor-Gruppe: abgeleitet]
    CS --> ROUTER[Gemeinsamer Router / virtuelle Ports]
    ROUTER --> NORMAL[Normale Netzgrafik]
    ROUTER --> CV[Corridor-Ansicht]
    CS --> DTO[Persistenz / Copy / Undo]
    R --> DTO
```

**Invarianten:** eine massgebliche Segmentgeometrie; genau eine Section-Zuordnung; eine eigene Segmentressource; keine zusätzlichen betrieblichen Halte oder Transitionen durch DrawNodes. Das konkrete Modell darf für später mögliche alternative Wege erweitert werden; eine solche Funktion ist hier nicht stillschweigend vorausgesetzt.

```text
Gespeichert                                 Zur Laufzeit abgeleitet
──────────────────────────────────────      ────────────────────────────
Segment A–B {drawNodes, resourceId,   ───►  gruppierter Corridor A–B–C
             trainrunSectionIds}      ───►  virtuelle Ports / Routingpfad
Resource {id, capacity, trackCount}    ───►  Bandfarbe / Buttons / Handles
TrainrunSection {source, target, ...}  ───►  Zuglinie, Name, echte Transition
```

## 4. Umsetzung – Schritt für Schritt

### Schritt 0: Entscheidungen und reproduzierbare Ausgangslage

1. #1147 mit [Abschnitt 4 der Anforderungen](./corridor-editor.md#4-1147-als-integrierbarer-enabler) abgleichen; die abweichenden Akzeptanzkriterien gemeinsam mit den Issue-Verantwortlichen entscheiden. Das Issue selbst wird durch dieses Dokument nicht geändert.
2. Die offenen Fragen zu individuellen Wegen, Copy-/Import-Gleiszahlkonflikten, UX und Skalierung priorisieren. Ohne Entscheidung nicht stillschweigend ein Verhalten als Produktregel setzen.
3. Referenzdaten mit manuellen und automatischen Segmenten, einem zuglosen Segment, einem Knoten mit zwei angrenzenden Wegen sowie 1/2/4 Gleisen festhalten.
4. Die zehn bestehenden Testfehler einzeln erfassen und jeweils die Ursache belegen: fachlich veraltete Testannahme, Produktfehler oder beides.

**Abnahme:** Entscheidungen und Reproduktionsdaten sind nachvollziehbar; kein fehlgeschlagener Test wird ohne fachliche Begründung entfernt.

### Schritt 1: Datenmodell und Migration

1. DTOs in [business.data.structures.ts](../src/app/data-structures/business.data.structures.ts) und [Resource](../src/app/models/resource.model.ts) mit den Invarianten A1–A4, B1–B3 und F1 abgleichen.
2. Ein ungeordnetes Node-Paar im POC eindeutig behandeln. `trainrunSectionIds` müssen auf existierende Sections desselben Paares zeigen; jede solche Section erscheint genau einmal.
3. Bei alten Dateien ohne Topologie oder Track-Ressource ein Segment mit unabhängiger Resource und Standardwert `2` erzeugen. Gruppierte `pathPoints` in direkte Segmente zerlegen; ein ehemaliges Sammelobjekt darf nicht mehrere Segmente dauerhaft an dieselbe Resource binden.
4. Vorhandene ungültige `trackCount`-Werte, fehlende referenzierte Ressourcen und doppelt verwendete Segmentressourcen explizit behandeln; keine stillen Erfolgs-Fallbacks.
5. Das JSON-Schema und Beispiele in allen Corridor-Dokumenten konsistent halten.

**Tests:** altes JSON; Roundtrip; leeres Segment; mehrere Sections; unterschiedliche Richtungen; fehlende/ungültige Resource; eindeutige IDs; Migration mehrfach ausführen.

### Schritt 2: Transaktion und Synchronisation stabilisieren

1. Für jede Mutation einen konsistenten Abschluss definieren: Node-/Section-Änderungen, Segmentgeometrie, Resource und Zuordnungen werden als eine fachliche Änderung abgeschlossen.
2. Den aktuellen Seiteneffekt von `getNetzgrafikDto()` untersuchen und so umbauen, dass reine Lese-/Snapshot-Aufrufe keine ungewollte Mutation und keine zusätzlichen Undo-Schritte verursachen. Die tatsächliche Anlage und Synchronisation muss trotzdem auch ohne aktive View zuverlässig erfolgen.
3. In `CorridorView.updateCorridors()` Rendering/Routing von benötigten Datenmutationen abgrenzen. Während Split, Umhängen oder Import dürfen vorübergehend unvollständige Zustände nicht als endgültig persistiert oder bereinigt werden.
4. Ressourcen erst entfernen, wenn sie nach Abschluss der Transaktion tatsächlich nicht mehr von einem gültigen Objekt referenziert werden.

**Tests:** wiederholtes `getNetzgrafikDto()` und Undo-Snapshot ohne Bearbeitung; Create/Delete ohne geöffnete Corridor-View; fehlgeschlagene Operation ohne Teiländerung; Ressourcen nach finalem Löschen.

### Schritt 3: Segment-Lebenszyklus und Gruppierung

1. Automatische und manuelle Herkunft gemäss A3/A4 konsistent behandeln, auch nach DrawNode- und Gleiszahlbearbeitung.
2. Gruppen ausschliesslich aus Segmentgraph, Zuganfang/-ende und Gleisanzahl ableiten. Gruppenwechsel darf keine fachliche Zugverbindung löschen.
3. Beim Split beide neuen Segmentressourcen unabhängig anlegen und die Gleiszahl übernehmen. Zuordnungen nach dem tatsächlichen Split der Sections neu berechnen.
4. Beim Umhängen die ursprüngliche Resource mitnehmen und Section-Endpunkte atomar umstellen.
5. Vor Merge der beiden alten Segmente **und** einer eventuell vorhandenen direkten Zielkante Gleiszahl-Kompatibilität prüfen; bei Konflikt Warnung und unveränderter Ausgangszustand.
6. Löschbestätigungen, echten Node-Erhalt und fachliche Zusammenführung der durchgehenden Züge absichern.

**Tests:** manuell/automatisch mit und ohne Zug; Split und unabhängiges Editieren; Umhängen; Merge gleich/verschieden; existierende direkte Zielkante; Fehler-/Abbruchpfad ohne Seiteneffekt.

```mermaid
flowchart TD
    A[Split Segment A–C / 4 Gleise] --> B[Neuer echter Node B]
    B --> C[Segment A–B: Resource R1 / 4]
    B --> D[Segment B–C: Resource R2 / 4]
    C --> E[Ändere R1 auf 1]
    D --> F[R2 bleibt 4]
    E --> G[Gruppengrenze bei B]
    F --> G
    G --> H{Merge 1 und 4?}
    H -->|Nicht zulässig| I[Warnung; Daten unverändert]
```

### Schritt 4: Copy/Paste, Import und Undo

1. Beim Kopieren nur passende Segmente und dazugehörige Section-Zuordnungen übernehmen; Ressourcen aus den Quelldaten lesen und für neue Segmente neu anlegen. Node-, Section- und Resource-IDs anhand expliziter Maps zuordnen.
2. Bei vorhandenem Zielsegment die bestehende Geometrie beibehalten; eine noch zu entscheidende Regel für abweichende Gleiszahlen ausdrücklich anwenden.
3. Import und Paste auch bei teilweiser Auswahl, mehrfacher Verwendung, fehlenden Endpunkten und älteren DTOs testen. Keine fremden Resource-IDs ungeprüft übernehmen.
4. Einen Undo-Schritt pro abgeschlossener Benutzeraktion aufzeichnen; Snapshot-Restore stellt auch manuelle Markierung, Section-Liste, Gleiszahl und Ressourcenidentität konsistent wieder her.
5. Redo nur dann als erfüllt dokumentieren, wenn die tatsächlich unterstützte Undo-/Redo-Funktion dies ermöglicht und getestet wurde.

**Tests:** zweimaliges Paste, unabhängige Ressourcen, Kollisionsfall, Undo nach Paste/Split/Merge/Umhängen, Import und Export, QWERTZ sowie Read-only/Textfokus.

### Schritt 5: Gemeinsames Routing und #1147

1. [CorridorRouter](../src/app/services/util/corridor.routing.ts) und den bestehenden Router über gemeinsame Geometrie-/Port-Schnittstellen verbinden: vier Seiten, Reihenfolge und reguläre Übergangsgeometrie, ohne fachliche Ports oder Transitionen auf DrawNodes zu speichern, sofern nicht später anders entschieden.
2. Sections mit demselben Segment folgen derselben Geometrie; Rückrichtung und Reihenfolge der Punkte testen. Eine Section bleibt ein fachlicher Abschnitt, auch wenn sie in der View mehrere RoutingLinks hat.
3. Normale Netzgrafik und Corridor-Modus getrennt prüfen: Im Corridor-Modus Zugname einmal und keine Fahrzeit; normale Ansicht und eingeklappte Halte gemäss gemeinsam festgelegtem #1147-Umfang.
4. #1334 und #1545 als Issue-Enabler betrachten, aber getrennt vom vorhandenen Corridor-Drag validieren. Kandidatenmodell, Zustände, Grösse und SectionHand-Länge mit #1147 abstimmen.
5. Automatisches Layout, Skalierung und alle Ausgaben auf Behandlung virtueller Geometrie prüfen; keine virtuellen Punkte als echte Betriebspunkte exportieren.

**Tests:** vier Dockingseiten; mehrere Züge; Gegenrichtung; vorhandene Transitionen; DrawNode ohne Zug; Normal-/Corridor-Modus; Filter und Ausgaben.

### Schritt 6: UI, Ausrichtung und Interaktion

1. Farben pro direktem Segment und aktive/inaktive Button-Zustände gemäss B2 und D1–D7 anwenden. Ressourcenänderung aktualisiert beide Enden synchron und ist undo-fähig.
2. Belegte Segmente: Buttons gerade horizontal oder vertikal, an der tatsächlichen Corridor-Spur. Zuglose Segmente: mittig zur lokalen Linie und mit ihr gedreht.
3. Button-Hintergrund und Text in einer eigenen Vordergrundebene über Corridor-Hover, Auswahl und anderen Zeichenflächen halten.
4. Positionierung gegen Nodes **und andere Button-Gruppen** prüfen; bei knappen Platzverhältnissen eine eindeutig zuordenbare Ersatzposition wählen. Die Gruppe darf in SVG-Koordinaten höchstens 64 Einheiten lang sein.
5. Hover, Fokus, `aria-pressed`, Enter/Leertaste, Licht-/Dunkelmodus, Read-only und Unterdrückung von Drag-/Select-Events überprüfen.
6. In einem Browser mit horizontalen, vertikalen, schrägen, sehr kurzen und an einem Node zusammenlaufenden Segmenten visuell prüfen; die tatsächlichen Ergebnisse dokumentieren, nicht aus Unit-Tests ableiten.

```text
NORMAL:                 ZWEI SEGMENTE / EIN NODE:
                        Band 1 ─────── [1 2 4] ┐
[Node] [1 2 4] ═══      Band 2 ╱╱╱╱╱ [1 2 4] ├ [Node]
         ↑                                      ┘
  eigener Hintergrund     beide anklickbar, auf der jeweiligen Spur,
  über Hover/Selektion    keine Überdeckung und kein Kontakt zum Node

ZUGLOS:  [Node] ╱ [1 2 4] ╱ [Node]
                 ╰─ mit Linie gedreht; nur schematisch
```

### Schritt 7: Performance und Export

1. Viewport-Culling für vollständige Bündel und Buttons messen; nicht nur eine einzelne Mittellinie prüfen.
2. Vollrender-Modus für SVG-/PNG-Export und Rückkehr zum normalen Culling testen.
3. Dichte Netze und viele Segmentenden messen, insbesondere Kollisionsprüfung der Buttons gegen Nodes und andere Buttons. Erst bei nachgewiesenem Bedarf vorhandene räumliche Indizes wiederverwenden; keine unbegrenzte quadratische Suche im grossen Netz als akzeptiert voraussetzen.
4. Zoom und Zugfilter prüfen; beim Scrollen/Pannen dürfen keine Controls dauerhaft fehlen oder flackern.

### Schritt 8: Regression, Dokumentation und Übergabe

1. Die im Ausgangslauf zehn fehlgeschlagenen Tests einzeln beheben oder fachlich korrekt aktualisieren; danach denselben gezielten Lauf erneut ausführen und Ergebnisse dokumentieren.
2. Zusätzliche Tests aus den Schritten 1–7 ergänzen; insbesondere exakt die verlangten Ressourcen-, Undo-, Gruppierungs- und Positionierungsfälle prüfen.
3. `npm run format`, `npm run lint:null`, gezieltes Lint und Typecheck ausführen. Erst nach fachlich grünen gezielten Tests bei Bedarf breitere Suite/Build anschliessen.
4. #1147 anhand der folgenden Tabelle für das Zielbild aktualisieren oder einen abgestimmten Folgeissue erstellen. Änderungen am GitHub-Issue benötigen einen eigenen Auftrag.
5. Die Ergebnisse von Browser-, Export- und Dark-Mode-Tests sowie bekannte Grenzen und Entscheidungen in diesem Dokument aktualisieren.

## 5. Konkrete Überarbeitung von #1147

| Issue-Abschnitt                  | Im Issue konkret ändern / ergänzen                                                                                                                                                               | Referenz     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| Description / Ziel               | DrawNode als wiederverwendbare Routinggeometrie für gemeinsame Segmente definieren; ein Segment darf ohne Zug bestehen.                                                                          | A2–A4, C1–C3 |
| Characteristics / Lebensdauer    | «Nur mit Zug / automatisch löschen» ersetzen durch Unterscheidung automatisch vs. manuell; keine Halte und keine fachlichen Transitionen.                                                        | A3–A4, C1    |
| Data model / `BaseNode` / Elbows | `BaseNode` und separates `elbows`-JSON als Entwurf kennzeichnen, nicht als verbindlichen Parallel-Speicher. Eine massgebliche Geometrie, Zuordnung und Migrationspfad zuerst entscheiden.        | B1, F1–F2    |
| Einzelsection-Aktionen           | Section-spezifisches Entfernen/Umhängen als offene Erweiterung kennzeichnen, bis individuelle Parallelwege modelliert sind. Für gemeinsame Segmentaktionen bestehende Fachoperationen verwenden. | A1–A2, E1–E4 |
| Ports / Routing                  | Vierseitige Node-kompatible Routerlogik und virtuelle Ports verbindlich machen; 32×32 / 16 px mit POC-Massen abstimmen, nicht ungeprüft übernehmen.                                              | C2           |
| Candidate-/Handle-UX             | #1334 und #1545 getrennt nachweisen; Kandidaten nicht mit vorhandenem Corridor-Ziehen gleichsetzen. Zustände und Selektion je Ansicht festlegen.                                                 | C4, D6, D8   |
| Namen, Zeiten, Halte             | Normale Netzgrafik und Corridor-Ansicht getrennt spezifizieren; Corridor: Zugname einmal, keine Fahrzeit.                                                                                        | D7           |
| Copy/Paste / Duplizieren         | Widerspruch zwischen Akzeptanzkriterien und Implementierungsplan auflösen; gemeinsame Segmentgeometrie und Ressourcen beim Kopieren erhalten.                                                    | E6           |
| Delete / Undo                    | DrawNode-Löschen verändert Geometrie, nicht automatisch fachliche Sections. Bei fachlicher Löschung Bestätigung und vollständiges Undo festlegen.                                                | C1, E4–E5    |
| Import/Export / Layout           | Legacy-Migration, Referenzintegrität, Roundtrip, Ausgaben, Auto-Layout und Skalierung ergänzen.                                                                                                  | F1–F4        |
| Corridor / Ressourcen            | Segment als Einheit, `trackCount` 1/2/4 und Default 2, Gruppengrenzen und Merge-Sperre ergänzen oder auf diesen Plan verweisen.                                                                  | A5–A6, B1–B6 |

Die Issue-Kommentare nennen `CorridorNode` als Namensvorschlag und zeigen ein alternatives `elbows`-/`intermediateElbows`-Modell. Beides sind Vorschläge, keine im POC nachgewiesenen Beschlüsse. Die im Issue verlinkten internen OSRD-Inhalte wurden für dieses Dokument nicht vorausgesetzt.

## 6. Prüfbefehle und aktuelle Basis

Die folgenden Befehle setzen vorhandene Abhängigkeiten und lokal verfügbares Chrome voraus:

```bash
npm run format
npm run lint:null
npx tsc --noEmit -p tsconfig.spec.json
CHROME_BIN=/usr/bin/google-chrome npm test -- --include='src/app/services/data/{undo,copy,resource}.service.spec.ts' --include='src/app/view/editor-main-view/data-views/trainrunsections.view.spec.ts' --watch=false
git diff --check
```

Der letzte gezielte Testlauf vom 11.12.2026 endete mit **10 Fehlern bei 156 Tests**. Die Fehler betreffen zwei Corridor-Tests, drei Resource-Tests und fünf Copy-Tests. Ein Teil der Erwartungen bezieht sich auf den früheren Zustand ohne explizite Ressourcen/automatisch erzeugte Segmente; ob darüber hinaus echte Regressionen vorliegen, muss je Fall untersucht werden. `npm run format`, `npm run lint:null` und TypeScript-Spec-Check bestanden im vorangegangenen Arbeitsstand.

## 7. Fertig, wenn …

- [ ] Akzeptanzkriterien A–F sind für den gewählten Lieferumfang geprüft; offene Produktentscheide sind nicht als erledigt ausgegeben.
- [ ] Dateninvarianten gelten auch ohne aktive Corridor-View, nach Legacy-Migration und bei Fehler-/Abbruchpfaden.
- [ ] Split/Merge/Umhängen, Copy/Import und Undo erhalten Gleiszahl, Section-Zuordnung und Ressourcen korrekt.
- [ ] Die gezielten Tests sind grün; nötige Anpassungen an Alt-Tests sind fachlich begründet.
- [ ] Buttons sind in normalen und dichten Layouts, im Hell-/Dunkelmodus sowie mit Tastatur und Read-only sichtbar und korrekt bedienbar.
- [ ] Normale Netzgrafik, Corridor-Ansicht, Filter, Culling und SVG-/PNG-Export sind geprüft.
- [ ] #1147 und allfällige Folgearbeiten sind mit den Verantwortlichen abgestimmt; kein offener Modellkonflikt wird als bereits gelöst dargestellt.
