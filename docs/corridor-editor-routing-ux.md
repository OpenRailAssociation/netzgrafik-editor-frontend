# Corridor-Editor: Routing und natürliche Bedienung

> Leseskizzen zum Zielbild; keine pixelgenauen Screenshots und keine Aussage, dass alle Fälle bereits fehlerfrei implementiert sind.
> [Anforderungen und Datenmodell](./corridor-editor.md) · [Umsetzung und Stories](./corridor-editor-implementation.md) · [POC](./corridor-editor-poc.md)

## 1. Das gemeinsame Bild

Ein echter **Node** ist ein Betriebspunkt. Ein **DrawNode** formt nur die gemeinsame Linie. Der Router behandelt beide beim Durchqueren visuell wie Knoten mit vier Seiten – ohne aus dem DrawNode einen Betriebspunkt oder einen Halt zu machen.

![Schematische Darstellung zweier Zuglinien über denselben DrawNode und Corridor](./corridor-editor-routing-ux.svg)

```text
  Betrieb und gespeicherte Zuordnung:

  Node A  ───────────── TrainrunSection S1 ──────────────  Node B
  Node A  ───────────── TrainrunSection S2 ──────────────  Node B
           beide benutzen dasselbe Corridor-Segment A–B

  Gemeinsame gespeicherte Geometrie:

  [Node A] ═══════ ◇ D1 ═══════ ◇ D2 ═══════ [Node B]
                   DrawNodes: nur Geometrie

  Abgeleitete Darstellung – jede Section bleibt eine Section:

  [A] ── S1 ─────╮   ╭──────╮   ╭────────── [B]
                 ╰◇D1╯      ╰◇D2╯
  [A] ── S2 ─────╯   ╰──────╯   ╰────────── [B]
```

Die Linien sind symbolisch und nicht als Vorgabe für konkrete Kreuzungen oder Abstände zu verstehen. Ein Segment darf auch **keinen Zug** enthalten. Die gespeicherte Punktreihenfolge folgt der gespeicherten Reihenfolge der Endpunkte, nicht der Fahrtrichtung. Eine Section in Gegenrichtung durchläuft dieselben Punkte in umgekehrter Reihenfolge.

## 2. Wer ist wofür zuständig?

| Baustein         | Fachliche Verantwortung                                                                                               | Rolle beim Zeichnen                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Echter Node      | Betriebspunkt mit gespeicherten Ports, fachlichen Transitionen und gegebenenfalls Halten.                             | Endpunkt des Segments und der Section; seine sichtbare Anschlussseite wird beim Routing berücksichtigt.                        |
| Corridor-Segment | Ein direktes, im POC ungerichtetes Node-Paar mit gemeinsamer Geometrie, Section-Zuordnung und eigener Gleis-Resource. | Liefert die geordnete Folge der Zwischenpunkte; mehrere Züge teilen den Verlauf.                                               |
| DrawNode         | Geometriepunkt im Segment, kein eigenständiger fachlicher Node.                                                       | Virtueller Routingknoten mit vier Seiten, je nach durchfahrender Section mit virtuellen Ports und Übergängen.                  |
| TrainrunSection  | Ein fachlicher Zugabschnitt zwischen zwei echten Nodes, einschliesslich seiner bestehenden Zug-/Zeitdaten.            | Erhält aus den Segmentpunkten einen zusammenhängenden visuellen Pfad und wird als **eine** Section dargestellt.                |
| Section-Router   | Bestehende Routerregeln für eine Verbindung und einen Übergang.                                                       | Routet die Teilstücke zwischen benachbarten echten/virtuellen Knoten und die Übergänge innerhalb der DrawNodes.                |
| Corridor-Ansicht | Bedienung und Darstellung des gemeinsamen Wegs.                                                                       | Leitet Gruppen, Band, Griffe, Buttons und temporäre Routingzuordnungen ab; sie soll keine konkurrierende Geometriequelle sein. |

Virtuelle Übergänge und Ports entstehen **nur für das Layout**. Sie dürfen keine fachlichen Transitionen oder Sections speichern und weder Halt noch Zugzeit ändern. Bei Topologieaktionen mit echten Nodes gelten weiterhin die fachlichen Split-/Merge-Regeln.

## 3. So entsteht ein durchgehender Zugpfad

