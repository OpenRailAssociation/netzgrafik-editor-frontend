# UX-Jury: SNCF, Tim Schoch und der Korridor-Prototyp

**Stand:** 21. Dezember 2026 · Branch-Stand `bab4c7cd` · **Ergebnis:** Experteneinschätzung und Designvorschlag, keine Nutzerstudie und keine Freigabe.

## Das Urteil in einem Satz

SNCF zeigt die naheliegende Arbeit **an einer Zuglinie**, Tim Schochs Entwurf die stärkste **visuelle Ruhe und direkte Manipulation**, der aktuelle Prototyp die weiteste **gemeinsame Korridorbearbeitung**. Der überzeugendste nächste Schritt ist nicht, einen der drei unverändert zu kopieren, sondern ihre Stärken in einer einzigen, erklärbaren Interaktion zusammenzuführen.

**Noch kein preisreifes Produkt:** Insbesondere Wirkungsbereich, Entdeckbarkeit, visuelle Gewichtung im Bearbeitungszustand und Bedienung ohne Maus sind nicht ausreichend belegt. Ein Wettbewerbspreis lässt sich nicht versprechen.

## Grundlage und Fairness

1. **SNCF / [Issue #1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147):** öffentliches Featurekonzept mit Anforderungen, sechs Mockup-Bildern und Anmerkungen. Der verlinkte Sketch ist privat; beurteilt werden die sichtbaren Bilder und der Issue-Text, nicht ein bedienbarer Prototyp. Die Issue-Anmerkungen kritisieren unter anderem selbst die Kandidaten, die Konsistenz zum SBB-Design und die Unterscheidung zwischen Griff und Zwischenhalt. Der erste Kandidatenalgorithmus ist im Issue als veraltet markiert; die Anmerkungen schlagen vier Kandidaten vor. Issue-Diskussionen enthalten auch abweichende Modellideen; sie sind keine gemeinsame Produktentscheidung.
2. **Tim Schoch / [XD-Screen 50](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/b5ed9deb-0306-4d66-96cf-43dae05dd2ee/), [51](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/3dd4e945-8e5d-4b5c-8722-fe38cc5c1569/), [53](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/ed8fd8c6-dede-4423-8b56-51052272ed3d/), [55](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/aaea466d-c516-44e9-ae5f-a7e99b20eb33/), [61](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/b97ff385-650f-47ee-a4de-07eab5162422/) und [63](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/23325384-2292-4089-a7ad-bfaa953c65f4/):** frühes Konzept für den Editor, nicht eine ausgearbeitete DrawNode- oder Korridorspezifikation. Screen 63 dokumentiert offene Routingfragen, keine fertige Lösung für dichte Knoten.
3. **Aktueller Stand:** lokaler Standalone-Demo-Prototyp mit Demo-Netz, 100 % Zoom, englischer Oberfläche und hellem bzw. dunklem Standardthema. Ein Formpunkt wurde in einer isolierten Demo durch Ziehen auf einem Korridor erzeugt. Bilder und Beobachtungen gelten für diese Szenen, nicht automatisch für jedes Netz, jeden Zoom oder Export.

Dies sind unterschiedliche Reifegrade: ein Issue-Vorschlag, ein früher Designentwurf und ein laufender Prototyp. **„Nicht gezeigt“ bedeutet nicht „schlecht“ oder „nicht vorgesehen“.** Aussagen zu Accessibility, Geschwindigkeit, Nutzbarkeit und Preisreife sind Hypothesen, solange sie nicht gemessen sind.

## Drei visuelle Belege

### SNCF: Linie und Formpunkt

![Ausschnitt aus dem sechsten Mockup in Issue 1147: eine Linie wird über einen Formpunkt geführt](interactions-images/corridor-ux-review-sncf-excerpt.png)

_Ausschnitt zur vergleichenden Besprechung; Original: [Issue #1147, Mockup 6](https://github.com/user-attachments/assets/ce42d40a-6a0e-4993-a739-3fcfaeb06be6). Das vollständige Original und die übrigen Zustände sind im Issue verlinkt._

**Was überzeugt:** Eine einzelne Linie wird unmittelbar als manipulierbares Objekt lesbar; die Handlung ist nah am Ergebnis. Das neutrale Umfeld lässt der Linie Raum. **Was offen bleibt:** Wie der Griff beim Entdecken, mit vielen parallelen Zügen oder beim Abhängen eines Zuges funktioniert, zeigen die vorliegenden Bilder nur teilweise. Das Issue selbst nennt fehlende Mockups und mögliche Verwechslungen.

### Tim Schoch: direkte Geste und ruhige Hierarchie

![Ausschnitt aus XD-Screen 51: direkter Linienaufbau durch Ziehen von einem Knoten](interactions-images/corridor-ux-review-tim-excerpt.png)

_Ausschnitt zur vergleichenden Besprechung; Quelle: [Tim Schochs XD, Screen 51](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/screen/3dd4e945-8e5d-4b5c-8722-fe38cc5c1569/). Der Screen zeigt das Erstellen einer Verbindung, nicht das Bearbeiten eines DrawNodes._

**Was überzeugt:** Eine direkte Geste, sehr viel Weissraum und dezente Zustände lassen das Modell sprechen. Screen 50 behandelt zudem die Hierarchie von Linie, Zeit und Name; Screen 53 unterscheidet Editoransicht und Topologie. **Was offen bleibt:** Gemeinsame Formpunkte, versteckte betroffene Züge und enge Korridorbündel werden hier nicht spezifiziert. Die gezeigten feinen Linien und kleinen Texte wären auf aktuellen Geräten auf Kontrast und Zoom zu prüfen.

### Aktueller Prototyp: gemeinsames Bündel und echter Zustand

![Aktueller heller Prototyp: gemeinsamer Formpunkt während der Korridorbearbeitung](interactions-images/corridor-ux-current-drawnode.png)

_Tatsächlicher Demo-Screenshot: Korridormodus, nach dem Ziehen erzeugter gemeinsamer Formpunkt; Bearbeitungszustand mit Pins und hervorgehobenem Band._

![Aktueller dunkler Prototyp: derselbe Demo-Formpunkt ohne Hover](interactions-images/corridor-ux-current-dark.png)

_Dasselbe Demo-Netz und derselbe Formpunkt im dunklen Thema nach Escape, ohne Hover. [Heller Ruhezustand](interactions-images/corridor-ux-current-overview.png) · [Heller Hover-Zustand](interactions-images/corridor-ux-current-hover.png)._

**Was überzeugt:** Das Band zeigt gemeinsame Geometrie, die Züge behalten ihre eigenen Linien; der erzeugte Punkt bündelt mehrere Linien. Hell und Dunkel besitzen unterschiedliche, zurückhaltende Grundfarben. Der Prototyp kann mehr als eine Einzelzug-Demo. **Was nicht gut genug ist:** Im aktiven Zustand dominiert die grossflächige rosa/violette Markierung die Netzgrafik; der hohe Punkt mit vielen Pins wirkt in diesem Beispiel technisch. Die mehrfachen Zahlen `1 2 4` sind ohne Kontext nicht sofort als Gleiszahl und Wirkungsbereich erkennbar. Ein Hover-/Fokuslabel hilft, löst die Entdeckbarkeit aber nicht vollständig.

## Jury-Tabelle

| Kriterium                                | SNCF / #1147                                                                                   | Tim Schoch / XD                                                                                   | Aktueller Prototyp                                                                                    | Jury: beste Grundlage und offenes Risiko                                                                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Erster Eindruck / Ruhe**               | Reduziertes Einzelzug-Mockup; Punkt und Linie stehen im Zentrum.                               | Sehr klare Hierarchie, Weissraum, dezente Hilfen.                                                 | Im Ruhezustand zurückhaltende Bänder; aktiv teilweise viel farbige Fläche.                            | **Tim** für visuelle Disziplin. Seine feinen Details brauchen heutige Lesbarkeitsprüfung.                                                        |
| **Handlung verstehen**                   | Abschnitt greifen und über Kandidaten/Griff formen; mehrere Zustände beschrieben.              | Screen 51 zeigt Schritt für Schritt das direkte Ziehen einer Verbindung.                          | Ziehen auf Zuglinie oder Korridor erzeugt Punkte; Griff- und Moduswissen nötig.                       | **Tim + SNCF:** direkte Geste mit gutem Hinweis. #1147 selbst bezeichnet Kandidaten als komplex.                                                 |
| **Einzelzug**                            | Expliziter Ausgangspunkt und eigenes Abhängen vorgesehen.                                      | Zugauswahl wird illustriert; DrawNode-Verhalten nicht Gegenstand der betrachteten Screens.        | Pins erlauben individuelles Abhängen/Anhängen.                                                        | **SNCF** kommuniziert die Absicht gut; aktueller Stand hat bereits Interaktion. Ob Pins bei Dichte verständlich bleiben, ist offen.              |
| **Gemeinsame Bearbeitung**               | Gemeinsame DrawNodes sind beschrieben; Mehrfach-Greifen ist laut Issue ausserhalb des Umfangs. | Gemeinsame Korridore nicht ausgearbeitet.                                                         | Korridorband und gemeinsame Formpunkte sind bedienbar; auch leere geplante Geometrie möglich.         | **Prototyp** hat hier den grösseren Funktionsumfang. Sichtbare Formunterschiede dürfen keinen anderen betrieblichen Fahrweg vortäuschen.         |
| **Wirkungsbereich**                      | Auswahl einer Linie als Ausgangspunkt; gemeinsame Punktänderungen erfordern Erklärung.         | Direkter Bezug zwischen Geste und Objekt, aber kein Korridor-Scope definiert.                     | Segment/gesamter Korridor hängen vom Kontext ab; Labels und Hervorhebung sind vorhanden.              | **Prototyp als Basis, überarbeiten:** Scope vor der Aktion explizit und dauerhaft im Fokuszustand zeigen.                                        |
| **Filter und versteckte Züge**           | Konsequenz für ausgefilterte zugeordnete Züge in den betrachteten Mockups nicht geklärt.       | Screen 53 unterscheidet gefilterte Ansicht und Topologie, nicht die Bearbeitung versteckter Züge. | Hinweis zählt betroffene ausgefilterte Züge bei Hover/Auswahl; Verschieben/Löschen betrifft auch sie. | **Prototyp** macht eine relevante Folge sichtbar. Prüfen, ob Hinweis auch vor Tastatur-, Touch- und Löschaktionen zuverlässig wahrgenommen wird. |
| **Formpunkt vs. echter Knoten**          | Namenloser DrawNode ohne Halt oder Fahrplanereignis klar definiert.                            | Echter Knoten und dessen Anschlüsse sind gestaltet; kein DrawNode-Semantikvertrag.                | Virtueller Punkt; Umwandlung in echten Knoten ist möglich.                                            | **SNCF-Semantik + Prototyp-Aktion:** Formung und Topologieänderung klar auseinanderhalten.                                                       |
| **Gleiszahl / Infrastruktur**            | In den betrachteten DrawNode-Mockups nicht dargestellt.                                        | In den betrachteten Screens keine entsprechende Korridor-Gleiszahlsteuerung.                      | `1/2/4` pro Segment bzw. ausgewähltem Korridor; nicht Kapazität.                                      | **Prototyp**, aber `Gleise` und Scope müssen ohne Raten verständlich sein.                                                                       |
| **Dichte und Routing**                   | Einzelzugbilder sind ruhig; Verhalten vieler Linien nicht ausreichend gezeigt.                 | Screen 63 zeigt die Komplexität und offene Fragen, keine fertige Lösung.                          | Mehrere Linien tatsächlich geroutet; gezielte Fehlerkorrekturen vorhanden.                            | **Prototyp als Testplattform**, keine Garantie für kreuzungsfreie, lückenlose Darstellung aller Netze.                                           |
| **Bedienung ohne Hover / Accessibility** | Aus den Bildern nicht nachweisbar.                                                             | Touch-Zeichnen ist gezeigt; vollständige Tastatur-/Screenreader-Bedienung nicht nachgewiesen.     | Einige Labels und Fokuszustände vorhanden; vollständiger Workflow und Kontrast nicht zertifiziert.    | **Kein Sieger.** Tastatur, Alternativen zu Drag, Fokus, Touch und Screenreader mit realen Personen prüfen.                                       |
| **Belastbarkeit als Produkt**            | Anforderungen und offene Entscheidungen, kein hier getesteter laufender Stand.                 | Frühes Designkonzept, kein hier getesteter Korridor-Workflow.                                     | Laufender POC mit fokussierten Tests; Export, grosse Netze und konkrete BAA-Daten weiter offen.       | **Prototyp** für Machbarkeit, nicht automatisch produktionsreif.                                                                                 |

Die Tabelle ist eine qualitative Jurybewertung, keine aus Nutzungsdaten errechnete Punktzahl. Ein Screenshot eines Einzelzuges und ein Screenshot eines dichten Netzes sind bewusst keine direkten Performance- oder Schönheitsmessungen.

## Einzelurteile

### SNCF: bester Ausgangspunkt für die Einzelzug-Geste

- **Beibehalten:** Linie als direktes Ziel, definierte Ruhe-/Hover-/Auswahlzustände, klare Regel „kein Halt und kein Fahrplanereignis“, kleine und kontextuelle Eingriffe.
- **Verbessern:** Kandidaten nicht ungeprüft übernehmen. Vier gleichzeitig sichtbare Möglichkeiten können bei dichtem Netz zusätzlichen Suchaufwand erzeugen. Einen Griff so gestalten, dass er nicht mit einem Zwischenhalt verwechselt wird; sichtbaren Abbruch und Rückgängig vorsehen.
- **Explizite Abweichung:** #1147 sieht keine leeren DrawNodes vor. Der Prototyp lässt geplante, von Zügen unabhängige Korridorgeometrie zu. Das ist eine Produktentscheidung, keine rein ästhetische Variante.

### Tim Schoch: stärkste gestalterische Richtung

- **Beibehalten:** klare Informationshierarchie, Luft, reduzierte Zustände, direkte Manipulation und der Zusammenhang zwischen Ansicht und zugrunde liegendem Modell.
- **Verbessern bzw. ergänzen:** Zustand, Wirkungsbereich und Konsequenzen müssen auch bei gemeinsam genutzten Punkten und Filtern lesbar werden. Kleine, feine Elemente nicht ungeprüft als heutige Touch- oder Accessibility-Spezifikation übernehmen.
- **Fairness:** Der XD-Entwurf löst nicht dieselbe Aufgabe vollständig; fehlende DrawNode-Details sind kein Mangel an einem nicht dafür angelegten Screen.

### Aktueller Prototyp: stärkste fachliche und technische Ausgangsbasis

- **Beibehalten:** echte Korridorbearbeitung, subtile Bandfarben im Ruhezustand, direkte Formung, klare Unterscheidung zwischen Formpunkt und betrieblichem Knoten, Warnung über ausgefilterte Züge sowie Rückgängig.
- **Verbessern:** aktive Flächen deutlich ruhiger; geringere Konkurrenz zwischen Linien, Band und Griffen; `Gleise` und Segment-/Korridor-Scope früher erklären. Bei vielen Zügen wirkt ein grosser technischer Punkt mit einzelnen Pins wie ein Bedienobjekt und weniger wie Teil der Netzgrafik.
- **Nicht als erledigt darstellen:** Tastatur- und Touch-Workflow, Ausgaben, Screenreader, Farbkontrast, hohe Dichte und der konkrete BAA-Datensatz brauchen weitere Prüfung.

## Zielentwurf: «Korridor-Fokus»

![Eigene Designstudie Korridor-Fokus mit vier Zuständen](interactions-images/corridor-ux-jury-proposal.svg)

_Eigene schematische Studie, kein Screenshot, keine Freigabe und keine Implementierung. Farben, Abstände und Texte sind Entwurfswerte._

### Designvertrag

1. **Ruhe:** Die Netzgrafik und Zugnamen bleiben visuell dominant. Dezente Bänder strukturieren zusammengehörige Linien; Formpunkte sind im relevanten Kontext auffindbar, ohne die gesamte Grafik mit Griffen zu füllen.
2. **Fokus:** Anwender wählen sichtbar **Segment** oder **ganzen Korridor**, bevor eine Gleiszahl geändert wird. `Gleise 1 · 2 · 4` benennt die Eigenschaft. Die Grafik hebt genau den tatsächlichen Wirkungsbereich hervor; ein farbunabhängiger Fokuszustand ergänzt die Farbe. Das ist ein Vorschlag und ändert die aktuelle implizite Scope-Logik.
3. **Direkt formen:** Ziehen am gemeinsamen Abschnitt verändert die gemeinsame Form. Vor und während der Geste zeigt die Vorschau, **wie viele Züge**, einschliesslich ausgefilterter, betroffen sind und dass nur die Darstellung geändert wird. Escape verwirft; Loslassen erzeugt eine rückgängig machbare Aktion. Ein sichtbarer Griff oder eine alternative Aktion muss auch ohne präzise Drag-Geste verfügbar sein.
4. **Fachlich ehrlich:** Ein Formpunkt ist kein Bahnhof, keine Weiche und kein Halt. Sein Symbol darf nicht wie ein Haltepunkt aussehen. Eine Umwandlung in einen echten Knoten ist eine getrennte, ausdrücklich benannte Topologieaktion mit Folgenvorschau. Unterschiedliche grafische Wege zwischen denselben betrieblichen Knoten dürfen nicht suggerieren, dass ein Zug eine andere Infrastrukturstrecke fährt.
5. **Geschützt löschen:** Entfernen eines Formpunktes löscht keine Züge. Wenn ausgefilterte Züge betroffen sind, schlägt die Studie eine eindeutige Bestätigung mit Anzahl, Konsequenz und Abbruch vor; für einfache sichtbare Fälle könnte Undo genügen. Ob und wann eine Bestätigung erscheint, ist mit Nutzenden zu entscheiden, nicht als bereits vorhandenes Verhalten zu lesen.
6. **Zugang für alle:** Sichtbare Tastaturfokusse, Namen und Zustände für Screenreader, Bedienbarkeit ohne Hover und eine Ein-Zeiger-Alternative zum Drag. Touch-Ziele ausreichend gross; kleine visuelle Griffe dürfen eine grössere unsichtbare Trefferfläche haben.
7. **Hell und Dunkel:** Gleichwertige semantische Zustände, nicht einfach invertierte Farben. Dezentes Pastellblau beziehungsweise dunkles Neutralgrau für die Basis; Auswahl nicht nur über rosa Fläche ausdrücken. Kontraste im tatsächlichen Theme und gegen alle Zugfarben messen.

Die Zahlen und Texte in der Illustration sind beispielhaft; eine konkrete Interaktion für individuelle Zuordnung/Abhängung muss zusätzlich getestet werden. Die Illustration beweist weder, dass ein anderer betrieblicher Fahrweg modelliert wird, noch dass alle Kurven im realen Router identisch aussehen.

## Was müsste eine Jury überzeugen?

| Priorität                  | Massnahme                                                                                                                                             | Akzeptanzziel für die nächste Evaluation                                                                                                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0 · Vertrauen**         | Vorher-/Nachher-Vorschau, Wirkung auf ausgefilterte Züge, sichere Lösch- und Abbruchpfade.                                                            | In Szenarien mit sichtbaren und ausgefilterten Zügen benennen mindestens 90 % der Testpersonen den tatsächlichen Wirkungsbereich vor dem Loslassen korrekt; keine unbeabsichtigte Änderung des betrieblichen Fahrwegs.                                                     |
| **P0 · Klarheit**          | Explizite Wahl und Kennzeichnung von Segment bzw. ganzem Korridor; `Gleise` beschriften.                                                              | Mindestens 90 % wählen in beiden Aufgaben den verlangten Bereich ohne fremde Hilfe. Fehlbedienungen und Rückgängigmachen getrennt protokollieren.                                                                                                                          |
| **P0 · Bedienbarkeit**     | Tastatur, Fokus, Screenreader, kein Hover-Zwang; Alternative zum Ziehen.                                                                              | Alle definierten Kernaufgaben sind ohne Maus und ohne Drag ausführbar. WCAG-2.2-Kriterien zu Tastatur und Dragging sowie mindestens 4,5:1 für normalen Text und 3:1 für relevante Bedienelemente/Zustände anhand der tatsächlichen Themes prüfen; Ausnahmen dokumentieren. |
| **P1 · Visuelle Qualität** | Ruhiger Fokus statt dominanter rosa Fläche; klare Formpunktsymbolik; Kollisionen reduzieren.                                                          | Vorher/nachher dieselben dichten Netzgrafiken in Hell und Dunkel bei 50/100/200 % sowie bei mehreren Zugfarben begutachten. Keine verdeckten notwendigen Informationen oder vermeidbaren Bandlücken in den definierten Fällen.                                             |
| **P1 · Fachlichkeit**      | Szenarien mit zwei verschiedenen Zügen, gemeinsamem Abschnitt, Filtern und echten Abzweigen.                                                          | Routen und Halte bleiben nach Formung unverändert; echte Abzweige bleiben explizite Knoten. Den konkreten BAA-Datensatz und repräsentative SNCF-/SBB-Netze einbeziehen.                                                                                                    |
| **P2 · Nachweis**          | Interaktiver Vergleich mit mindestens zwölf fachlich repräsentativen Personen aus SNCF und SBB, wenn verfügbar; moderierte und unmoderierte Aufgaben. | Erfüllungsquote, Zeit, Fehler, Vertrauen und Kommentare je Aufgabe dokumentieren. Richtwerte sind Ziele für diese Studie, kein statistischer Beweis und keine Wettbewerbszusage.                                                                                           |

**Entscheidungsvorschlag:** Die gemeinsame Korridorfähigkeit des Prototyps behalten, die Einzelzug-Direktheit aus #1147 gezielt integrieren und Tims visuelle Disziplin als Gestaltungsleitlinie nutzen. Zuerst ein klickbarer Prototyp der Scope- und Warnzustände, dann Nutzertest; erst danach Verhalten und Farben im Editor ändern. Die getrennte Frage nach Datenmodell und Issue-Akzeptanz gehört in die [fachliche Analyse](./corridor-editor-issue-1147-analysis.md), nicht in ein Schönheitsurteil.

## Quellen und Bildhinweise

- [SNCF-Vorschlag und Original-Mockups, Issue #1147](https://github.com/OpenRailAssociation/netzgrafik-editor-frontend/issues/1147). Der kleine Bildausschnitt oben dient der vergleichenden Kritik; Urheberschaft und Rechte verbleiben bei den jeweiligen Rechteinhabern.
- [Tim Schochs Adobe-XD-Konzept](https://xd.adobe.com/view/e4664ae0-be8f-40e4-6a55-88aec9eafd8d-9257/). Der kleine Bildausschnitt oben dient der vergleichenden Kritik; er ist kein eigener Entwurf und keine Genehmigung oder Freigabe durch Tim Schoch.
- Lokale Demo-Screenshots: Stand `bab4c7cd`, Beispieldaten, 21. Dezember 2026. Die neue Studie ist ausdrücklich als Konzept gekennzeichnet.
