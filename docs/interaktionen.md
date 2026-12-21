# Interaktionen im Netzgrafik-Editor

Die eigenen schematischen Bilder sind an die ruhige Bildsprache von
[Tim Schochs XD-Entwurf](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/)
angelehnt, aber keine Originalbilder und keine pixelgenaue Darstellung des Editors. Sie zeigen keine
echten Fahrplandaten; Türkis kennzeichnet die jeweilige Handlung bzw. deren Wirkungsbereich. Nummern
im Bild entsprechen den Tabellenzeilen. Die anschliessenden **Editorbeispiele** sind echte
Screenshots der isolierten englischen Demo vom 21. Dezember 2026; pro Bereich zeigen sie einen
repräsentativen Zustand, nicht jede einzelne Geste. **Ziehen** bedeutet: linke Maustaste gedrückt halten, bewegen und am Ziel loslassen.
Änderungen setzen eine beschreibbare Variante voraus. Tastenkürzel gelten ausserhalb von Textfeldern.

## Bilderübersicht

| Bild                                                                              | Kategorie | Funktionen                                                                |
| --------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------- |
| <img src="interactions-images/knoten.svg" alt="Knoten" width="220">               | Knoten    | Erstellen, verschieben, bearbeiten, löschen und ohne Zugverlust entfernen |
| <img src="interactions-images/zuege.svg" alt="Züge" width="220">                  | Züge      | Zeichnen, umhängen, löschen, Halt/Durchfahrt und Übergänge                |
| <img src="interactions-images/drawnodes.svg" alt="DrawNodes" width="220">         | DrawNodes | Erstellen, verschieben, Züge lösen, umwandeln und löschen                 |
| <img src="interactions-images/korridor.svg" alt="Korridore" width="220">          | Korridore | Zeichnen, auswählen, formen, Gleise und Endpunkte                         |
| <img src="interactions-images/auswahl.svg" alt="Auswahl und Notizen" width="220"> | Allgemein | Mehrfachauswahl, kopieren, rückgängig und Notizen                         |

## Knoten

![Knoten erstellen, verschieben, bearbeiten und entfernen](interactions-images/knoten.svg)

| Bild | Funktion            | Interaktion und Ergebnis                                                                                                                                    |
| ---- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1   | Knoten erstellen    | Knotenwerkzeug wählen und auf die leere Fläche klicken. Liegt der neue Knoten auf einem Korridor, wird dieser geteilt und betroffene Züge werden eingefügt. |
| K1   | Knoten mit Tastatur | `Insert` erstellt einen Knoten an der Mausposition, sofern nicht stattdessen ein ausgewähltes oder angefahrenes Element dupliziert wird.                    |
| K2   | Verschieben         | Knoten oder sein Verschiebesymbol links ziehen; angeschlossene Linien und Korridorgeometrie folgen.                                                         |
| K2   | Bearbeiten          | Stift rechts oder Doppelklick öffnet die Knotendaten.                                                                                                       |
| K3   | Löschen             | Knoten anfahren und `Delete` drücken. Angeschlossene Zugabschnitte werden ebenfalls entfernt.                                                               |
| K4   | Knoten entfernen    | Knoten anfahren und `S` drücken: Durchbindungen werden gelöst und Abschnitte verbunden, statt die Züge mit dem Knoten zu löschen.                           |

**Editorbeispiel K2:** Olten bei Hover; links der Verschiebegriff, rechts der Bearbeitungsstift.

![Demo-Screenshot: angefahrener Knoten Olten mit Verschiebegriff und Bearbeitungsstift](interactions-images/beispiel-knoten.png)

## Züge und Übergänge

![Züge zeichnen, verlängern und Übergänge bearbeiten](interactions-images/zuege.svg)

