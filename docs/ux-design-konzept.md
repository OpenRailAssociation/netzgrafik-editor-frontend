# UX- und Interaktionskonzept

> **Stand:** 21. Dezember 2026 · Korridor-Prototyp im aktuellen Branch. Dieses Dokument erklärt
> vorhandene Interaktionen und kennzeichnet offene Ziele ausdrücklich. Es ist weder eine
> Produktionsfreigabe noch ein Nachweis durch echte Nutzertests.
>
> [Alle Interaktionen](./interaktionen.md) · [Datenmodell](./corridor-editor-data-model.md) ·
> [Routing und Details](./corridor-editor-routing-ux.md) · [Anforderungen](./corridor-editor.md)

## 1. Ziel und Leitideen

Menschen sollen eine Netzgrafik **lesen, Züge bearbeiten und gemeinsame Streckenformen ändern**
können, ohne eine Zeichenänderung mit einer Änderung des betrieblichen Fahrwegs zu verwechseln.
Der gewohnte Netzgrafik-Editor bleibt Ausgangspunkt; der Korridormodus ergänzt ihn.

1. **Die Grafik steht im Vordergrund:** Zuglinien, Namen und Knoten bleiben wichtiger als
   Hilfselemente. Kontextaktionen erscheinen dort, wo sie gebraucht werden.
2. **Direkt handeln:** Knoten, Linien und gemeinsame Bänder werden möglichst unmittelbar
   angefasst; die Geometrie folgt der Geste.
3. **Wirkung verstehen:** Auswahl, Gleiszahl-Scope und Löschfolgen müssen erkennbar sein.
   Eine Gleiszahl ist eine Infrastrukturannahme, keine Kapazitätsberechnung.
4. **Fachliches schützen:** Ein Formpunkt ist kein Bahnhof, keine Weiche und kein Halt.
   Eine andere betriebliche Strecke muss über reale modellierte Knoten definiert werden.
5. **Korridormodell erhalten:** Direkte `CorridorSegments` bleiben die gespeicherte Grundlage;
   ein Korridor ist eine daraus abgeleitete Gruppe, keine zweite Geometriequelle.
6. **Bedienung absichern:** Tastatur, Abbruch und Rückgängig gehören zur Interaktion;
   Barrierefreiheit und echte Nutzung müssen über gezielte Tests hinaus geprüft werden.

Die reduzierte Bildsprache orientiert sich am
[Adobe-XD-Entwurf von Tim Schoch](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/):
klare Hierarchie, Weissraum und direkte Gesten. Sie ist eine Gestaltungsreferenz, keine
Freigabe der aktuellen Implementierung.

## 2. Die drei wichtigsten Objekte

| Objekt                   | Was es bedeutet                                                                                      | Typische Aktion                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Realer Knoten**        | Betrieblicher Punkt, z. B. Bahnhof oder Abzweig; Züge können dort halten oder durchfahren.           | Verschieben, Daten bearbeiten oder als expliziten Fahrwegpunkt nutzen.                    |
| **Korridorsegment**      | Direkte Verbindung zweier realer Knoten. Es besitzt Geometrie und eine eigene Gleiszahl-Ressource.   | Gemeinsame Form oder Gleiszahl dieses Segments bearbeiten.                                |
| **Formpunkt / DrawNode** | Virtueller Punkt innerhalb eines Segments; er formt zugeordnete Zuglinien, erzeugt aber keinen Halt. | Punkt verschieben, Zug-Pins lösen/zuordnen oder bewusst in einen realen Knoten umwandeln. |

Ein **Korridor** fasst passende zusammenhängende Segmente für Darstellung und Bedienung zusammen.
Abzweige, Zuganfänge/-enden und unterschiedliche Gleiszahlen begrenzen die Gruppe. Sie wird aus
den Segmenten abgeleitet und kann sich nach einer Gleiszahländerung neu bilden.

## 3. Interaktionen anhand des Editors

