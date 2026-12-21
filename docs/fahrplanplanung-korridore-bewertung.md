# Fahrplanplanung: Korridore, Streckengrafik und Erweiterbarkeit

## 1. Ziel und Einordnung

Der Netzgrafik-Editor unterstützt Menschen beim Entwerfen und Analysieren von Taktfahrplänen. Laut [README](../README.md) soll man mit einer groben Skizze beginnen und bei Bedarf detaillieren können. Die [Roadmap](../ROADMAP.md) nennt unter anderem den späteren Vergleich von Varianten und Infrastruktur. Der Editor ist nicht ausschliesslich für die Eisenbahn gedacht; dieses Dokument betrachtet bewusst die **langfristige Eisenbahn-Fahrplanplanung**.

Die hier beschriebene Richtung ist eine Bewertung und ein Vorschlag, kein bereits freigegebenes Produktkonzept. Der Korridorbranch ist ein Prototyp. Variantenvergleich und die hier vorgeschlagenen Verbindungen zur Gleisschätzung sind noch nicht umgesetzt.

### Der Planer denkt in Zügen

1. Der Planer wählt die für seine Fragestellung wichtigen Knoten: etwa Bahnhöfe, Haltepunkte oder Abzweigungen.
2. Er entwickelt Zugläufe mit Takt, Halten, Fahrzeiten und Anschlüssen.
3. Der Editor leitet daraus gemeinsame Streckenabschnitte ab. Bei Bedarf kann der Planer auch Strecken ohne Züge ergänzen und Eigenschaften festlegen.
4. Ansichten und Analysen helfen, das Angebot und dessen Infrastrukturbedarf zu verstehen.

Ein detailliertes Infrastrukturregister ist dafür **keine Voraussetzung**. Eine abgeleitete Strecke ist aber auch kein Nachweis, dass eine reale Strecke oder ihre Eigenschaften geprüft wurden. Der Planer bestimmt den Detaillierungsgrad.

## 2. Zuständigkeiten statt möglichst vieler Funktionen

| Bereich                              | Verantwortung                                                                                                            | Nicht seine alleinige Aufgabe                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| **Fahrplan**                         | Züge, Laufwege zwischen modellierten Knoten, Takt, Zeiten, Halte und Anschlüsse planen.                                  | Reale Infrastruktur aus einer Zeichnung beweisen.                |
| **Abgeleitete Strecken / Korridore** | Gemeinsame Abschnitte aus dem Fahrplan sichtbar machen; Darstellung und optionale Streckenannahmen gemeinsam bearbeiten. | Unbemerkt Zugläufe löschen oder umhängen.                        |
| **Streckengrafik**                   | Fahrten entlang einer gewählten Knoten- und Streckenfolge zeitlich darstellen.                                           | Eine geografisch genaue Infrastrukturkarte ersetzen.             |
| **Analyse**                          | Mit dokumentierten Annahmen z. B. Gleisbedarf und Belegungen schätzen.                                                   | Eine Schätzung als vollständigen Machbarkeitsnachweis ausgeben.  |
| **Variantenvergleich – später**      | Unterschiede zwischen definierten Planungsständen verständlich machen.                                                   | Aus rein grafischen Änderungen Infrastrukturänderungen ableiten. |

Die Bereiche können dieselben Daten nutzen. Ihre fachlichen Aussagen bleiben trotzdem unterscheidbar: Eine Änderung der **Zeichenlinie** ist nicht automatisch ein anderer **Fahrweg** und schon gar nicht automatisch ein **Infrastrukturausbau**.

## 3. Was der Korridorbranch bereits beiträgt

Im [Datenmodell des POC](./corridor-editor-data-model.md) wird für ein direktes Knotenpaar ein gemeinsames Segment verwendet. Jede TrainrunSection folgt den ihr zugeordneten Zeichenpunkten; bei umgekehrter Richtung wird die Punktfolge entsprechend umgekehrt durchlaufen. Manuell angelegte oder bearbeitete Segmente können ohne Züge bestehen.