| Bild | Funktion                   | Interaktion und Ergebnis                                                                                                                                    |
| ---- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Z1   | Zug zeichnen               | Im Netzgrafikmodus von einem Knoten zu einem anderen ziehen. Ohne ausgewählten Zug entsteht ein neuer Zug; mit ausgewähltem Zug wird ein Abschnitt ergänzt. |
| Z1   | Zug auswählen / bearbeiten | Eine Zuglinie anklicken; ein weiterer Klick auf den ausgewählten Zug öffnet dessen Bearbeitung.                                                             |
| Z2   | Abschnitt umhängen         | Ausgewählten Zug am End-Pin anfassen und auf einen anderen Knoten ziehen. Loslassen auf dem bisherigen Knoten belässt den Abschnitt.                        |
| Z2   | Abschnitt entfernen        | Den End-Pin eines ausgewählten Abschnitts auf die leere Fläche ziehen und loslassen.                                                                        |
| Z2   | Zug löschen / duplizieren  | Ausgewählten Zug mit `Delete` löschen; `Ctrl+D` dupliziert ihn.                                                                                             |
| Z3   | Halt / Durchfahrt          | Bei einem ausgewählten Zug auf den Übergang im Knoten klicken, um den Haltstatus umzuschalten.                                                              |
| Z3   | Zug teilen                 | `Ctrl` gedrückt halten und auf den Übergang eines ausgewählten Zuges klicken.                                                                               |
| Z4   | Übergang entfernen         | Übergang eines ausgewählten Zuges aus dem Knoten auf die leere Fläche ziehen. Die beiden Abschnitte werden direkt verbunden.                                |
| Z4   | Übergang verschieben       | Übergang auf einen anderen geeigneten Knoten ziehen. Loslassen auf dem ursprünglichen Knoten bricht ab.                                                     |
| Z4   | Zwischenhalt zu Knoten     | Einen Zwischenhalt eines ausgewählten Abschnitts auf einen Knoten ziehen.                                                                                   |

**Editorbeispiel Z1:** Der Zug IR35 ist ausgewählt und sein Bearbeitungsdialog geöffnet.

![Demo-Screenshot: ausgewählter Zug IR35 mit geöffnetem Zugdialog](interactions-images/beispiel-zug.png)

## DrawNodes: virtuelle Geometriepunkte

![DrawNodes erstellen, bewegen, lösen, umwandeln und löschen](interactions-images/drawnodes.svg)

Ein DrawNode verändert zunächst nur die Darstellung; er ist kein betrieblicher Knoten.
Im aktuellen Arbeitsstand blendet ein Zugfilter DrawNodes nicht aus: Verschieben oder Löschen
betrifft auch zugeordnete, ausgefilterte Züge. Der zugängliche Name des Punkts nennt die Anzahl
betroffener Züge und ausgefilterter Züge; ein sichtbarer Mengentext wird nicht eingeblendet. Beim
Löschen mit betroffenen ausgefilterten Zügen erscheint eine Bestätigung mit Anzahl und Abbruch;
entfernt wird der DrawNode, nicht der Zug. Vor dem Verschieben fehlt für sehende Mausbenutzer
ein gleichwertig sichtbarer Mengenhinweis. Der separate DrawNode-Filter und «nur Korridore»
blenden die Punkte aus, ohne ihre Zugwege zu verändern; sichtbare Korridorbänder bleiben durchgehend.
Die gesamte DrawNode-Fläche wird dabei in der Farbe des zugehörigen Segmentbands gefüllt.
«Anzeigefilter zurücksetzen» zeigt DrawNodes wieder an und deaktiviert «nur Korridore»,
ohne Zug- oder Label-Filter zurückzusetzen. «Alle Filter zurücksetzen» setzt ebenfalls beide zurück.
Die visuelle Prüfung und der Export mit dem Filter «nur Korridore» sind noch offen.