Die folgenden Abbildungen basieren auf echten Screenshots der isolierten Demo dieses Branches.
Türkise Nummern und Legenden wurden **nachträglich für dieses Dokument ergänzt**; sie sind keine
Bedienelemente im Editor. Die Originalansichten und weitere Gesten stehen in der
[Interaktionsübersicht](./interaktionen.md). Die Demo ist englisch; der Editor bietet auch Deutsch
und Französisch.

### Realen Knoten verwenden

![Annotierter Demo-Screenshot: Knoten Olten, Verschiebegriff und Bearbeitungsstift](interactions-images/ux-konzept-knoten.png)

Der Knoten ist Teil des betrieblichen Modells. Ziehen bewegt ihn und passt angeschlossene Linien
an. Stift oder Doppelklick öffnet seine Daten. Das Löschen eines realen Knotens kann auch
angeschlossene Zugabschnitte betreffen; das ist nicht dasselbe wie einen Formpunkt zu entfernen.

### Gemeinsame Form bearbeiten

![Annotierter Demo-Screenshot: gemeinsamer Formpunkt mit Zug-Pins und Umwandlungsaktion](interactions-images/ux-konzept-formpunkt.png)

1. Im Korridormodus das Band ziehen oder doppelklicken, um einen Formpunkt zu erstellen.
2. Die Fläche bzw. den Verschiebegriff ziehen. Zugeordnete Zuglinien folgen; beim Loslassen
   rastet der Punkt ins Raster ein.
3. Einen sichtbaren Zug-Pin ziehen, um die Zuordnung zu lösen oder einen anderen Formpunkt
   desselben Segments zu verwenden. Der Zug bleibt ein eigener Zug.
4. Nur die separate Umwandlungsaktion erzeugt einen realen Knoten und teilt die betroffenen
   betrieblichen Abschnitte entsprechend auf.