| Eigenschaft                          | Bewertung für die Planung                                                                                        | Grenze                                                                                                                                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strecken aus Zugabschnitten ableiten | **Stark:** Der gewohnte Arbeitsablauf beginnt beim Angebot.                                                      | Abgeleitet wird nur, was durch die modellierten Knoten und Zugabschnitte unterscheidbar ist.                                                                                             |
| Gemeinsame Geometrie mehrerer Züge   | **Stark:** Eine Strecke einmal formen statt jede Zuglinie einzeln.                                               | Individuelle Punkt-Teilmengen sind möglich, aber keine unabhängig geordneten Punktfolgen oder parallelen direkten Segmente desselben Knotenpaars.                                        |
| DrawNodes am Segment                 | **Stark:** Gemeinsame Zeichenpunkte benötigen keine zusätzlichen Referenzen in jeder TrainrunSection.            | Es sind virtuelle Geometriepunkte, keine Halte oder Abzweigungen.                                                                                                                        |
| Manuelle Strecke ohne Zug            | **Sinnvoll:** Eine geplante Verbindung kann optional vor dem Angebot gezeichnet werden.                          | Ihre Bedeutung und Eigenschaften sind Planungsannahmen, keine automatisch verifizierten Bestandsdaten.                                                                                   |
| Gleisanzahl                          | **Nützlicher Anfang:** Eine grobe Annahme je Segment kann eingegeben werden.                                     | Erlaubt sind `1`, `2`, `4`; fehlt die Resource-Referenz, wird eine mit `2` erzeugt. Eine explizit referenzierte Resource ohne Gleiszahl ist ein Fehler. Gleisanzahl ist nicht Kapazität. |
| Gruppierung                          | **Passend:** Gruppen werden aus Segmenten, Zugenden und Gleiszahlen abgeleitet und unterstützen die Darstellung. | Eine neue Gruppengrenze bedeutet für sich genommen keinen Infrastrukturumbau.                                                                                                            |