```mermaid
flowchart TD
    A["Section und Segment A–B"] --> B["DrawNodes in Fahrtrichtung ordnen"]
    B --> C["Für jeden DrawNode Ein- und Ausgangsseite sowie Portreihenfolge berechnen"]
    C --> D["Temporäre Portzuordnung an den echten Endknoten berechnen"]
    D --> E["Section-Router: Verbindung A → D1"]
    E --> F["Section-Router: virtueller Übergang durch D1"]
    F --> G["Weitere Verbindungen und Übergänge bis B"]
    G --> H["Teilpfade zu einem Section-Pfad zusammensetzen"]
    H --> I["Linien, Band, Handles und Buttons aus gerouteter Geometrie ableiten"]
```

```text
 [echter A] ── Link 1 ──> [virtueller D1] ── Link 2 ──> [echter B]
                                  │
                         virtueller Übergang
                     Eingang ────┴──── Ausgang

 Sichtbares Ergebnis: ein zusammenhängender Pfad pro TrainrunSection.
 Datensatz:          weiterhin genau eine TrainrunSection A–B.
```

Die Reihenfolge der Zuglinien muss an benachbarten DrawNodes zusammenpassen. Bei mehreren Sections berücksichtigt die Portsortierung auch die Nachbarseite, damit das Bündel nicht durch willkürliche Neusortierung springt oder unnötig kreuzt. Die konkrete Sortierung muss deterministisch sein; gespeicherte fachliche Portdaten dürfen durch eine temporäre Layoutzuordnung nicht überschrieben werden. An echten Nodes müssen Section-Anschluss und sichtbare fachliche Transition dieselbe temporäre Zuordnung verwenden.

## 4. Vier Seiten, eine gemeinsame Routerlogik

```text
                         oben
                          ↑
                    ┌───────────┐
         links  ←   │ DrawNode  │   →  rechts
                    └───────────┘
                          ↓
                         unten

     gerade:                 um die Ecke:
  ──────► [ D ] ──────►   ──────► [ D ]
                                   │
                                   ▼
```

Ein- und Ausgang können links, rechts, oben oder unten liegen; die tatsächliche Wahl ergibt sich aus der Nachbargeometrie und den Routerregeln. Mehrere Züge erhalten pro Durchfahrt eigene virtuelle Ein- und Ausgangsports und einen dazugehörigen virtuellen Übergang. Die Portabstände und die Sortierlogik orientieren sich an echten Nodes; der DrawNode braucht jedoch keinen Namensbereich und keine Stationskarte.

Bei aktivem orthogonalem Routing werden die dafür vorgesehenen Ecken zwischen den Anschlüssen ergänzt; ansonsten gelten die bestehenden Routingregeln. Vierseitigkeit bedeutet nicht, dass die gesamte Strecke immer horizontal oder vertikal sein muss. Entscheidend ist, dass DrawNode und echter Node dieselben Routingprinzipien verwenden.

## 5. Bedienung: Was sieht und erlebt die planende Person?

### A. Einen gemeinsamen Weg formen

```text
  1. Ausgangslage             2. DrawNode erzeugen        3. DrawNode ziehen
  [A] ═════════════ [B]      [A] ═════ ◇ ═════ [B]      [A] ═══╗   ╔═══ [B]
                                                                 ╚═◇═╝
      Züge teilen die Spur       Punkt ist nur Geometrie     Züge folgen zusammen
```

Auf dem Corridor ziehen oder doppelklicken erzeugt einen Geometriepunkt. Beim Ziehen ist die Wirkung auf das ganze Bündel unmittelbar sichtbar; beim Loslassen rastet der Punkt auf dem bestehenden Knotenraster ein. Ein selektierter Corridor erlaubt gekoppelte Bewegung der betroffenen DrawNodes innerhalb des Segments; sonst bewegt sich nur der gegriffene Punkt. Die Änderung ist eine abgeschlossene Undo-Aktion. Das Entfernen eines DrawNodes entfernt nur den Geometriepunkt, nicht die Züge.

### B. Einen echten Node bewegen oder einfügen

```text
  Node bewegen:                         Node einfügen:
  [A] ═══ ◇ ═══ [B]                    [A] ═══ ◇ ═══ [B]
   ↓                                    wird zu
  [A'] ═══ ◇' ═ [B]                    [A] ═ ◇ ═ [X] ═══ [B]
  Geometrie passt sich an               zwei Segmente und fachlicher Split
```

Beim Node-Drag wird die Geometrie aus dem Ausgangszustand der Geste angepasst; horizontaler und vertikaler Bewegungsanteil werden getrennt verteilt. Der Eindruck soll stabil und vorhersehbar sein. Ein echter neuer Node ist dagegen eine bewusste Topologieänderung: Segment und betroffene Sections werden fachlich geteilt, die Gleiszahl auf beide nun unabhängigen Ressourcen übernommen. Das ist etwas anderes als das Einfügen eines DrawNodes.