| Bild | Funktion                         | Interaktion und Ergebnis                                                                                                                                                                                                                       |
| ---- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1   | Individuellen DrawNode erstellen | Im Netzgrafikmodus eine Zuglinie mehr als **32 Bildschirm-Pixel** ziehen. Beim Loslassen entsteht der Punkt für diesen Zug und rastet ins Raster ein.                                                                                          |
| D1   | Gemeinsamen DrawNode erstellen   | Im Korridormodus das Korridorband mehr als 32 Bildschirm-Pixel ziehen und loslassen. Alternativ das Band doppelklicken.                                                                                                                        |
| D2   | Erstellung abbrechen             | Bei weiterhin gedrückter Maustaste innerhalb der 32-Pixel-Grenze zurückgehen; die Vorschau verschwindet. Dort loslassen erstellt keinen Punkt.                                                                                                 |
| D3   | DrawNode verschieben             | Fläche oder Verschiebesymbol links ziehen. Die zugeordneten Züge folgen; beim Loslassen wird auf das Raster ausgerichtet.                                                                                                                      |
| D3   | Mit Tastatur verschieben         | Im Korridormodus den Punkt mit `Enter` auswählen und die Pfeiltasten oder die eingeblendeten Richtungsknöpfe verwenden. Bei wiederholter Betätigung bleibt der Fokus auf dem Richtungsknopf.                                                   |
| D3   | Mehrere Punkte bewegen           | Ist der Korridor ausgewählt, beeinflusst das Ziehen eines DrawNodes auch die Geometrie im Segment. `Shift` und Ziehen des Bandes bewegt seine DrawNodes gemeinsam.                                                                             |
| D3   | Punkte zusammenführen            | DrawNode auf einen anderen Punkt desselben Segments ziehen; während des Ziehens ist die Zusammenführung reversibel, beim Loslassen wird sie übernommen.                                                                                        |
| D4   | Pins anzeigen                    | DrawNode anfahren: Rand und Zug-Pins erscheinen; der angefahrene Pin wird grösser.                                                                                                                                                             |
| D4   | Zug lösen                        | Pin ziehen: Die Zuglinie wird sofort als Vorschau geändert. Ausserhalb loslassen löst den Zug; nach dem letzten Zug bleibt ein im Korridormodus erstellter Punkt bestehen, ein durch Ziehen einer Zuglinie erstellter Punkt wird gelöscht.     |
| D4   | Lösen abbrechen                  | Pin bei gedrückter Maustaste zurück in den ursprünglichen DrawNode ziehen und dort loslassen. Die Zuordnung bleibt erhalten.                                                                                                                   |
| D4   | Zug umhängen                     | Pin auf einen anderen DrawNode desselben Segments ziehen und dort loslassen. Die 32-Pixel-Schwelle gilt hierfür nicht.                                                                                                                         |
| D5   | In Knoten umwandeln              | DrawNode anfahren und das Knotensymbol rechts anklicken oder `S` drücken. Nur die durch den DrawNode geführten Züge erhalten am neuen echten Knoten eine Durchfahrt; die übrigen bleiben direkt verbunden. Rechts öffnen sich die Knotendaten. |
| D6   | DrawNode löschen                 | Im Korridormodus den DrawNode auswählen und `Delete` drücken. Alternativ den DrawNode anfahren und `Delete` drücken, sofern kein Korridor ausgewählt ist; im Netzgrafikmodus darf kein Zug ausgewählt sein.                                    |
| D6   | Auswahl aufheben                 | `Escape` hebt im Korridormodus die DrawNode-Auswahl auf, ohne den Punkt zu löschen. Ein weiteres `Escape` hebt die Korridorauswahl auf.                                                                                                        |
| D6   | Weitere Löschgeste               | Einen DrawNode auf einen echten Knoten ziehen. Das entfernt den Geometriepunkt, nicht den Zug.                                                                                                                                                 |

**Editorbeispiel D3/D4:** Ein gemeinsamer Formpunkt wurde aus dem Korridorband gezogen;
beim Anfahren erscheinen die zugeordneten Zug-Pins und die Kontextaktionen.

![Demo-Screenshot: gemeinsamer Formpunkt mit Zug-Pins im Korridormodus](interactions-images/beispiel-drawnode.png)

## Korridore

![Korridore zeichnen, auswählen und formen](interactions-images/korridor.svg)

| Bild | Funktion               | Interaktion und Ergebnis                                                                                                                                      |
| ---- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1   | Korridor erstellen     | Im Korridormodus von einem Knoten zu einem anderen ziehen. Eine bereits bestehende direkte Verbindung wird ausgewählt statt dupliziert.                       |
| C2   | Auswählen              | Band anklicken; erneutes Anklicken, `Escape` oder Klick auf die leere Fläche hebt die Auswahl auf.                                                            |
| C2   | Löschen                | Leeren ausgewählten Korridor mit `Delete` löschen. Ein von Zügen benutzter Korridor wird nicht gelöscht.                                                      |
| C3   | Form bearbeiten        | Band ziehen oder doppelklicken, um einen DrawNode zu erstellen; DrawNodes anschliessend verschieben.                                                          |
| C4   | Gleiszahl              | `1`, `2` oder `4` wählen. Bei Hover oder Tastaturfokus zeigen Beschriftung und Band, ob das Segment oder der ganze ausgewählte Korridor betroffen ist.        |
| C4   | Leere Topologie ändern | Endpunkt oder sechseckigen Übergangsgriff eines leeren ausgewählten Korridors ziehen. Belegte Segmente und kollidierende Verbindungen werden nicht umgehängt. |
| C5   | Segment                | `Segment` wählen: Die Gleiszahl gilt nur für den direkten Abschnitt zwischen zwei echten Knoten, hier A–B.                                                    |
| C6   | Ganzer Korridor        | `Korridor` wählen: Die Gleiszahl gilt für alle Segmente des aktuell abgeleiteten Korridors, hier A–B und B–C.                                                 |