Ein Punkt kann auch über `Enter` ausgewählt und mit Pfeiltasten oder den Richtungsknöpfen
verschoben werden. Die komplette Gestenübersicht einschliesslich Abbruch und Löschen steht unter
[DrawNodes](./interaktionen.md#drawnodes-virtuelle-geometriepunkte).

### Gleiszahl: Segment oder Korridor

![Annotierter Demo-Screenshot: Scope-Schalter, Gleiszahl und gewähltes Korridorband](interactions-images/ux-konzept-korridor.png)

Die Demo zeigt hier einen Korridor aus **einem** Segment. Bei mehreren Segmenten bedeutet die
Auswahl:

![Schema: ein Segment gegenüber allen Segmenten eines Korridors](interactions-images/segment-oder-korridor.svg)

```text
A ── B ── C     Segment:  nur A–B
                Korridor: A–B und B–C, sofern beide zur gleichen Gruppe gehören
```

Ohne Korridorauswahl ist zunächst das einzelne Segment betroffen; bei ausgewähltem Korridor
standardmässig die gesamte Gruppe. Der Kontextschalter kann für die nächste Änderung umgestellt
werden. Ein Häkchen kennzeichnet die aktive Option zusätzlich zur Farbe. Bei Segment-Scope treten
die übrigen Segmente des ausgewählten Korridors zurück. Die temporäre Wahl endet, wenn das
Control weder Hover noch Tastaturfokus hat, oder nach einer tatsächlichen Änderung.

Die Auswahl verändert nur die Gleiszahl der betroffenen Segmentressourcen. Züge, Halte und ihre
betrieblichen Wege bleiben unverändert. Mehrsegment-Wirkung und Gruppierung sind in fokussierten
Tests abgedeckt; das gezeigte Foto ist kein Mehrsegment-Nachweis.

## 4. Zustände und Rückmeldungen

| Situation                                    | Aktuelles Verhalten                                                                                                                                      |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ruhe                                         | Dezente Bänder in themenabhängigen Farben zeigen Gleiszahlen; die Zuglinien liegen darüber.                                                              |
| Hover                                        | Das vorhandene Bandblau bzw. die jeweilige Theme-Farbe wird verstärkt. Beim Formpunkt erscheinen Kontextaktionen und sichtbare Zug-Pins.                 |
| Auswahl                                      | Die Edit-Farbe kennzeichnet den ausgewählten Korridor bzw. Punkt. Die Gleiszahl-Scope-Wahl zeigt Option und betroffenen Bereich.                         |
| Ziehen                                       | Die Form wird als Vorschau geändert; nach Loslassen wird ausgerichtet. Andere Segmente und Züge treten während der Punktbearbeitung zurück.              |
| Löschen mit betroffenen ausgefilterten Zügen | Ein Dialog nennt die betroffenen Züge und erlaubt Bestätigen oder Abbrechen. Es werden keine Züge oder Halte gelöscht.                                   |
| Abbruch und Rückgängig                       | `Escape` hebt eine Punktauswahl auf. Abbrechen im Bestätigungsdialog erhält den Punkt; `Ctrl+Z` macht unterstützte abgeschlossene Änderungen rückgängig. |

Ein Zugfilter blendet Formpunkte nicht automatisch aus. Verschieben oder Löschen betrifft auch
zugeordnete ausgefilterte Züge. Der zugängliche Name zählt betroffene Züge; ein sichtbarer
Mengentext vor dem Verschieben fehlt derzeit. Der separate DrawNode-Filter und «nur Korridore»
blenden Punkte aus, ohne den Zugweg zu ändern.

## 5. Bedienbarkeit und Grenzen

| Thema            | Vorhanden / geprüft                                                                                                       | Offen                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Tastatur         | Punktauswahl, Verschieben per Pfeiltaste und Richtungsknopf; wiederholtes Enter/Leertaste behält den Fokus auf dem Knopf. | Vollständige Kernaufgaben ohne Maus und Drag systematisch durchgehen.                |
| Screenreader     | Formpunkt und Scope besitzen zugängliche Namen/Zustände; die Löschaktionen sind unterschiedlich benannt.                  | Mit realen Screenreadern und Nutzenden prüfen; kein WCAG-Nachweis.                   |
| Filtervertrauen  | Anzahl betroffener und gefilterter Züge im Löschdialog und im zugänglichen Punktnamen.                                    | Vor dem Verschieben fehlt eine gleichwertige sichtbare Information für Mausnutzende. |
| Visuelles Design | Helle und dunkle Themes und unterschiedliche Track-Farben; Auswahl und Hover werden getrennt dargestellt.                 | Kontraste, Zoom, dichte Netze, Überlappungen und Touch-Ziele messen bzw. prüfen.     |
| Sicherheit       | Belegte Korridore lassen sich hier nicht löschen oder durch Griffe umhängen.                                              | Repräsentative Netze, Fehlerpfade, Undo und Export breiter prüfen.                   |

## 6. Validierung und nächste Schritte

- Ein **simulierter Experten-Walkthrough** mit Demo-Daten umfasste Hover/Auswahl, Scope,
  wiederholtes Tastaturverschieben und das Abbrechen einer Löschung mit gefilterten Zügen.
  Es waren keine echten Testpersonen beteiligt.
- Fokussierte automatisierte Tests decken unter anderem Editorinteraktionen, Routing, Filter,
  Themes und den zugänglichen Namen der Dialogaktionen ab. Sie ersetzen keine vollständige
  Regression oder Exportprüfung.
- Als Nächstes: sichtbare, nicht störende Information über ausgefilterte Züge beim Verschieben
  gestalten; mit Fachpersonen und Screenreadern prüfen; dichte Netze in Hell/Dunkel und bei
  verschiedenen Zoomstufen kontrollieren.

Der aktuelle Stand und die offenen Arbeiten sind in [Anforderungen](./corridor-editor.md),
[Datenmodell](./corridor-editor-data-model.md) und [Implementierung](./corridor-editor-implementation.md)
vertieft; die [Interaktionsübersicht](./interaktionen.md) ist die Anleitung für einzelne Gesten.