### C. Gleiszahl direkt auf dem gezeichneten Segment

```text
        Segment A–B: 2 Gleise              Segment B–C: 1 Gleis
  [A]  [1  2  4] ═════ [1  2  4]  [B]  [1  2  4] ═══ [1  2  4]  [C]
          2 aktiv          2 aktiv          1 aktiv        1 aktiv
```

Beide Button-Gruppen eines Segments bearbeiten dieselbe Resource. Bei **belegten** Segmenten liegen sie auf der tatsächlich gezeichneten Spur und bleiben horizontal bzw. vertikal ausgerichtet – **nicht schräg gedreht**. Bei **zuglosen** Segmenten folgen sie dagegen gedreht der Segmentlinie. Buttons liegen im Vordergrund, verdecken weder Nodes noch einander und sind in Hell-/Dunkelmodus, bei Hover und Selektion lesbar. Die konkrete Darstellung ist in den [Anforderungen D1–D6](./corridor-editor.md#d-anzeige-und-bedienung) festgelegt.

Eine Änderung von 2 auf 1 Gleis kann bei B eine Gruppengrenze erzeugen, ändert aber weder die Zugläufe noch deren fachliche Transitionen. Der Nutzer bearbeitet die Infrastruktur, nicht automatisch den Fahrplan.

### D. Umhängen, Entfernen und Abbrechen

```text
  Endgriff:      [A] ═══ Segment ═══ [B]     →    [A] ═══ Segment ═══ [C]
  Interner Griff: [A] ═══ [B] ═══ [C]         →    beide angrenzenden Segmente
                                                    werden gemeinsam bearbeitet
```

Ein Endgriff betrifft nur sein Segment; der interne Griff betrifft beide angrenzenden Segmente. Vorschau und gültiges Ziel müssen erkennbar sein. Ungültige Ziele und das Zusammenführen verschiedener Gleiszahlen werden **vor** einer Datenänderung sichtbar zurückgewiesen. Falls Sections nicht erhalten bleiben können, ist die ausdrücklich spezifizierte Bestätigung erforderlich. Abbrechen oder ein abgewiesener Vorgang hinterlässt keine Teiländerung; Undo stellt eine abgeschlossene Aktion samt Geometrie, Sections und Ressourcen wieder her.

## 6. Grenzfälle für ein natürliches Verhalten

| Situation                                                | Erwartung / Prüfung                                                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Gegenrichtung oder vertauschte Endpunkte                 | Punkte in der richtigen Reihenfolge durchlaufen; Zugehörigkeit, Anschlussseiten und Linienverlauf bleiben konsistent.                   |
| Mehrere Züge, dichte Ports, benachbarte DrawNodes        | Ein-/Ausgänge stabil sortieren; keine willkürlichen Sprünge oder unnötigen Kreuzungen. Andere Ports am echten Node nicht überschreiben. |
| Segment ohne Zug                                         | Corridor und manuell definierte Geometrie bleiben sichtbar und bearbeitbar; es wird kein künstlicher Zug erzeugt.                       |
| Letzter DrawNode entfernt                                | Normale Routergeometrie für das Segment verwenden; keine zusätzliche fachliche Section bleibt zurück.                                   |
| Verzweigung, Zuganfang/-ende, unterschiedliche Gleiszahl | Gruppen jeweils korrekt trennen; gemeinsamer Node und die fachlichen Züge bleiben bestehen.                                             |
| Kurzes oder dicht belegtes Segment                       | Knoten und Buttons dürfen sich nicht verdecken; eine notwendige Ersatzposition bleibt dem richtigen Segment zuordenbar.                 |
| Zoom, Filter, Read-only und Export                       | Lesbarkeit und Zuordnung erhalten; Filter respektieren, Änderungen im Read-only-Modus sperren und Export vollständig rendern.           |
| Escape / Undo / Save-Load                                | Auswahl bzw. Bearbeitung gemäss Editorzustand behandeln; nach Undo und erneutem Laden sind Geometrie und Zuordnungen konsistent.        |

## 7. Beziehung zu Issue #1147

[#1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) enthält zusätzliche Ideen für DrawNodes und Section-Interaktionen. Deren individuelle Geometrie und Lebensdauer stimmen nicht überall mit dem gemeinsamen Segmentansatz überein. Vor einer Umsetzung sind die Abweichungen anhand der [#1147-Matrix](./corridor-editor-implementation.md#5-konkrete-überarbeitung-von-1147) zu entscheiden; insbesondere wird hier keine parallele zweite Geometriequelle vorausgesetzt.