Im Schema bilden A–B und B–C **nur dann** einen Korridor, wenn die Gruppierungsregeln dies zulassen:
Ein Abzweig, ein Zuganfang oder -ende oder unterschiedliche Gleiszahlen begrenzen ihn. Die
Segmentdaten bleiben getrennt; die Wahl verändert keine Zugwege. Ohne Korridorauswahl ist zunächst
`Segment`, mit Korridorauswahl zunächst `Korridor` aktiv. Die Option kann für die nächste Änderung
umgestellt werden. Das Häkchen zeigt die aktive Option zusätzlich zur Farbe; beim Segment-Scope
treten die übrigen Segmente des ausgewählten Korridors zurück. Die Wahl wird zurückgesetzt, sobald
das Control weder Hover noch Tastaturfokus hat, sowie nach einer tatsächlichen Gleiszahländerung.

**Editorbeispiel C4/C6:** Die Demo zeigt den ausgewählten Korridor mit geöffnetem Scope-Schalter.
Dieses Beispiel besteht aus einem Segment; der Unterschied bei mehreren Segmenten ist in C5/C6
schematisch dargestellt.

![Demo-Screenshot: gewählter Korridor mit Gleiszahl und aktivem Korridor-Scope](interactions-images/beispiel-korridor.png)

## Auswahl, Zwischenablage und Notizen

![Auswahl, Kopieren, Rückgängig und Notizen](interactions-images/auswahl.svg)

| Bild | Funktion            | Interaktion und Ergebnis                                                                                                  |
| ---- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| A1   | Mehrfachauswahl     | Auswahlrahmen ziehen; im Mehrfachauswahlmodus einzelne Knoten anklicken. `Ctrl+A` wählt sichtbare Knoten und Notizen aus. |
| A1   | Ausrichten          | Pfeiltasten richten ausgewählte Elemente an der entsprechenden äusseren Kante aus.                                        |
| A2   | Kopieren / einfügen | `Ctrl+C` kopiert, `Ctrl+V` fügt die kopierte Netzgrafik inklusive Korridorgeometrie ein.                                  |
| A3   | Rückgängig          | `Ctrl+Z` macht die letzte Änderung rückgängig, auch DrawNode- und Korridoränderungen.                                     |
| A3   | Duplizieren         | `Ctrl+D` dupliziert je nach Auswahl bzw. Hover Zug, Knoten, Notiz oder Mehrfachauswahl.                                   |
| A3   | Auswahl verlassen   | `Escape` hebt die Auswahl auf; im Korridormodus wird zunächst ein ausgewählter Punkt bzw. Korridor behandelt.             |
| A4   | Notiz erstellen     | Notizwerkzeug wählen und auf die leere Fläche klicken.                                                                    |
| A4   | Notiz löschen       | Notiz anfahren und `Delete` drücken, sofern kein Zug oder eine vorrangige Auswahl aktiv ist.                              |

**Editorbeispiel A1:** Mehrfachauswahl mit `Ctrl+A`; die ausgewählten Knoten sind hervorgehoben.

![Demo-Screenshot: mehrere ausgewählte Knoten im Mehrfachauswahlmodus](interactions-images/beispiel-auswahl.png)

Siehe auch [Korridor-Routing und UX](corridor-editor-routing-ux.md) und
[Korridor-Editor](corridor-editor.md). Das [UX- und Interaktionskonzept](ux-design-konzept.md)
erklärt die Grundprinzipien mit annotierten Editorbeispielen.
