# Korridoreditor: Entwicklung und Diskussion

Diese Zusammenfassung dokumentiert die Entwicklung des POC und der
Datenmodell-Diskussion zu [Issue #1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147).
Sie ist kein wortgetreues Protokoll und keine Entscheidung aller
Issue-Beteiligten. Frühere Ideen in diesem Dokument beschreiben nicht
zwangsläufig den heutigen Stand. Das aktuelle Modell steht im
[Datenmodell](./corridor-editor-data-model.md).

## 1. Ausgangspunkt: Zeichnung und betriebliche Strecke

Ausgehend von #1147 und den diskutierten Entwürfen entstand die Idee eines
Korridoreditors: Züge werden zunächst wie gewohnt erstellt und geroutet;
anschliessend lässt sich ihre Darstellung über eine Korridorgeometrie gestalten.
Ein DrawNode ist ein rein visueller Formpunkt, kein Bahnhof, keine Weiche,
kein Halt und kein Fahrplanereignis. Eine tatsächliche betriebliche
Verzweigung benötigt einen echten Knoten.

Zunächst stand eine gemeinsame Geometrie für alle Züge eines Korridors im
Vordergrund. Der bestehende Router und die Trennung zwischen betrieblicher
Strecke und Darstellung sollten erhalten bleiben.

## 2. Segment statt gespeicherter Korridorgruppe

Die Diskussion präzisierte das CorridorSegment als direkte Verbindung zweier
echter Knoten. Zwischen demselben ungeordneten Knotenpaar gibt es höchstens ein
Segment; ein anderer betrieblicher Weg benötigt echte Zwischenknoten.
Netze und Zyklen mit unterschiedlichen direkten Kanten bleiben möglich.

Mehrere Segmente können zur Darstellung zu einem Korridor gruppiert werden.
Die Gruppe wird aus dem Segmentgraphen und weiteren Eigenschaften abgeleitet,
anstatt als zweites persistiertes Modell gespeichert zu werden. Ein Zugstart
oder -ende kann eine Gruppe trennen; ein Halt mit Weiterfahrt allein nicht.
Gleiszahlen werden segmentweise bearbeitet.

## 3. Gemeinsame und individuelle Formen

Im weiteren Verlauf wurde die anfängliche Vorstellung einer einzigen
gemeinsamen Punktfolge präzisiert: TrainrunSections auf demselben Segment
dürfen unterschiedliche visuelle Wege haben und Punkte gemeinsam verwenden.
Auch die Reihenfolge gemeinsamer Punkte darf sich zwischen den Wegen
unterscheiden. Das ändert jedoch nicht ihre betriebliche Strecke.

DrawNodes verhalten sich beim Routing wie virtuelle Knoten mit seitlichen
Anschlüssen. Diese Anschlüsse und ihre Reihenfolge dienen nur der Darstellung;
sie werden nicht zu gespeicherten betrieblichen Ports oder Halten.

## 4. Frühere Zuordnungs- und Lebensdauerideen

Ein früheres Modell ordnete TrainrunSections direkt Punkten zu und diskutierte
unter anderem `shared`, `trainrunSectionIds`, `retainWhenEmpty` und `manual`.
Dabei ging es um gemeinsame oder individuelle Punkte, die Auswirkung auf
gefilterte Züge und den Erhalt geplanter Geometrie ohne Züge.

Die Regeln wurden später vereinfacht: Die früheren Felder sind keine zweite
persistierte Quelle im aktuellen Modell. Alte Daten werden beim Einlesen
migriert; intern können für Routing und Bearbeitung abgeleitete Zuordnungen
weiterhin verwendet werden.

## 5. Explizite visuelle Pfade

Anstelle von Punkt-Flags wurden geordnete Referenzen vorgeschlagen:

- `drawNodes` enthält Punkte mit stabilen, segmentlokalen IDs.
- `visualPath` ist der gemeinsame Pfad für Sections ohne eigenen Eintrag;
  `null` bedeutet keinen gemeinsamen Pfad.
- `visualTrainrunSectionPaths` enthält individuelle Pfade mit
  `trainrunSectionId`. Ein explizit leerer Pfad überschreibt den gemeinsamen
  Pfad und verwendet keine DrawNodes.
- Mehrere Pfade können innerhalb desselben Segments denselben Punkt
  referenzieren. Sein Verschieben wirkt auf alle referenzierenden Pfade,
  auch bei ausgefilterten Zügen.

Zwischenzeitlich hiessen die individuellen Felder `visualSectionPaths` und
`sectionId`. Diese älteren Namen werden beim Laden berücksichtigt; gespeichert
werden die ausgeschriebenen Namen.

## 6. Gruppierung und Lebensdauer

Die visuelle Geometrie wurde unter `visualElements` innerhalb des
CorridorSegments gruppiert. Sie bleibt fachlich von der betrieblichen
Topologie und dem Fahrplan getrennt. Nur `topology.corridorSegments` wird
persistiert; fehlende Segmente für bestehende TrainrunSections werden bei
Bedarf automatisch erzeugt und gespeichert.

`keepWhenUnused` gilt für das Segment, nicht für einzelne DrawNodes. Es kann
ein geplantes Segment ohne Züge erhalten. Ein DrawNode bleibt, solange ein
gemeinsamer oder individueller Pfad ihn referenziert; unreferenzierte Punkte
werden entfernt. Ein individueller Pfad wird entfernt, wenn seine
TrainrunSection das Segment nicht mehr verwendet.

## 7. Templates und offene Diskussion

Ein behaltenes Segment mit gemeinsamem Pfad kann geplante Geometrie ohne Züge
beschreiben; neu hinzukommende Sections ohne Override folgen diesem Pfad.
Dies ist eine Grundlage für eine mögliche spätere Wiederverwendung von
Layouts über Fahrplanvarianten hinweg. Eine eigenständige Template- oder
Variantenverwaltung und deren Synchronisierung sind damit nicht implementiert.
DrawNodes gehören stets ihrem jeweiligen Segment und werden nicht zwischen
Segmenten geteilt.

Der POC und dieses Modell sind ein Vorschlag zur Diskussion, keine behauptete
Team-Einigung und keine vollständige Umsetzung aller Kriterien von #1147.
Abweichungen und offene Prüfungen sind in der
[Issue-Bewertung](./corridor-editor-issue-1147-analysis.md) festgehalten.