Die Gleiszahl kann für ein einzelnes Segment oder den aktuell abgeleiteten Korridor geändert
werden. Ohne Korridorauswahl ist zunächst das Segment betroffen, mit Auswahl der ganze Korridor;
der Scope-Schalter erlaubt für die nächste Änderung eine andere Wahl. Die
[Interaktionsübersicht](./interaktionen.md#korridore) zeigt den Unterschied und die tatsächliche
Bedienung. Die Zuordnung verändert keine betrieblichen Zugwege.

Beispiel: Zeichnet der Planer `A–B–C`, kann der Editor die Abschnitte `A–B` und `B–C` ableiten. Ist ein Abzweiger für die Fragestellung wichtig, kann er als Knoten eingefügt werden. Gibt es dagegen zwei reale, aber im Modell nicht unterschiedene Wege von A nach B, kann der Editor sie nicht allein aus einer gemeinsamen Verbindung erraten. Individuell abweichende Zeichenlinien ändern den fachlichen Fahrweg nicht und können ohne entsprechende reale Knoten einen falschen Eindruck verschiedener Fahrwege erwecken.

## 4. Bearbeiten, löschen und umhängen

Die vorgeschlagene Regel lautet: **Züge bestimmen die abgeleiteten Strecken; eine reine Korridorbearbeitung ändert nicht automatisch Zugläufe.**

| Aktion                                           | Zuständigkeit / Richtung                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| DrawNode hinzufügen, verschieben oder löschen    | Gemeinsame Darstellung im Korridormodus bearbeiten; keine zusätzlichen betrieblichen Halte oder Sections erzeugen.                              |
| Leeren Korridor löschen                          | Möglich, wenn kein Zugabschnitt eines seiner Segmente verwendet.                                                                                |
| Korridor mit Zügen löschen                       | Blockiert, auch wenn nur ein Teil einer ausgewählten Gruppe Züge enthält. Die Züge werden nicht gelöscht; ein Hinweis erklärt dies.             |
| Korridorende oder inneren Korridorpunkt umhängen | Für leere Korridore über Pins und Sechseck möglich. Belegte Ausgangs- oder Zielstrecken werden geschützt; Zugabschnitte werden nicht verändert. |
| Zuglauf fachlich ändern                          | Eine ausdrückliche Fahrplanaktion. Die abgeleiteten Strecken folgen den geänderten Zugabschnitten.                                              |
| Realen Betriebspunkt einfügen                    | Bewusste topologische Bearbeitung; sie kann betroffene Zugabschnitte aufteilen und ist von einem rein visuellen DrawNode zu unterscheiden.      |

### Umhängen ist eine mögliche spätere Funktion

Leere Korridore können mit Pins und Sechseck umgehängt werden. So lässt sich eine Topologie als Vorlage zeichnen und bearbeiten, bevor Züge darauf fahren. Die Vorlage kann zusammen mit ihren Knoten gespeichert und über vorhandene Kopier- und Projektfunktionen weitergegeben werden; die jeweiligen Datenflüsse müssen zuverlässig erhalten bleiben.

Führt das Umhängen auf eine bereits vorhandene Verbindung, wird es mit einem Hinweis abgelehnt. So gehen weder Zeichenpunkte noch Eigenschaften eines der beiden Korridore durch ein stilles Zusammenführen verloren.

Das Umhängen **belegter** Korridore ist nicht grundsätzlich eine schlechte Idee: Es könnte dem Planer helfen, mehrere Zugläufe gemeinsam auf eine andere Verbindung zu legen. Der vorhandene Implementierungsansatz für solche Zugänderungen bleibt vorläufig nicht über die Korridoransicht zugänglich. Er ist noch keine freigegebene Funktion.

Vor einer späteren Aktivierung sollte die Funktion als **explizite Fahrplanaktion** gestaltet werden: betroffene Züge und Knoten vorher zeigen, Auswirkungen auf Halte und Anschlüsse erklären, bestätigen lassen und als eine atomare Änderung rückgängig machen können. Auch abgebrochene oder ungültige Aktionen dürfen keine Teiländerungen hinterlassen. Ob und in welchem Modus das sinnvoll ist, bleibt eine Produktentscheidung.

## 5. Bezug zu #1147

[#1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147) untersucht virtuelle DrawNodes, um Zuglinien ohne zusätzlichen betrieblichen Halt zu gestalten. Die Kommentare sind Entwürfe: Ein Beispiel führt separate `drawNodes[]` auf und skizziert mögliche `intermediateDrawNodes[]`-Referenzen in TrainrunSections. Der Kommentar fragt selbst, ob diese Referenzen nötig sind. Die vollständigen DrawNodes werden in diesem Beispiel nicht in die Section eingebettet.

| Frage                              | #1147 und Kommentar                                                                                             | Einordnung für diesen Ansatz                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Gestalten einzelner Zuglinien      | Einzelne Section-Interaktionen und Kandidaten stehen im Vordergrund.                                            | Für individuelle Linienführung nützlich; gemeinsame Streckenbearbeitung müsste ausdrücklich abgestimmt werden.                |
| Gemeinsame Strecke formen          | Gruppierung wird thematisiert.                                                                                  | Der Korridorbranch behandelt gemeinsame Geometrie als Ausgangspunkt.                                                          |
| Referenzen auf Elbows in Sections  | Als Möglichkeit skizziert, nicht abschliessend entschieden.                                                     | Im POC enthalten Segment und einzelne DrawNodes die jeweiligen Section-Zuordnungen.                                           |
| Unterschiedliche individuelle Wege | Individuelle Referenzlisten könnten unterschiedliche Punktfolgen darstellen, wenn ihre Semantik definiert wird. | Visuell sind unterschiedliche Punkt-Teilmengen möglich, nicht aber unabhängig geordnete Folgen oder fachlich andere Fahrwege. |
| DrawNodes ohne Züge                | Das Issue bindet ihre Lebensdauer an Zugnutzung.                                                                | Manuell ergänzte Streckengeometrie darf nach der hier vorgeschlagenen Richtung ohne Zug bestehen.                             |

Das ist **keine Aussage, dass #1147 falsch ist**. Der Issue-Ansatz kann für individuelle Linienbearbeitung vorteilhaft sein. Für den angebotsorientierten, gemeinsam bearbeiteten Streckenansatz passt die Segmentzuordnung besser. Bedienideen wie Kandidaten und Auswahlzustände bleiben relevant; sie müssen klären, ob eine Geste einen Zug oder alle Züge einer Strecke betrifft. Details: [neutrale Issue-Analyse](./corridor-editor-issue-1147-analysis.md).

## 6. Streckengrafik und Refactoring #1379

Die [Streckengrafik](../documentation/Graphic_Timetable.md) zeigt Fahrten entlang einer gewählten Folge von Knoten als Zeit-Weg-Diagramm. Ihre Wegachse verwendet mangels genauer Entfernungen Darstellungsheuristiken. Ihre bestehenden Gleisbedarfsschätzungen sind Näherungen unter Annahmen.

[#1379](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/pull/1379) schlägt vor, die Schätzung für Strecken und Knoten in einem gemeinsamen `InfrastructureEstimatorService` von der Darstellung zu trennen. Im geprüften PR-Stand `05765e1f` nimmt der [Schätzer](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/blob/05765e1f771884141ef34ec47b50d7ba059c136d/src/app/services/infrastructure/infrastructure-estimator.service.ts) für einen Streckenabschnitt dessen Knoten und TrainrunSections entgegen und liefert ein normiertes Profil des geschätzten Gleisbedarfs. Die Knotenschätzung liefert geschätzte Belegungen und Gleiszuordnungen. Der PR ist ein eigenständiger Vorschlag; Variantenvergleich und Korridorintegration sind nicht dadurch bereits implementiert.

**Warum das zusammenpasst:** Der Korridor liefert einen betrachteten Abschnitt und zugeordnete Zugabschnitte; ein Schätzer kann daraus einen Bedarf ableiten. Später könnte die Streckengrafik für eine ausgewählte Streckenfolge geöffnet und eine eingegebene Gleisanzahl einem geschätzten Bedarf gegenübergestellt werden.

**Was noch zu klären ist:** gemeinsame Definition des betrachteten Abschnitts und seiner Richtung, Auswahl aller relevanten oder nur sichtbarer Züge, Umgang mit unbekannten Gleiszahlen, Annahmen zu Takt und Zugfolge sowie die Bedeutung des normierten Bedarfsprofils. Zeichenlänge ist keine reale Distanz. Ein gemeinsamer Integrationstest beider Branches wurde nicht durchgeführt.

## 7. Späterer Variantenvergleich

Projekte, Varianten und Versionen werden bereits in der [Projektdokumentation](../documentation/CREATE_PROJECT.md) beschrieben. Ein fachlicher Vergleich von Varianten ist laut [Roadmap](../ROADMAP.md) geplant, hier aber **nicht vorhanden**.

Beispiel einer späteren Fragestellung:

|                      | Variante A                          | Variante B                          |
| -------------------- | ----------------------------------- | ----------------------------------- |
| Angebot              | Stundentakt                         | Halbstundentakt                     |
| Infrastrukturannahme | ein Gleis                           | zwei Gleise                         |
| Analyse              | geschätzter Bedarf unter Annahmen A | geschätzter Bedarf unter Annahmen B |

Für einen aussagekräftigen Vergleich müssen später zumindest fachliche Änderungen von Zeichenänderungen, Annahmen von unbekannten Angaben und entsprechende Strecken zwischen Varianten unterscheidbar sein. Ein Segment wird im POC über sein ungeordnetes Knotenpaar erkannt und hat keine eigene persistente Segment-ID. Beim Teilen, Umhängen oder Zusammenführen kann die Zuordnung zwischen Planungsständen deshalb zusätzliche Regeln oder Identität benötigen. Welche Lösung nötig ist, ist noch offen; sie muss nicht vor jeder einfachen Netzgrafik eingeführt werden.

## 8. Empfehlung und offene Arbeiten

**Empfehlung:** Den Korridoransatz als angebotsorientierte, optional ergänzbare Streckensicht weiterverfolgen. Er passt zum schrittweisen Arbeiten des Editors und ergänzt #1147 sowie die Richtung von #1379. Er ist noch kein Beweis für reale Infrastruktur oder betriebliche Machbarkeit.

Vor einer Freigabe sind insbesondere zu prüfen:

1. **Sicherheit der Bearbeitung:** Leere Korridore bleiben zeichnbar, löschbar und umhängbar; belegte Ausgangs- und Zielstrecken sind geschützt und Züge werden dadurch nicht verändert.
2. **Verlässlichkeit:** Bestehende Risiken bei Undo, Knotenbewegung, Kopieren und DTO-Synchronisierung nachstellen und beheben; Tests und visuelle Prüfung nicht durch den POC-Status ersetzen.
3. **Aussagekraft:** Fehlende oder übernommene Gleiswerte als solche erkennen; Gleisanzahl, Analyseergebnis und betriebliche Kapazität nicht gleichsetzen.
4. **Erweiterbarkeit:** Eine gemeinsame Bedeutung für Knotenfolge, Richtung und Abschnittszuordnung vereinbaren, bevor Streckengrafik, Schätzung und Variantenvergleich gekoppelt werden.
5. **Einfachheit:** Erweiterungen nur dort verlangen, wo sie dem Planer bei seiner Fragestellung helfen. Die einfache Fahrplanskizze muss ohne detaillierte Infrastruktur möglich bleiben.
