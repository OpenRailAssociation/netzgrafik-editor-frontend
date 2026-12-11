# Corridor-Editor: Anforderungen

> Stand: 11.12.2026, Branch `aeg/quick_experiment_topology_editor_with_corridor`.
> Dieses Dokument beschreibt das vereinbarte Zielbild, nicht eine Freigabe des POC.
> Umsetzung und aktueller Prüfstand: [Umsetzungsdokument](./corridor-editor-implementation.md).
> Zusammenspiel von Nodes, DrawNodes, Router und Bedienung:
> [Routing- und UX-Skizzen](./corridor-editor-routing-ux.md).
> Bestehende englische POC-Beschreibung: [Corridor editor POC](./corridor-editor-poc.md).

## 1. Ziel und Geltungsbereich

Der Corridor-Editor macht gemeinsame Infrastruktur und Zugwege sichtbar und bearbeitbar. Geometrie kann auch ohne Züge geplant werden. Das bestehende Netzgrafik-Modell mit Fahrplan, Zugläufen und echten Betriebspunkten bleibt fachlich massgeblich.

- Dieses Dokument legt die Anforderungen für den **gemeinsamen Corridor-Ansatz** des Branches fest.
- [Issue #1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) soll als integrierbarer Enabler dienen; sein aktueller Wortlaut ist noch nicht auf diesen Ansatz abgestimmt.
- Änderungen an Zugzeiten, betrieblichen Kapazitätsberechnungen und eigenständige individuelle Alternativwege sind nicht automatisch Teil dieses POC.
- Formulierungen unter «Offen» sind Produkt- bzw. Architekturentscheide und keine bereits beschlossene Funktion.

## 2. Begriffe und Datenbeziehungen

| Begriff                 | Bedeutung und Abgrenzung                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Node**                | Echter Betriebspunkt mit fachlichen Ports, Transitionen und gegebenenfalls Halten.                                                                                        |
| **Trainrun**            | Zuglauf mit fachlicher Reihenfolge und Fahrplan.                                                                                                                          |
| **TrainrunSection**     | Fachlicher Zuglaufabschnitt zwischen zwei echten Nodes. Ein DrawNode erzeugt weder einen Halt noch eine zusätzliche Section.                                              |
| **CorridorSegment**     | Direkte, ungerichtete Verbindung eines ungeordneten Paars echter Nodes; es speichert die gemeinsame Geometrie und die Zuordnung der Sections.                             |
| **Corridor**            | Aus verbundenen Segmenten abgeleitete Gruppe zur Anzeige und Bearbeitung; keine zusätzliche fachliche Section.                                                            |
| **DrawNode**            | Virtueller Geometriepunkt innerhalb eines Segments. Er verhält sich beim Routing wie ein Knoten mit vier Seiten, ist aber kein Betriebspunkt.                             |
| **CorridorRoutingLink** | Hier verwendeter Name für eine abgeleitete visuelle Verbindung zwischen aufeinanderfolgenden echten Nodes und/oder DrawNodes; kein separat gespeichertes Geschäftsobjekt. |
| **Resource**            | Eigenständiges Ressourcenobjekt eines Segments; `trackCount` beschreibt dessen Gleisanzahl.                                                                               |

```text
       Corridor-Gruppe (abgeleitet, nicht als zusätzliche Section gespeichert)
   ┌─────────────────────────────────────────────────────────────────────┐
   │             Segment A–B                    Segment B–C              │
   │    Resource R1: 2 Gleise              Resource R2: 2 Gleise         │
   │    Sections [101, 102]                 Sections [103, 104]          │
   └─────────────────────────────────────────────────────────────────────┘
      [Node A] ────── ◇ ────── [Node B] ───────────────── [Node C]
                      │
                DrawNode: nur Geometrie
```

Die gespeicherte Reihenfolge von Quell- und Zielknoten bestimmt die Reihenfolge der DrawNodes, nicht die Fahrtrichtung. Bei Umkehr der Endpunkte wird die Punktreihenfolge ebenfalls umgekehrt.

### 2.1 Datenmodell: Verantwortlichkeiten und Kardinalitäten

Das ist das **fachliche Zielmodell für den POC**, keine Behauptung, dass alle Invarianten bereits über sämtliche Lebenszyklen hinweg garantiert sind.

| Objekt / Feld                                        | Verantwortlichkeit                                                                        | Beziehung / Invariante                                                                                                                                           |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Node`                                               | Echter Betriebspunkt mit bestehender fachlicher Identität, Ports und Transitionen.        | Ein Node kann Endpunkt von 0 bis vielen Segmenten sein. Ein DrawNode ist kein `Node`-Datensatz.                                                                  |
| `Trainrun`                                           | Zuglauf mit Fahrplan und Reihenfolge der fachlichen Abschnitte.                           | Ein Trainrun besitzt fachliche TrainrunSections; deren Zeiten werden nicht durch DrawNodes ersetzt.                                                              |
| `TrainrunSection`                                    | Ein fachlicher Abschnitt mit zwei echten Endknoten und Zugehörigkeit zu einem Trainrun.   | Im Zielzustand genau einem Segment desselben ungeordneten Node-Paares zugeordnet.                                                                                |
| `CorridorSegmentDto`                                 | Gemeinsame, direkte Geometrie und Infrastruktur eines Node-Paares.                        | Ein Segment kann 0 bis viele Sections enthalten. Im POC höchstens ein Segment pro ungeordnetem Paar; separate Segment-ID ist im derzeitigen DTO nicht vorhanden. |
| `sourceNodeId`, `targetNodeId`                       | Identifizieren die echten Endpunkte eines Segments.                                       | Im POC ist das Paar ungerichtet; die gespeicherte Reihenfolge ordnet die Geometriepunkte.                                                                        |
| `sourcePosition`, `targetPosition`, `drawNodes`      | Gespeicherte Geometrie des Segments. `drawNodes` enthält geordnete `PointDto`-Positionen. | DrawNodes haben im aktuellen DTO keine eigenen persistenten Node-IDs und keine fachlichen Ports oder Halte.                                                      |
| `manual`                                             | Kennzeichnet im POC manuell erzeugte oder bearbeitete Geometrie.                          | `true`: zugloses Segment bleibt bestehen. Fehlend bzw. nicht `true`: automatische Herkunft; Migration beachten.                                                  |
| `resourceId`                                         | Referenziert die Segmentressource im Root-Array `resources`.                              | Im Zielzustand genau eine **eigene** Resource pro Segment, nicht geteilt mit einem anderen Segment oder Node. Das Feld ist für Legacy-Dateien im DTO optional.   |
| `trainrunSectionIds`                                 | Explizite Liste der dem Segment zugeordneten fachlichen Sections.                         | Im Zielzustand vollständig und ohne Duplikate; zuglos: `[]`. Das Feld ist für Legacy-Dateien im DTO optional.                                                    |
| `ResourceDto.id`, `trackCount`, `capacity`           | Identität und Eigenschaften der Resource; `trackCount` ist 1, 2 oder 4.                   | `trackCount` ist optional im Legacy-DTO, im Zielzustand einer Segmentressource aber vorhanden. `capacity` bleibt davon fachlich getrennt.                        |
| `Corridor` / virtuelle Ports / `CorridorRoutingLink` | Aus Segmenten und Routingberechnung abgeleitete Gruppen und Darstellung.                  | Keine zusätzlichen fachlichen Sections und keine neue verbindliche Datenquelle neben `topology.corridors`.                                                       |
| `CorridorDto.pathPoints`                             | Ältere gruppierte Pfadrepräsentation.                                                     | Beim Laden in direkte Segmentdatensätze überführen; nicht als zusätzlich massgeblichen Pfad parallel fortschreiben.                                              |

```mermaid
erDiagram
    NODE ||--o{ CORRIDOR_SEGMENT : "ist Quellknoten"
    NODE ||--o{ CORRIDOR_SEGMENT : "ist Zielknoten"
    CORRIDOR_SEGMENT ||--o{ DRAW_NODE_POINT : "enthält geordnet"
    CORRIDOR_SEGMENT ||--|| TRACK_RESOURCE : "referenziert exklusiv"
    CORRIDOR_SEGMENT ||--o{ TRAINRUN_SECTION : "führt gemeinsam"
    TRAINRUN ||--o{ TRAINRUN_SECTION : "besteht aus"
```

Die Mermaid-Kardinalitäten zeigen den gewünschten konsistenten Zustand **nach Migration bzw. abgeschlossener Bearbeitung**, nicht jedes temporäre DTO beim Einlesen. Der Editor muss Änderungen an Sections, Segmentzuordnungen und Ressourcen als gemeinsame Transaktion behandeln. Getrennte gespeichert-fachliche und temporär-geroutete Ports dürfen nicht verwechselt werden; siehe [Routing- und UX-Skizzen](./corridor-editor-routing-ux.md).

## 3. Fachliche Anforderungen und Akzeptanzkriterien

### A. Segmente, Gruppen und Lebensdauer

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Für jedes ungeordnete Paar echter Endknoten gibt es im POC höchstens ein direktes Segment. A–B und B–A bezeichnen dasselbe Segment. Ein anderer indirekter Weg verhindert kein neues direktes Segment; Verzweigungen und Zyklen sind zulässig.                                                        |
| A2  | Jede TrainrunSection ist genau einem Segment ihres Endknotenpaares zugeordnet. Ein Segment darf keine, eine oder mehrere Sections enthalten; alle Sections desselben Paares teilen im POC die Segmentgeometrie.                                                                                       |
| A3  | Fehlende automatische Segmente werden für vorhandene Sections erzeugt. Ein ausschliesslich automatisch entstandenes, unbearbeitetes Segment verschwindet, wenn seine letzte Section entfernt wird.                                                                                                    |
| A4  | Ein manuell erstelltes oder bearbeitetes Segment bleibt auch ohne Zug bestehen und wird nur ausdrücklich oder beim Löschen eines Endknotens entfernt. Ein bestehendes automatisches Segment wird beim manuellen Bearbeiten nicht dupliziert.                                                          |
| A5  | Eine Corridor-Gruppe läuft durch einen Knoten vom Grad zwei weiter, sofern dort kein Zug beginnt oder endet und die benachbarten Segmente dieselbe Gleisanzahl haben. Abweichende Gleisanzahlen, Zuganfang/-ende und Verzweigungen bilden Gruppengrenzen. `manual` beeinflusst die Gruppierung nicht. |
| A6  | Wird die Gleiszahl eines einzelnen Segments geändert, ist die Gruppierung neu abzuleiten; Zugläufe und deren fachliche Transitionen werden dabei nicht verändert.                                                                                                                                     |
| A7  | Ein Corridor ist visuell auswählbar und entlang seiner Geometrie greifbar. Neue Verbindungen werden per Dock-zu-Dock-Geste erstellt; eine bereits vorhandene direkte Verbindung wird ausgewählt statt dupliziert.                                                                                     |

```text
 Gleiszahl gleich / Zug fährt durch:       Gleiszahl verschieden:
 [A] ==== 2 ==== [B] ==== 2 ==== [C]       [A] ==== 2 ==== [B] ==== 1 ==== [C]
          ein Corridor                               Corridor 1   │ Corridor 2
                                                          Grenze bei B

 Zug beginnt oder endet in B:              Verzweigung bei B:
 [A] ==== [B] ==== [C]                         [A] ==== [B] ==== [C]
  Corridor 1 │ Corridor 2                                ║
                                                        [D]
                                               je Zweig eigene Gruppe
```

### B. Gleisanzahl und Ressourcen

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Jedes direkte Segment besitzt eine **eigene** referenzierte Resource. Die zugehörigen `trainrunSectionIds` werden auf dem Segment gespeichert; zuglose Segmente haben eine leere Liste.                                                                                |
| B2  | Zulässige Gleisanzahlen sind `1`, `2` und `4`; Standard für neue bzw. migrierte Segmente ist `2`. Ein ungültiger explizit gespeicherter Wert muss als Fehler erkennbar sein, nicht stillschweigend ersetzt werden.                                                     |
| B3  | `trackCount` ist eine Anzahl physischer Gleise und nicht gleich `capacity` oder einer betrieblichen Zugkapazität. Aus der Gleisanzahl allein wird keine Belegung abgeleitet.                                                                                           |
| B4  | Ein Split übernimmt die ursprüngliche Gleiszahl auf beide Teilsegmente. Die Ressourcen sind danach unabhängig: Eine spätere Änderung an einem Teilsegment ändert das andere nicht.                                                                                     |
| B5  | Beim Umhängen bleibt die Ressource des umgehängten Segments erhalten. Das Zusammenführen von Segmenten mit unterschiedlichen Gleisanzahlen ist **vor Seiteneffekten** zu verhindern und sichtbar zu melden; eine bereits vorhandene direkte Zielkante ist mitzuprüfen. |
| B6  | Ressourcen und Section-IDs bleiben bei Löschen, Kopieren, Einfügen, Import, Speichern/Laden und Undo konsistent. Kopierte Segmente erhalten bei Bedarf neue Ressourcen-IDs; fremde IDs dürfen nicht versehentlich auf bestehende Ressourcen zeigen.                    |

### C. DrawNodes und Routing

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | DrawNodes haben keinen Namen, keine Umsteige- oder Haltezeit und erzeugen weder Halt noch fachliche TrainrunSection oder Transition. Sie erscheinen nicht als echte Betriebspunkte in Perlenkette, Streckengrafik oder O/D-Matrix.                                                                |
| C2  | DrawNodes verwenden für Ein-/Ausgang und Routing dieselben vier Seiten und dieselbe Routerlogik wie echte Knoten. Virtuelle Ports und Übergänge dienen nur der Darstellung; gespeicherte fachliche Ports und Transitionen werden dadurch nicht ersetzt.                                           |
| C3  | Alle Sections auf einem Segment folgen dessen gemeinsamer DrawNode-Reihenfolge. Eine Umkehr der Fahrtrichtung darf die Geometrie oder Portzuordnung nicht verfälschen.                                                                                                                            |
| C4  | DrawNodes können auf einem Segment erzeugt, verschoben und gelöscht werden. Beim Loslassen rasten verschobene Punkte am bestehenden Knotenraster ein. Auswahl, Hover, Drag und abgerundete Ecken sind erkennbar.                                                                                  |
| C5  | Beim Verschieben eines echten Knotens wird die Segmentgeometrie aus dem Drag-Ausgangszustand angepasst; horizontaler und vertikaler Anteil werden getrennt berücksichtigt. Bei selektiertem Corridor werden DrawNodes innerhalb des Segments gekoppelt bewegt, sonst nur der gegriffene DrawNode. |
| C6  | Ein echter Knoten, der auf einem Segment eingefügt wird, teilt dessen Geometrie und die betroffenen fachlichen Zugabschnitte. Das reine Einfügen oder Löschen eines DrawNodes darf keine fachlichen Halte oder Sections erzeugen bzw. löschen.                                                    |

### D. Anzeige und Bedienung

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Segmentfarben: **1 Gleis hellrötlich**, **2 hellgrau**, **4 hellgelblich**. Die Farbe gilt pro direktem Segment, nicht pauschal für eine Gruppe. Selektion und Hover bleiben erkennbar.                                                                                                                                                  |
| D2  | An **beiden Enden jedes direkten Segments** stehen die Optionen `1 / 2 / 4`; beide bedienen dieselbe Ressource. Der aktive Wert ist hervorgehoben, die übrigen sind im Hell- bzw. Dunkelmodus abgeschwächt. Hover/Fokus vergrössert die Zahl.                                                                                            |
| D3  | Buttons und ihr Hintergrund bleiben vor dem Corridor, dessen Hover-/Selektionsfläche und anderen Zeichenebenen sichtbar und bedienbar. Sie dürfen sich weder gegenseitig noch echte Nodes verdecken.                                                                                                                                     |
| D4  | Die Button-Gruppe ist maximal **64 SVG-Koordinateneinheiten** lang. Horizontale bzw. vertikale Anordnung folgt der lokalen Segmentrichtung. Bei Segmenten mit TrainrunSections bleiben die Zahlen horizontal bzw. vertikal angeordnet und werden nicht schräg gedreht; sie orientieren sich an der tatsächlich gezeichneten Segmentspur. |
| D5  | Ein Segment **ohne** TrainrunSection erhält mittig zur Segmentlinie ausgerichtete, mit der Linie gedrehte Buttons. Bei geometrisch zu wenig Platz hat die Vermeidung von Knoten- und Button-Überdeckung Vorrang; die Ersatzposition muss dennoch klar zuordenbar sein.                                                                   |
| D6  | Im Read-only-Modus sind Änderungen gesperrt. Klick und Tastaturbedienung dürfen keinen Corridor-Drag oder eine unbeabsichtigte Knotenauswahl auslösen.                                                                                                                                                                                   |
| D7  | Im Corridor-Modus werden Züge in ihrer Kategoriefarbe und reduziertem Deckungsgrad sowie mit Zugnamen gezeigt; Fahrplan-/Fahrzeittexte werden dort nicht angezeigt. Aktive Zugfilter gelten weiterhin.                                                                                                                                   |
| D8  | Bestehende fachliche Transitionen bleiben von virtuellen DrawNode-Übergängen unterscheidbar. Ein interner Corridor-Transitionsgriff ist kein Halt- und kein Nonstop-Umschalter.                                                                                                                                                          |

**Bedienungsskizzen – schematisch, keine pixelgenauen Mockups**

```text
  Belegt, horizontal:      [Node]  [1  2  4] ═════ Zug ═════ [1  2  4]  [Node]
                                      └─ 2 aktiv ─┘

  Belegt, vertikal:        [Node]       Zuglos, schräg:
                             1                       [1  2  4]  (gedreht)
                             2                           ╱
                             4                 [Node] ╱
                             ║
                             1       Hintergrund und Text liegen in der
                             2       Vordergrundebene, auch bei Hover/Selektion.
                             4
                           [Node]

  Zwei Segmente am selben Node:
      ───── Segment 1 ───── [1  2  4]  ┌──────┐
      ╱╱╱╱╱ Segment 2 ╱╱╱ [1  2  4]  │ Node │
                                       └──────┘
       Keine Überdeckung; beide Gruppen bleiben ihrer Spur zugeordnet.
```

### E. Topologie-Operationen und Sicherheit

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Ein Endgriff hängt nur das betroffene Segment und seine Sections an einen anderen echten Node; ein interner Transitionsgriff hängt die zwei angrenzenden Segmente und ihre betroffenen Züge um.                                                                                                                                             |
| E2  | Das Loslassen des internen Griffs im Leeren verbindet die benachbarten Segmente, ohne den ursprünglichen Node zu löschen. Durchgehende Züge verwenden die bestehende fachliche Zusammenführungslogik. Nicht zusammenführbare Sections dürfen nur nach Bestätigung gelöscht werden.                                                          |
| E3  | Ungültige Ziele, darunter identische Segmentendpunkte oder ein bereits vom betroffenen Zug belegter Zielknoten, werden vor einer Änderung mit verständlichem Hinweis abgewiesen.                                                                                                                                                            |
| E4  | Das Löschen eines Corridors mit Sections verlangt eine Bestätigung. Das Löschen eines echten Nodes berücksichtigt dessen angeschlossene Sections und Corridor-Segmente.                                                                                                                                                                     |
| E5  | Ctrl+Z stellt Geometrie, Node-/Section-Topologie, Resource, Gleiszahl und Zuordnungen gemeinsam wieder her; ein Drag erzeugt erst beim Abschluss einen Undo-Schritt. Tastaturbehandlung berücksichtigt QWERTZ und verändert keine Texteingaben.                                                                                             |
| E6  | Copy/Paste und Import übernehmen die passende Segmentgeometrie und Gleiszahl, ordnen Node-, Section- und Resource-IDs neu zu und sind gemeinsam rückgängig zu machen. Bei bereits vorhandenem direktem Segment bleibt dessen Geometrie bestehen; der Umgang mit abweichender Gleiszahl ist ausdrücklich zu prüfen, siehe offene Entscheide. |

### F. Persistenz, Darstellung und Qualität

| ID  | Anforderung / überprüfbares Ergebnis                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | `topology.corridors` enthält direkte Segmente, deren DrawNodes und Resource-Referenzen. Bestehende JSON-Dateien ohne Topologie oder neue Felder bleiben ladbar; ältere gruppierte `pathPoints` werden in direkte Segmente überführt.             |
| F2  | Nach Save/Load und Undo/Redo bleiben Zuordnung, Gleiszahl, Reihenfolge und Herkunft stabil. Wiederholtes Serialisieren darf keine fachlichen Änderungen oder zusätzliche Undo-Schritte erzeugen.                                                 |
| F3  | Corridor-Bänder, Züge, DrawNodes, Handles und Buttons berücksichtigen Viewport-Culling; SVG-/PNG-Export muss den Vollrender-Modus korrekt nutzen.                                                                                                |
| F4  | Dunkel-/Hellmodus, Zoom, Filter, grosse Netze und schreibgeschützte Varianten sind zu berücksichtigen. Keine unleserlichen Zahlen oder unsichtbaren überlagerten Buttons.                                                                        |
| F5  | Automatisierte Tests decken neue Dateninvarianten und die wesentlichen Benutzerabläufe ab. Bestehende Tests werden nur angepasst, wenn sich ihre alte Erwartung tatsächlich durch die neue Fachregel ändert; echte Regressionen sind zu beheben. |

### Datenbeispiel

Das folgende Beispiel zeigt nur die relevanten Ausschnitte; es ist **keine vollständige** Netzgrafikdatei:

```json
{
  "resources": [{"id": 55, "capacity": 2, "trackCount": 2}],
  "topology": {
    "corridors": [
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
}
```

Die IDs `101` und `102` müssen auf tatsächlich vorhandene Sections zwischen `10` und `15` verweisen. `capacity: 2` ist hier ein vorhandenes Ressourcenfeld und bedeutet **nicht**, dass zwei Gleise eine Kapazität von zwei Zügen festlegen.

## 4. #1147 als integrierbarer Enabler

Die folgende Tabelle beschreibt die nötige Abstimmung des Issues. Sie ändert das GitHub-Issue nicht.

| Bereich in #1147                                                                                   | Einordnung für diesen Branch    | Erforderliche Präzisierung                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Virtueller DrawNode ohne Halt, Umstieg oder eigene Zeiten; keine echten Betriebspunkte in Ausgaben | **Übernehmen**                  | Fachliche Invariante erhalten; Routinggeometrie von Zugtopologie trennen.                                                                                                                                                                                               |
| Vierseitige Ports, Routing, Reihenfolge und Darstellung                                            | **Anpassen**                    | Dieselben Docking-/Routingregeln wie bei Nodes wiederverwenden. Die im Issue genannten 32×32 und 16 px `SectionHand` nicht ungeprüft als identisch mit dem POC voraussetzen; Geometrie/UX explizit abstimmen.                                                           |
| Zugindividueller DrawNode-Weg / Section aus einem DrawNode lösen                                   | **Konflikt / offen**            | Im POC teilt ein Node-Paar einen Segmentweg. Individuelle Wege und mehrere parallele direkte Wege sind ein offener Produktentscheid; der Enabler darf keine zweite widersprüchliche Geometriequelle erzwingen.                                                          |
| «DrawNode nur mit Zug» und automatisches Löschen                                                   | **Anpassen**                    | Für manuell geplante Segmente sind zuglose DrawNodes erlaubt; automatische Geometrie darf mit dem letzten Zug verschwinden.                                                                                                                                             |
| `BaseNode`/eigene DrawNode-IDs, gespeicherte Ports/Transitions und `intermediateElbows`            | **Entwurf, nicht beschlossen**  | Erst Eigentümerschaft, Identität, Migration und Lebensdauer festlegen. Gemeinsame Router-Schnittstellen sind wichtiger als eine bestimmte Vererbung; virtuelle Übergänge erzeugen keine fachlichen Transitionen.                                                        |
| Kandidaten, Einzel-DrawHandle und #1334 / #1545                                                    | **Separate Integrationsarbeit** | Kandidaten-UX und direktes Greifen einzelner Sections nicht mit dem bestehenden Corridor-Drag gleichsetzen. Enabler und Abhängigkeiten prüfen; kein Kandidatensystem als bereits umgesetzt behaupten.                                                                   |
| Darstellung von Name/Fahrzeit auf jedem Teilstück und eingeklappten Halten                         | **Ansichtsspezifisch klären**   | Corridor-Modus: Name einmal, keine Fahrzeit. Anforderungen der normalen Netzgrafik und korrekte Position eingeklappter Halte gesondert festlegen und prüfen.                                                                                                            |
| Kopieren/Duplizieren                                                                               | **Widerspruch klären**          | Die Akzeptanzkriterien sagen «DrawNodes nicht kopieren», der Implementierungsplan enthält Kopieren ganzer Züge einschliesslich Elbows. Für den Corridor-Ansatz Segmentgeometrie, Ressourcen und IDs beim Kopieren erhalten; Einzelzug-Duplizierung separat entscheiden. |
| Selektion, Löschen, Umhängen                                                                       | **Anpassen**                    | Zwischen virtueller Geometrie und echten Zugabschnitten unterscheiden. DrawNode-Löschung allein darf keine fachlichen Sections kaskadierend löschen; echte Node-/Section-Operationen bleiben explizit und rückgängig.                                                   |
| Import/Export, Auto-Layout, Skalierung                                                             | **Ergänzen**                    | Rückwärtskompatibilität, Datenmigration, Copy/Paste, Undo sowie Behandlung der gemeinsamen Geometrie bei Skalierung und Auto-Layout verbindlich spezifizieren und testen.                                                                                               |
| Ressourcen / `trackCount`                                                                          | **Für Corridor ergänzen**       | Eigene Ressource pro Segment, Werte 1/2/4, Section-Zuordnung, Split-/Merge-Regeln und Trennung von `capacity` aufnehmen; #1147 allein spezifiziert dies nicht.                                                                                                          |

**Vorschlag für eine Enabler-Leitplanke im Issue:** «DrawNodes stellen wiederverwendbare Routinggeometrie ohne fachliche Halte dar. Die Lösung muss gemeinsame, auch zuglos bestehende Segmentgeometrie, explizite Zuordnungen mehrerer TrainrunSections und verlustfreie Migration zulassen; sie darf keine parallele massgebliche Geometrie pro Zug erzwingen.»

## 5. Offene Entscheide

1. **Individuelle Wege / Parallelsegmente:** Soll ein Zug künftig trotz gleicher Endknoten einen anderen Weg wählen können? Falls ja, benötigt das Modell eine ausdrückliche Identität und Zuordnung; im aktuellen POC gilt A1.
2. **Copy/Import mit kollidierender Gleiszahl:** Soll ein bereits vorhandenes Segment seine Gleiszahl behalten, soll der Vorgang nachfragen oder abbrechen? Die bestehende Geometrie hat Vorrang; die Gleiszahlregel muss noch explizit entschieden werden.
3. **#1147-UX:** Welche Kandidaten, Zustände, Grössen, Abschnittsbeschriftungen und Multi-Selection-Regeln gelten ausserhalb des Corridor-Modus?
4. **Auto-Layout und Skalierung:** Wie werden virtuelle Punkte bei automatischer Neuanordnung verändert bzw. geschützt?
5. **64er-Grenze und Zoom:** Aktuell als SVG-Koordinateneinheiten verstanden. Eine feste Grenze in Bildschirm-CSS-Pixeln bei jedem Zoom wäre ein zusätzlicher UX-Entscheid.

## 6. Freigabekriterium

Das Zielbild ist erst erfüllt, wenn die Schritte und Tests im [Umsetzungsdokument](./corridor-editor-implementation.md) erfolgreich sind, die offenen Entscheide für den jeweiligen Lieferumfang getroffen wurden und fachliche Daten/Undo sowie UI einschliesslich dichter Knoten geprüft sind. Der POC und die zuletzt fehlgeschlagenen Tests sind ausdrücklich kein Freigabenachweis.
