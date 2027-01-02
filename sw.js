/*
 * Service Worker für "Trainingsplan"
 * Strategie: Die App startet immer aus dem gespeicherten Stand (Cache), ohne auf das Netz zu
 * warten. Neue Fassungen lädt der Browser im Hintergrund: Ändert sich diese Datei, installiert
 * er sie, legt dabei einen vollständigen neuen Cache an. Sichtbar wird sie beim nächsten Start (index.html).
 * Alle Pfade sind relativ, damit das auch unter einem GitHub-Pages-Projektpfad
 * (https://user.github.io/repo/) funktioniert.
 *
 * WICHTIG: Nach JEDER Änderung an einer App-Datei `node tools/offline-liste.js` ausführen.
 * Das trägt unten Prüfsummen und Cache-Namen ein — nur dadurch ändert sich diese Datei und das
 * Handy bekommt die Änderung. Beim Update werden nur Dateien mit neuer Prüfsumme geladen.
 *
 * Verlauf bis v220 (bis dahin wurde der Cache-Name von Hand hochgezählt, Network-first):
 *
 * v3: jsPDF liegt nicht mehr auf cdnjs, sondern lokal unter js/vendor/ (siehe
 * index.html) und wird wie der Rest der App-Shell vorab gecacht — der
 * PDF-Export funktioniert dadurch jetzt auch komplett offline.
 * Zusätzlich: der Cache-Filter unten akzeptierte bisher nur response.type
 * === 'basic' (= gleiche Origin). Cross-Origin-Antworten mit CORS-Headern
 * (response.type === 'cors', z. B. von Google Fonts) fielen dadurch IMMER
 * durch den Filter und wurden nie gecacht, selbst wenn sie schon einmal
 * erfolgreich geladen wurden. Google Fonts läuft daher jetzt über eine
 * eigene Cache-first-Route (siehe FONT_HOSTS unten) statt über die generische
 * Network-first-Route der App-Shell.
 * v4: reiner Cache-Versionsbump, weil 01-storage.js/02-state-theme.js/
 * 07-home.js/10-plan-settings.js sich inhaltlich geändert haben (IndexedDB-
 * Speicher, Backup-Erinnerung) — dank Network-first für JS wäre das zwar auch
 * ohne Bump beim nächsten Online-Laden angekommen, ein Versionssprung stellt
 * aber sicher, dass auch rein offline installierte Instanzen beim nächsten
 * Update-Zyklus sauber alles neu holen, sobald wieder Netz da ist.
 * v211: Start ohne/mit hängendem Netz: Kern-Dateien (HTML/CSS/JS) müssen beim Installieren vollständig sein,
 *       sonst bleibt der alte Stand aktiv; Network-first mit Zeitlimit; Bilder laden nach der Installation nach.
 * v189: Essenstracker: eigene Gerichte (Zutaten → Nährwerte pro 100 g, Stück abwiegen), Flammkuchen vorab angelegt.
 * v175: Essenstracker-Tageswechsel folgt beim Wischen dem Finger; 15 neue Übungsbilder.
 * v173: Stil „Weich" plastischer (weichere Schatten, gewölbte Flächen, Mulden); Vorab-Cache lädt
 *       Dateien am HTTP-Cache vorbei, damit ersetzte Übungsbilder sicher ankommen.
 * v172: Neuer Stil „Weich" (css/soft.css), wählbar unter Einstellungen → Darstellung → Stil.
 * v169: Kardio-Dauer überall als Std : Min : Sek (Training, Nachbearbeiten inkl. Gerätefeldern, Nachtragen).
 * v168: Kardio: Schätzung von Strecke, Schritte, Höhenmeter und kcal je Gerät (js/04b-cardio.js),
 *       Kardio-Stoppuhr mit Pause/Fertig (übersteht Neuladen), eigene Kardio-Statistik (js/08g-stats-cardio.js).
 * v110: Statistik-Dashboard (js/08d-stats-dashboard.js).
 * v109: Statistik 'Insgesamt': Werte pro Training statt aufsummiert, Trendlinie deutlicher, Y-Achse ab knapp unter Minimum.
 * v108: Trainingsbenachrichtigung standardmäßig aus.
 * v107: Performancemodus: 'Steigern nach' frei einstellbar (1–20).
 * v106: Performancemodus: Wdh.-Bereich + 'Steigern nach 1/2/3×' in den Einstellungen; erst Wdh. bis oberer Rand, dann Gewicht + Wdh. zurück auf unteren Rand.
 * v105: Tutorial markiert die Kalender-Leiste korrekt (sichtbare Woche statt herausgescrollter).
 * v104: Tutorial-Markierung deutlicher (Rest abgedunkelt + unscharf, leuchtender Rahmen, Pfeil).
 * v103: Tutorial: Startseite erweitert (Verlauf + Gedrückt-halten-Menü, Backup, Mahlzeiten, laufendes Training).
 * v102: Tutorial erklärt auch Kalender, Monatsbericht und alle Statistik-Unterseiten beim ersten Öffnen.
 * v101: Tutorialmodus (js/17-tutorial.js).
 * v100: Neue Standard-Übungen „Rudern Kabelturm (eng)“ / „(breit)“ mit Bildern e102/e103.webp (gleichnamige eigene Übung bekommt nur das Bild); Bild e101.webp für Schulterpresse (Multipresse).
 * v99: Neue Standard-Übung „Gesäßmaschine“ mit Bild e98.webp; gleichnamige eigene Übung bekommt nur das Bild (kein Duplikat).
 * v98: Neue Übungsbilder: Laufband, Crosstrainer, Fahrrad, Rudern (Kardio).
 * v97: Neues Übungsbild: Hammercurls Kabelturm.
 * v96: Nackenheben (msh8uwv8yqyxq) aus den Standard-Übungen entfernt (identisch mit Shrugs (Kettlebells)).
 * v95: Neue Übungsbilder: Bizeps Curls Kabelturm (einarmig), Bizeps Curls SZ-Hantel, Trizeps Extension Kabelturm (einarmig/zweiarmig).
 * v94: Neue Übungsbilder: Bankdrücken/Schrägbankdrücken (Multipresse), Shrugs, Überzugmaschine, Face Pulls, Seitheben Maschine.
 * v93: Neue Übungsbilder: Kniebeuge (Langhantel), Ausfallschritte (Multipresse), Dualbeinpresse, Beinstrecker (Scheiben).
 * v92: init() trägt neue Standardbilder (DEFAULT_PLAN) bei bestehenden Übungen ohne Bild automatisch nach.
 * v91: Standard-Übungen an den App-Export angeglichen — alle bisher nur über die Bibliothek
 *       wählbaren Übungen aus dem Export plus 5 eigene (Nackenheben, Seitheben Maschine, Hammercurls
 *       Kabelturm, Überzugmaschine, Beinstrecker (Scheiben)) sind jetzt Teil von DEFAULT_PLAN;
 *       Standard-Split-Listen (modeLists) übernommen; e20 (Rückenstrecker Maschine) wandert in
 *       die Bibliothek. Schema 19: fehlendes Hip-Thrust-Bild nachtragen.
 * v90: Hip Thrust (e34) hat ein eigenes Bild (e78.webp) statt des Kniebeugen-Bildes (e30).
 * v89: Essenstracker: gespeicherte Mahlzeiten können statt per Portion (1/2, 1×…) auch per Gramm-Menge
 *       getrackt werden ("300 g" → Portion = 300 / Gesamtgewicht der Mahlzeit); Tagesansicht zeigt
 *       zusätzlich die Gramm-Menge des Eintrags.
 * v88: Einstellungen zeigen unten "Version vom TT.MM.JJ, HH:MM" (statt "Build 59").
 * v87: Abschluss-Screen: Stat-Leiste (Dauer/Serie/Rekorde/Verbessert/RPE/kcal) bei 5+ Feldern
 *       einzeilig und kompakt — kcal-Einheit steht klein neben der Zahl statt als Label darunter
 *       (kein Leerraum mehr unter den anderen Feldern), Felder nehmen Inhaltsbreite, sodass
 *       "1:05:10" genug Platz hat.
 * v86: Split-Bearbeitung (Kategorie → "bearbeiten", Split A/B) speichert jetzt SOFORT bei jeder
 * Änderung — Übung an-/abwählen, Übung per Drag verschieben, Muskelgruppen umsortieren —
 * statt erst über den "Speichern"-Button am Ende der Seite (der Button ist entfernt). Die
 * Speicherlogik steckt in persistModeEdit() (09c-start-select-tiles.js, renderModeEdit()); die
 * Schreibvorgänge laufen bewusst nacheinander über eine Promise-Kette, damit bei schnellen
 * Folge-Taps ein älterer, langsamerer saveJSON('plan', ...) keinen neueren überschreibt.
 * v85: BUGFIX — weiterer Absturz nach dem Essenstracker-Lazy-Loading (v81), diesmal beim
 * direkten Neuladen der Seite MITTEN im Essenstracker ("ReferenceError: renderFoodTracker is
 * not defined", 06-navigation.js:303). Subtilere Ursache als der v84-Fix: `.then(renderFood
 * Tracker)` (bare Funktionsreferenz statt Arrow-Funktion) wertet den Bezeichner
 * "renderFoodTracker" SOFORT aus — im selben Moment, in dem ftEnsureLoaded() aufgerufen wird,
 * nicht erst nachdem dessen Promise aufgelöst hat. renderFoodTracker existiert zu diesem frühen
 * Zeitpunkt aber noch nicht (liegt im noch nicht geladenen Essenstracker-Modul) — das wirft den
 * Fehler, BEVOR ftEnsureLoaded() überhaupt die Chance hatte, das Modul zu laden. Betraf die drei
 * bare Referenzen case 'foodTracker'/'foodStats'/'foodCalendar' (renderViewByState(),
 * 06-navigation.js) — jetzt alle auf () => renderXY() umgestellt (verzögert den Namens-Lookup
 * bis zur tatsächlichen Ausführung nach dem Laden). Die bare Referenzen bei den (nicht lazy
 * geladenen) Statistik-Funktionen (renderProgressList etc.) waren davon nicht betroffen und
 * blieben unverändert.
 * Beim selben Durchgang zwei weitere, unabhängig davon gefundene Fälle derselben Fehlerklasse
 * (unbedingter Zugriff auf eine Essenstracker-Funktion von AUSSERHALB des Moduls) behoben:
 * (1) renderKcalStats() (08c-stats-progress-list.js) rief bei aktiviertem Essenstracker
 * computeTrainingVsRestDayIntake() unbedingt auf, unabhängig davon, ob das Modul in dieser
 * Sitzung je geladen wurde — goKcalStats() lädt es jetzt bei Bedarf zuerst nach (nur wenn das
 * Feature aktiviert ist, sonst wie bisher ohne Essenstracker-Bezug). (2) Der Sessions-
 * Vergleich auf der Startseite (renderHome(), 07-home.js) nutzte ftEscapeHTML() als
 * allgemeine Escape-Funktion für Übungsnamen, obwohl das Feature nichts mit dem Essenstracker
 * zu tun hat — jetzt esc() (04-utils.js, ohnehin die dafür vorgesehene, immer verfügbare
 * zentrale Variante, siehe v83).
 * v84: BUGFIX — regelrechter Absturz beim Start (renderHome() warf "ReferenceError:
 * foodTrackerLoaded is not defined", weißer Fehlerbildschirm "Etwas ist schiefgelaufen"),
 * eingeschleppt durch das Essenstracker-Lazy-Loading in v81: foodTrackerLoaded ist eine
 * Variable AUS dem Essenstracker-Modul (15a-food-core.js) und existiert im globalen Scope erst,
 * sobald dieses geladen wurde — seit v81 ist das aber nicht mehr automatisch der Fall
 * (ensureFoodTrackerScriptsLoaded(), 04-utils.js). renderHome() griff an drei Stellen
 * (homeMealsAccordionBodyHTML(), die "Mahlzeiten"-Kopfzeile, der Akkordeon-Öffnen-Handler)
 * direkt (ohne typeof) auf foodTrackerLoaded zu — traf JEDEN Start, bei dem der Essenstracker
 * aktiviert war (isFoodTrackerEnabled()), unabhängig davon, ob das Akkordeon je geöffnet wurde.
 * Neue Funktion isFoodTrackerDataLoaded() (07-home.js, direkt neben isFoodTrackerEnabled())
 * prüft das jetzt sicher per typeof; alle drei Stellen nutzen sie statt der rohen Variable.
 * Beim Lazy-Loading-Umbau selbst (v81) wurden Funktions-AUFRUFE aus dem Essenstracker-Modul
 * heraus systematisch abgesichert (ftEnsureLoaded()/typeof-Guards) — diese drei rohen
 * Variablen-LESEZUGRIFFE (kein Funktionsaufruf, daher beim damaligen Audit übersehen) waren die
 * einzige verbliebene Lücke; eine erneute Suche nach allen anderen Modul-Variablen
 * (ftDays/ftCurrentDate/ftAutoMealBuilder/...) ergab keine weiteren.
 * v83: Einseitige/wechselseitige Übungen (Ausfallschritte, einarmiges Rudern/Curls) zählten im
 * Trainingsvolumen bisher nur die halbe tatsächlich geleistete Arbeit — die eingetragene
 * Wiederholungszahl steht bei diesen Übungen für EINE Seite, im selben Satz wird aber mit
 * derselben Wiederholungs-/Gewichtszahl auch die andere Seite bewegt. Neues Feld
 * planEx.unilateral (Checkbox "Einseitig/wechselseitig" im Übungs-Editor, direkt unter
 * "Eigenkörpergewicht") verdoppelt jetzt gezielt NUR das Volumen (setVolumeKg(), neu in
 * 04-utils.js) — 1RM/10RM-Schätzung und Gewichts-Rekorde bleiben unverdoppelt, weil die die
 * Kraftfähigkeit bzw. das tatsächlich gehobene Gewicht auf EINER Seite beschreiben, nicht die
 * Gesamtarbeit. Alle ~9 Stellen, die bisher einzeln "Wdh × effectiveSetWeight()" gerechnet
 * hatten (Gesamtvolumen, Monatsbericht, Muskelbalance nach Gewicht, Session-Zusammenfassung,
 * PDF-Export, Live-Anzeige während des Trainings, ...), laufen jetzt über diese eine Funktion.
 * Automatisch vorbelegt (unilateral:true) für die sechs eingebauten Übungen, bei denen der Name
 * es schon sagt oder es aus der Bewegung eindeutig hervorgeht: Ausfallschritte (Kurzhanteln/
 * Multipresse), Bulgarian Split Squats, Kurzhantelrudern einarmig, Bizeps Curls Kabelturm
 * (einarmig), Trizeps Extension Kabelturm (einarmig). Bewusst NICHT automatisch gesetzt:
 * bilaterale Kurzhantel-Übungen (z. B. Bizeps Curls Kurzhantel, Hammer Curls — beide Arme
 * bewegen sich dort meist gleichzeitig, das ist ein anderer, hier nicht angefasster Fall) und
 * die Dualbeinpresse (laut Beschreibung nur "unilateral belastbar", nicht zwingend so genutzt)
 * — dafür lässt sich das neue Kontrollkästchen manuell setzen. Für BESTANDSNUTZER übernimmt das
 * (wie schon beim Kniebeugen-Fix in v82) eine neue Migrationsstufe (plan.schemaVersion < 17).
 * v82: Kniebeugen zählten bisher nur das aufgelegte Gewicht, nicht das eigene Körpergewicht,
 * das bei einer Kniebeuge (anders als z. B. bei Bankdrücken) ja ebenfalls die ganze Bewegung
 * über mitgetragen wird — Volumen, 1RM-Schätzung und Rekorde waren dadurch bei "Kniebeuge
 * (Langhantel)", "Frontkniebeuge" und "Kniebeugen (Multipresse)" durchgehend zu niedrig. Alle
 * drei haben jetzt bodyweightExercise:true (siehe effectiveSetWeight(), 04-utils.js) — das
 * Gewichtsfeld wird dadurch automatisch optional und dezent ausgegraut angezeigt (exakt
 * dieselbe .weight-input-optional-Optik wie beim Rückenstrecker), man trägt weiterhin ganz
 * normal das aufgelegte Gewicht ein, Körpergewicht wird automatisch addiert. Neu:
 * machineWeightKg (nur bei der Multipresse mit 15kg vorbelegt, als "Ungefähres Gerätegewicht
 * (kg)" pro Übung im Editor änderbar) addiert zusätzlich einen groben Näherungswert für das
 * Eigengewicht der Multipresse-Stange selbst — bei der freien Langhantel unnötig, weil das
 * eingetragene Gewicht dort schon die komplette Stange einschließt. Für BESTANDSNUTZER (bei
 * denen diese drei Übungen schon in plan.exercises stehen, sodass die reine Datenänderung in
 * data/app-data.js sie nicht erreicht hätte) übernimmt das eine neue Migrationsstufe
 * (plan.schemaVersion < 16, 02-state-theme.js) — patcht nur die drei Übungen anhand ihrer
 * festen IDs (e26/e30/e61) und nur, falls bodyweightExercise dort noch nicht gesetzt war.
 * v81: Eigene Kardiogeräte. Die Geräteauswahl beim Anlegen einer Kardio-Übung ("Welches
 * Gerät?") und das Kardiogerät-Feld im Übungs-Editor bestehender Übungen waren auf die fünf
 * fest einprogrammierten CARDIO_MACHINES (Laufband/Crosstrainer/Fahrrad/Rudern/Stairmaster)
 * beschränkt — für z. B. ein Assault Bike oder SkiErg gab es keine Möglichkeit, ein passendes
 * Gerät auszuwählen. Neu: "+ Eigenes Gerät hinzufügen" (Wizard) bzw. "+ Eigenes Gerät
 * hinzufügen…" (Editor-Dropdown, als letzte <option>) öffnen einen kleinen Namens-Prompt
 * (openAddCustomCardioMachinePrompt(), 03-input-widgets.js) und legen ein neues Gerät in
 * plan.customCardioMachines an, mit den zwei generischen Feldern "Widerstand"/"Tempo" (gleiches
 * Muster wie die eingebaute Stepper-Vorlage — passt nicht zu jedem Gerät exakt, aber ein nicht
 * benötigtes Feld lässt sich einfach leer lassen). Eigene Geräte werden einmal angelegt und
 * stehen danach bei JEDER künftigen Kardio-Übung zur Auswahl (wie plan.customCategories/
 * customFonts). Damit das an allen ~10 bestehenden CARDIO_MACHINES[key]-Zugriffsstellen
 * (Sätze-Tabelle, kcal-Schätzung, Label-Anzeige, PDF-Export, ...) automatisch mitläuft, gibt es
 * jetzt einen zentralen Umweg cardioMachineConfig(key) (js/data/app-data.js), der zuerst in
 * CARDIO_MACHINES und dann in plan.customCardioMachines nachschlägt — nur cardioFieldsFor()
 * und die Label-Auflösung in kcalCategoryLabel() (04-utils.js) mussten darauf umgestellt
 * werden, alle anderen Stellen griffen ohnehin schon nur über diese beiden Funktionen zu.
 * Verwalten/Löschen eigener Geräte ist (noch) nicht möglich — bewusst nicht Teil dieser
 * Änderung, siehe Kommentar in der Antwort an den Nutzer.
 * v80: Löschen-Buttons in den Lebensmittel-Listen (Suchergebnisse, "Eigene Lebensmittel",
 * gespeicherte Mahlzeiten) standen nicht untereinander, sondern wanderten je nach Länge des
 * Lebensmittelnamens horizontal hin und her — die Sterne rechts daneben bildeten dagegen
 * korrekt eine Spalte. Ursache: .result-main hatte kein flex-grow und schrumpfte damit auf
 * seine Inhaltsbreite; das justify-content:space-between auf .result-row verteilte den
 * verbleibenden freien Platz gleichmäßig ZWISCHEN allen drei Kindern (Text | Löschen | Stern),
 * statt die Buttons geschlossen nach rechts zu schieben. Der Stern war davon nur deshalb nicht
 * betroffen, weil er als letztes Kind ohnehin am rechten Rand endete. Behoben durch flex:1 auf
 * .result-main (schiebt beide Buttons nach rechts) und gap:6px auf .result-row statt
 * space-between (sorgt für den Abstand zwischen Text, Löschen-Button und Stern). Betrifft alle
 * vier Stellen mit dieser Zeilenstruktur gemeinsam, da sie sich dieselben CSS-Regeln teilen.
 * v79: Kennzahlen-Raster im Monatsbericht (2×2-Karte oben: Workouts/Ø Dauer/Gesamtvolumen/
 * Neue Rekorde) lief rechts aus der Karte heraus — die rechte Spalte war abgeschnitten
 * ("1:10:1…", "Neue Rekorde") und das Delta "+1.508 kg" überlagerte den Rekord-Wert.
 * Ursache: .month-report-stat-cell sind Grid-Items und haben damit per Default
 * min-width:auto, dürfen also nie schmaler werden als ihr Inhalt. Da .month-report-stat-value
 * white-space:nowrap trägt, erzwang ein langes Volumen ("141.754,25 kg") eine Mindestbreite
 * über 1fr hinaus, wodurch Spalte 1 wuchs und Spalte 2 aus der Karte schob. Behoben durch
 * min-width:0 auf den Zellen (1fr greift wieder), flex-wrap auf dem Wert (Delta rutscht bei
 * Platzmangel in die nächste Zeile statt überzulaufen), margin-top:auto auf der Beschriftung
 * (hält die Labels beider Zellen einer Zeile trotz umbrochenem Delta auf gleicher Höhe),
 * column-gap sowie einer mitskalierenden Schriftgröße per clamp(). Zusätzlich wird das
 * Gesamtvolumen jetzt auf ganze Kilogramm gerundet angezeigt (zwei Nachkommastellen sind bei
 * sechsstelligen Werten reines Rauschen und kosteten drei Zeichen Breite) — der Delta-Wert
 * daneben war ohnehin schon gerundet.
 * v78: Sicherheits-/Performance-Durchgang. (1) Zentrale esc()-Funktion (04-utils.js) für
 * HTML-Escaping eingeführt und an rund 20 Stellen auf der Trainings-Seite nachgerüstet, die
 * Nutzertext (Übungsname, Notiz, Kategorie-/Split-Name, eigene Schriftart) bisher ungeschützt in
 * innerHTML einsetzten — u. a. exerciseNameHTML() (11a-active-session.js) und die neue
 * modeDisplayLabelHTML() (09a-start-select.js) escapen jetzt zentral, was vorher an jeder
 * einzelnen Aufrufstelle hätte einzeln passieren müssen. Zwei alte Ad-hoc-Fixes, die nur "
 * escapten (nicht aber < / >), wurden durch esc() ersetzt. ftEscapeHTML() (Essenstracker)
 * delegiert jetzt ebenfalls an esc() — die vorherige Implementierung escapte kein "/', wodurch
 * value="${ftEscapeHTML(...)}" an mehreren Stellen aus dem Attribut ausbrechen ließ.
 * (2) Google Fonts: nur noch Bebas Neue/Inter/JetBrains Mono (immer benötigt) laufen statisch in
 * index.html, die übrigen ~30 wählbaren Familien laden jetzt erst bei Bedarf nach
 * (ensureGoogleFontsLoaded(), 02-state-theme.js) statt bei JEDEM Start als ein einziger,
 * render-blockierender Request mit allen Gewichtungen.
 * (3) Essenstracker (js/data/food-data.js + js/15a-d, ~339 KB) und Perioden-PDF-Export
 * (js/16-period-pdf.js) werden nicht mehr statisch in index.html geladen, sondern erst beim
 * ersten tatsächlichen Bedarf per Skript-Injection nachgeladen (ensureFoodTrackerScriptsLoaded()/
 * ensurePeriodPdfLoaded(), 04-utils.js) — analog zum bestehenden Muster für jsPDF selbst. Beide
 * bleiben Teil des App-Shell-Precache unten (Offline-Nutzung unverändert).
 * (4) init() (02-state-theme.js): die 5 unabhängigen Storage-Ladeaufrufe laufen jetzt über
 * Promise.all parallel statt sequenziell. Die bisher 15 einzelnen _xyzMigration-Booleans im
 * plan-Objekt sind einem einzigen plan.schemaVersion-Zähler gewichen (siehe Kommentar dort).
 * (5) Trainingshistorie/Essenstracker-Tage laden beim Start jetzt nur noch die letzten 3 Monate
 * synchron (schnellerer erster Paint), der Rest lädt anschließend im Hintergrund nach (siehe
 * loadRecentSessions()/loadAllSessions(), 01-storage.js).
 * v31: 15-food-tracker.js (2083 Zeilen, eine einzige Datei für das komplette
 * Essenstracker-Feature) aufgeteilt in 15a-food-core.js/15b-food-day.js/
 * 15c-food-add.js/15d-food-stats.js (siehe Kopfkommentar in 15a-food-core.js) —
 * reine Architektur-Änderung, kein Funktionsverlust. Dabei zugleich drei
 * Bugfixes: (1) Fremd-Origin-Antworten (Open-Food-Facts-Barcode-Abfragen,
 * Online-Textsuche) wurden bisher versehentlich über die generische
 * Network-first-Route mitgecacht und blähten CACHE_NAME unbegrenzt auf —
 * neuer expliziter Origin-Filter im fetch-Handler lässt Fremd-Origins jetzt
 * unangetastet durch (siehe Kommentar dort). (2) ftOffByBarcode() (jetzt
 * 15a-food-core.js) hatte kein try/catch um fetch()/json() — offline oder bei
 * API-Ausfall blieb der Scan-Vorgang beim Toast "Suche Produkt …" stumm
 * hängen, ohne dass der Nutzer je eine Rückmeldung bekam; liefert jetzt immer
 * ein Ergebnisobjekt inkl. Fehlergrund. (3) Essenstracker-Suche fand bisher
 * nur Ein-Wort-Treffer ("Hähnchen Brust" fand kein "Hähnchenbrust, paniert")
 * — durchsucht Suchbegriffe jetzt Wort für Wort. Zusätzlich: Essenstracker-
 * Tageshistorie liegt jetzt (wie der Trainingsverlauf) in Monats-Chunks statt
 * einem einzigen Blob (siehe loadAllFoodDays()/saveFoodDayChunk(),
 * 01-storage.js) — ein einzelner geloggter Bissen serialisiert nicht mehr
 * die komplette Ernährungshistorie neu.
 * v30: Essenstracker-Suche priorisiert jetzt bereits getrackte Lebensmittel (ftFoodUsageCount,
 * food:usageCount, hochgezählt in ftAddEntryToMeal()/ftApplySavedMeal()) — sie erscheinen bei
 * einer Suche immer vor noch nie getrackten Treffern, sortiert nach Häufigkeit, auch wenn ein
 * anderer Treffer textlich besser zum Suchbegriff passen würde (ftRankFoods(), gilt auch für
 * Online-Suchergebnisse). lastAmounts/usageCount jetzt zusätzlich Teil von Export/Import.
 * v29: Essenstracker merkt sich jetzt pro Lebensmittel die zuletzt verwendete Menge
 * (ftLastAmounts, food:lastAmounts) und schlägt sie beim nächsten Hinzufügen als Vorbelegung
 * im Mengen-Modal vor, statt immer starr 100 g bzw. 1 Stück — funktioniert für Gramm- UND
 * Stück-Mengen (z. B. "1 Scoop"), aktualisiert sich bei jedem erneuten Hinzufügen/Bearbeiten
 * auf den zuletzt eingegebenen Wert.
 * v28: Essenstracker — unbekannter Barcode öffnet jetzt direkt das Formular für ein eigenes
 * Lebensmittel (mit Hinweistext + Barcode vorbelegt) statt nur "Produkt nicht gefunden" zu
 * melden; beim nächsten Scan desselben Codes wird er automatisch erkannt (food.barcode-Feld,
 * ftHandleScannedCode() prüft zuerst lokal). Dabei außerdem einen Wettlauf im Overlay-System
 * gefixt: wird ein neues Overlay sehr kurz nach dem Schließen des vorherigen geöffnet (genau
 * der Fall beim sofortigen Erkennen eines bekannten Barcodes), konnte der verzögerte Aufräum-
 * Timer des alten Overlays das neue kurz danach wieder löschen — neuer Generationszähler
 * (ftOverlayGeneration) verhindert das.
 * v27: Essenstracker-Bugfixes — (1) CSS-Kommentar enthielt versehentlich einen Kommentar-
 * Endemarker mitten im Text, wodurch der Kommentar vorzeitig endete und .date-row samt Folgeregeln vom Browser verworfen
 * wurden (Datumszeile lief nicht mehr als Flexbox, Kreise in der Kalenderansicht sahen kaputt
 * aus). (2) Sheet-Positionierung bei geöffneter Tastatur auf dieselbe Höhe/Top-Technik wie
 * wireViewportAwareOverlays() umgestellt (vorher bottom/max-height-Neuberechnung, die bei der
 * Android-Tastatur-Animation sichtbar nachfederte). (3) Essenstracker-Zahlenfelder von der
 * globalen Scroll-Rad/Ziffernblock-Umschaltung ausgenommen, bekommen jetzt immer die normale
 * System-Tastatur. (4) ftOffSearch() (Online-Textsuche) cachte Ergebnisse bisher nicht in
 * ftOffCache — Klick auf ein Online-Suchergebnis oder dessen Favoriten-Stern tat dadurch
 * nichts, da ftGetFoodById() das Lebensmittel nicht wiederfand.
 * v26: Essenstracker-Statistiken ergänzt (Tippen auf die kcal-Zahl → renderFoodStats() in
 * 15-food-tracker.js) — Balkendiagramm kcal/Tag (Woche/Monat/Quartal/Jahr), interaktiver
 * Makro-Donut mit Lebensmittel-Aufschlüsselung, Monatsübersicht-Karte unter "Monat".
 * v25: Bugfix Essenstracker-Mengen-Modal — .qty-input hatte kein min-width:0, wodurch der
 * Zahlen-Input in der Gramm/Stück-Zeile nicht unter seine Browser-Mindestbreite schrumpfen
 * konnte und den "+"-Button rechts aus der Sheet-Karte herausdrückte (musste gescrollt
 * werden). Zusätzlich: Mengenfeld leert sich jetzt beim Antippen statt den vorbelegten Wert
 * stehen zu lassen, Suchfeld im "+"-Sheet wird beim Öffnen automatisch fokussiert.
 * v24: Essenstracker-Feature ergänzt (js/data/food-data.js, js/15-food-tracker.js neu in der
 * Precache-Liste) — standardmäßig ausgeblendet (Einstellungen → Allgemein), siehe
 * isFoodTrackerEnabled() in 07-home.js.
 * v11: Icon-Dateien bereinigt (icon-192.png, icon-512.png, icon-512-maskable.png) — die
 * gestrichelten Führungslinien, die versehentlich mit ins finale PNG exportiert wurden (sichtbar
 * z. B. in icon-512-maskable.png), sind entfernt. icon-512-maskable.png ist jetzt außerdem
 * echt randlos (voller Bleed bis zum Rand, keine abgerundeten Ecken mehr eingebacken — das ist
 * für "purpose: maskable" Pflicht, siehe manifest.json), icon-192.png/icon-512.png haben jetzt
 * echte Transparenz an den abgerundeten Ecken statt der vorherigen festen weißen Füllung.
 * Da sich die Bilddaten unter gleichem Dateinamen geändert haben, MUSS CACHE_NAME hier
 * hochgezählt werden — sonst bliebe der Service Worker für immer bei den alten, fehlerhaften
 * Icon-Bytes (Cache-Storage vergleicht keine Inhalte, nur ob der Precache-Schritt bereits lief).
 * v10: install() cacht die App-Shell jetzt fehlertolerant (Promise.allSettled statt
 * cache.addAll()) — vorher hätte eine einzelne fehlende/falsch benannte Datei (z. B. beim
 * Hochladen vergessen) die KOMPLETTE Installation des neuen Service Workers zum Scheitern
 * gebracht: kein Update-Banner, keine Fehlermeldung, der Nutzer sieht einfach weiterhin den
 * alten (oder im schlimmsten Fall gar keinen funktionierenden) Stand. Jetzt wird jede Datei
 * einzeln geholt; eine einzelne fehlgeschlagene Datei verhindert nicht mehr, dass der Rest
 * der App-Shell gecacht wird und das Update ankommt.
 * v9: Übungsbilder liegen nicht mehr als Base64 inline in js/data/app-data.js, sondern als
 * eigene WebP-Dateien unter assets/exercises/ (js/vendor/jspdf.umd.min.js bleibt ebenfalls
 * im Precache, wird in index.html aber nur noch bei Bedarf per <script> nachgeladen statt bei
 * jedem Start geparst, siehe ensureJsPdfLoaded() in 04-utils.js) — app-data.js schrumpft
 * dadurch von ~690 KB auf ~130 KB, was den allerersten Parse/Boot spürbar beschleunigt. Die
 * neuen Bild-Dateien werden unten in der Precache-Liste geführt, damit sie wie bisher auch
 * offline verfügbar sind (zusätzlich ohnehin cache-first dank .webp in
 * CACHE_FIRST_EXTENSIONS).
 * v8: Versionsbump (Wochen-Bucket-Fix Monatsbericht/-übersicht: 05-calendar.js).
 * v188: Performancemodus: in der ersten Einheit nach ≥ 14 Tagen Trainingspause keine
 *       Steigerungs-Vorschläge.
 * v7: Versionsbump (Zurück-Stack-Fix beim Farbwähler: 09a/09b/10).
 * v6: Versionsbump für das "Aktualisieren"-Banner (index.html, 04-utils.js). Dieser
 * Wert MUSS bei jedem Deploy hochgezählt werden — der Browser erkennt einen neuen
 * Service Worker ausschliesslich an einer byteweisen Änderung von sw.js, und ohne
 * neuen Worker erscheint das Update-Banner in der App nie.
 * v5: 08-stats-progress.js, 09-start-select.js und 11-active-session.js waren
 * an der Größengrenze für vollständige Datei-Downloads und wurden je in drei
 * Teildateien gesplittet (08a/08b/08c, 09a/09b/09c, 11a/11b/11c) — inhaltlich
 * unverändert, nur andere Dateinamen/mehr Dateien in der Precache-Liste.
 * v194: Durchsicht Dez. 2026 (18 Punkte, je ein Commit): laufendes Training geschützt, ISO-Wochen,
 *       Körpergewicht im Volumen, Zurücksetzen mit Auswahl, Widget nur mit Schlüssel, einheitlicher
 *       Seitenkopf, lesbarer heller Modus.
 * v195: Android-Widget entfernt (kein Senden von Tageswerten mehr).
 * v196: Essenstracker: Essensliste (JSON) einfügen, neue Datei 15g-food-json.js.
 * v197: Stil „Weich“ neu aufgebaut (css/soft.css): ein Material, vier Höhen, Orange als Füllstand.
 * v198: Essenstracker: Tageswechsel als durchgehende Bewegung, Nachbartag beim Wischen schon sichtbar.
 * v199: Rot/Grün bei Kalorien richtet sich nach dem Tagesziel, Körpergewicht ohne Wertung.
 * v200: Essenstracker: eingefügte Gerichte stehen unter „Zuletzt“ und in der Suche, ein Tipp trägt sie erneut ein.
 * v201: Essenstracker: Der laufende Tag zählt erst ab dem nächsten Tag in Durchschnitten mit.
 * v202: 31 Übungsbilder freigestellt (gleiche Dateinamen, neue Bilddaten), lesbare RPE-Farben im hellen Modus.
 * v203: App-Symbol passend zu Stil und Akzentfarbe (js/23-app-symbol.js, manifest.json wird hier angepasst).
 * v204: Eigene Dialoge im App-Design statt der Browser-Fenster (js/06b-dialog.js).
 * v205: Essenstracker: Essenslisten können Vitamine und Mineralstoffe mitbringen.
 * v206: Laufendes Training: Verschieben der Übungen mit spürbarer Vibration, Zielmulde und weichem Ablegen.
 * v207: Essenstracker: eingefügte Einträge stehen nicht mehr in „Zuletzt“ und Suche, stattdessen das passende Lebensmittel mit Menge.
 * v208: Online-Suche: Marken als Liste lassen die Suche nicht mehr hängen, zweiter Server springt nach 2,5 s ein, Zutaten-Fenster suchen erst auf Knopfdruck.
 * v209: Latzug: Bild im Bild-Popup zeigt die Bewegung als Animation (assets/exercises/anim/, wird erst beim Ansehen geladen).
 * v210: Trainingsdetail: Datei-Export mit Pfeil nach unten, ganz rechts, leicht ausgegraut.
 * v211: Stil „Weich“: Akzentfarbe wählbar (js/02b-soft-accent.js), App-Symbol in derselben Farbe.
 * v212: Übungsstatistik: drei Auswertungen oben, der Rest hinter „Mehr“.
 * v213: Einstellungen: Übersicht mit Bereichen, Suche und Erklärungen, Pausentimer ohne Trainingstools.
 * v214: Essenstracker („Weich“): fester Knopf unten mit Menü für Suche, Barcode, gespeicherte Mahlzeiten und Essensliste.
 * v215: Essenstracker: Mahlzeiten per Foto (js/15h-food-photo.js, Server in worker/).
 * v216: Essenstracker: Essensliste in eigenen Worten schreiben, Auswertung über denselben Server.
 * v217: Essenstracker („Weich“): Mahlzeitenliste ruhiger, Kalorien rechts als Spalte, flaches Plus, ohne Pfeile.
 * v218: Essenstracker („Weich“): Supplements unter eigener Überschrift in einer Reihe.
 * v219: Trainingsplan bearbeiten: Übungen und Muskelgruppen verschieben wie im laufenden Training (Vibration, Zielmulde, Mitscrollen).
 * v220: „Weich“: lose Texte aufgeräumt (Info-Fenster, Statistik-Auswahl, Performancemodus, Trainingstools, Bewegtes Gewicht); Gewichte ohne Rechenreste.
 */

// <Prüfsummen> erzeugt von tools/offline-liste.js, nicht von Hand ändern
const BUILD_STAMP = '02.01.27, 13:27';
const CACHE_NAME = 'trainingsplan-cache-26fcfb411215';
const FILE_HASHES = {
  './': '057d52f725b4ec2f6012b9918fe52cd2e852100887b7a098b5e7289ecc23f4c8',
  './index.html': '057d52f725b4ec2f6012b9918fe52cd2e852100887b7a098b5e7289ecc23f4c8',
  './manifest.json': 'ccf074530967e782bb68a19f9d1fcf7f8b758b37e4cdc33b29247031d9b9646e',
  './css/styles.css': '5ac195422aa9f426750eeb5c5c6e19eda1e412aa94ef056589a4192dffb07077',
  './css/soft.css': 'b076f0269591e60898b45608174e681d3e2860164ce506cd07e0e927c8958b35',
  './js/data/app-data.js': '398987af5d0a5b72485327f5d155e2b35f85450307a32facd92b5c06fecef8fd',
  './js/01-storage.js': '41140f0f3948f77b4392debdb7d5260071a116b5d1752f9b4923b5983b64b5d7',
  './js/02-state-theme.js': 'a146709fef3bf03a5ce0ead88f44208fb6847198050de4aa7a48c39494a8633e',
  './js/02b-soft-accent.js': '1eea310059871efb6a690fa5b2f4aca8884d796988c13ced0dfaf811b5362851',
  './js/03-input-widgets.js': '49236bf6f4ec8869c73af62aab1a67275dca583f44562b788a9660737f794234',
  './js/04-utils.js': 'fab2443728578ec905cc361d3fb9276e79a85f6edf8fcc1dabe0b7de61f304dc',
  './js/04b-cardio.js': '227c8b583dfab5b510d5d796d3cc2ba0f1566a3ed67b073e0a7aee176f8f6c56',
  './js/05-calendar.js': '55cf3a67885ec6b0e0721d91d00e25a6ce36be2ce72d417e52c53454e430db79',
  './js/06-navigation.js': '0e545f70ffb160f20f3f5049cdd938836755811a418a8b726ee5849797e23366',
  './js/06b-dialog.js': '8952e3cd58f8617ccaf331d589ca3ab5802faf42d9fb4607b14a6a68777eb034',
  './js/07-home.js': '7b1136ddabca6b1e2a9073c5e3badf92ae37807cee252cdc1c5eb3bdc36fb62a',
  './js/08a-stats-progress-charts.js': 'aeba28c424be575044eddbb45d6b48c810477f0c78f843a4c3a8dbc6fcffbd41',
  './js/08b-stats-muscle-balance.js': '6de09f89e39c7b10d2d873971aeed7659c11e57e3712eaa1a35eb5aa502a7406',
  './js/08c-stats-progress-list.js': '3186d65161a8513a474e1cfca0fa045c2ac75b4c5030a6f527db0a0eff180816',
  './js/08d-stats-dashboard.js': 'bb5d0c2c1cd2cf17b6c88ee21959ff6e54318a04f16b37cde8b981e5604a7bdc',
  './js/08e-stats-dashboard-food.js': 'ff30d1c49d43303d7c47d78d48adfa83b4e5b57a08109d8f0a18fb17b2ea4c0e',
  './js/08f-stats-detail-ui.js': 'fcf667cc1189fdbae80c452dbe5d1126d7d591c0e7bbfac3dc71a76d3ab55a60',
  './js/08g-stats-cardio.js': '19cd0633aa1cdd85663846c5be31ad059eaacfd473818ddae9405e6999197371',
  './js/09a-start-select.js': '465ec382307a698bd956253c978b5e32366b99c326bf7b9a729e477aceeed380',
  './js/09b-start-select-mode-settings.js': '4d985e03ff8783d02d4136185f9edf6a81884a907a184c6212306f4396398c96',
  './js/09c-start-select-tiles.js': '23863552112275e6da21c27de9cf25e9467083947263140e3a86638834c0165a',
  './js/10-plan-settings.js': '1f5992da12e978648012d9a40d2cc09cb3efc63d4787c6b30056201760aa8f82',
  './js/11a-active-session.js': '13f29ec681fa9c0cde56ce266e0f9dd59d63d4bce55f035af76712761318043b',
  './js/11b-active-session-render.js': '77573cc513d6018a6fb89a08002ee95c13fe5e7098119243f2dccc0a5d91b5a6',
  './js/11c-active-session-rest.js': 'b619b552560ec8a833de8a53241f5da45c1bb69964950c90077d51e8948a3cfb',
  './js/11d-rest-liquid.js': 'f1d23377299f7531856af8c04e98df4eaff24d48c2bf6b66515b7d1cb12671ff',
  './js/12-session-summary.js': 'e133e42139304a32f37fb0c07fbac233ac08bafc3f1f6175ee1836845cce0fc9',
  './js/13-session-detail-pdf.js': '9f7196ec398161499fdb6a9453eeb4870aefc0f3302f6832ab476597e0ee872d',
  './js/data/food-data.js': '3048692cad36ab83f958365a0be0a18db91e1a3706346563fe86102d72aeadfc',
  './js/15a-food-core.js': '186f106cd19fc50ad2ada505a22a14fa20f1bcf19799caa047e38be08fa0d320',
  './js/15b-food-day.js': '9c6d62586099dfc098826fe3fa075e0d501bc1402198fe6dcb5e515f911a9310',
  './js/15c-food-add.js': '3b9e0869493839222b7cbb58d296e5723879382fcb00de93d51eb8cd21f4326e',
  './js/15d-food-stats.js': '42eaa688bba9d03f9ec0f17e9c9ef1586d541a7e9176785c0b706ab2e7a80198',
  './js/data/micro-data.js': '10018e47c2038a0e1dd02b23e945a7e17d2ec89929fd21001eab0a8a3685c4d9',
  './js/15e-food-micros.js': '5f7f4280812af9e71c5386d43f458555a16062b01c527f914e415c60e7f44579',
  './js/15f-food-supplements.js': 'abe82517a302dcffe8eb20731831ee81fbcd1ee0af80aab1358a6792149103a6',
  './js/15g-food-json.js': '4aac0ae81ef6697ad4aab8fc3732aec0bed85d4b1d70e26217efc16061779813',
  './js/15h-food-photo.js': '1c69c25d98fd1a11a8115eddccbdef40d60041c9ecc1187fb026854b8b26a651',
  './js/15i-food-stock.js': '674f2b40280e897dc6e6d17dd750c422c1f85310457ded8356a1a0c00afb125a',
  './js/16-period-pdf.js': '705bf651297ed71ee32ac5b00b8a198b52871c0cc0a24d272d9a4d402432c3aa',
  './js/14-app-init.js': '13ea3951de3263a11236db012e6fbe43c59f7351eb9d64eee74787ccc007b5c1',
  './js/17-tutorial.js': 'a91028f5c724fc4c73e6e52dec43c52181b1d56be22eb79d57ff46e20b282ec1',
  './js/18-stats-report-pdf.js': '4a8a1cc8bb3872810e6b8b876a051578dd06c0ed46ac88674d040b0797f4d2e5',
  './js/19-pdf-documents.js': '1c97fd473f79e6734bbb68d4381b95bb8eb4eea8b900e947baf1515a5b72f0ee',
  './js/20-installhinweis.js': '418a3cabcf8680b6cd8836fcfe4929291691ce9609e23b37f2c847f6a8228790',
  './js/21-soft-ui.js': 'd480100a568ed108055ad25e8873f6ed23daac68918d4fa501cbcdb2fc12d0eb',
  './js/22-gyms.js': '4f673b29db9cc72615c9f4ac112546be4b7c631eba5e420fb176edf1add72d1c',
  './js/23-app-symbol.js': 'e8d96b47320b1570909be88b84c43985a03d6730c790ca9cc7ff2d321253cc52',
  './js/vendor/jspdf.umd.min.js': '98ccf17aa10c20bb1301762618fcc9b6ab3a4e7f26b6071d64d0b41154df3875',
  './assets/soft/taste-minus-hell.png': '5e7c51b1d2c9ae01d747f0780c8007443ee3e8c3a34c29aac76fdcb28ad84103',
  './assets/soft/taste-minus-hell-gedrueckt.png': '12a2a838832e1194259e32ffd88f62498dfa57bc672f6b34847d1517123494f2',
  './assets/soft/taste-minus-dunkel.png': 'a84e2c0b72163abb391dcdfe589cba893fce2e5fb9380fd1ee2cfa7e65565fb0',
  './assets/soft/taste-minus-dunkel-gedrueckt.png': '28f1988b107f0dec92b269780fdc596a2705cbfc88805cefb795c2a80c80e24c',
  './assets/soft/taste-plus-hell.png': '46f09c09265384195c3638be2a7a2d740778f7be982bbac6e720065dd3ff6837',
  './assets/soft/taste-plus-hell-gedrueckt.png': 'e94bb3c9df23689f8b576b4a11791bcd9a690e1e126e784751184ad2aa3d22b9',
  './assets/soft/taste-plus-dunkel.png': 'a9e3b8e0ab8a2aa8c45ae1ad2dd7c4ebbaa6b4bf6467eb8fdb18ae77cf82c560',
  './assets/soft/taste-plus-dunkel-gedrueckt.png': '25c05eafa5a22aec937e4876aa67947b8119b9faca1cf496f2adcf7ef8b5c7fb',
  './assets/icons/favicon.png': 'c40d5e0be9ea181540d6bfcedabc0f0b92f11f6fdc3873e6eb8051a7fcc83495',
  './assets/icons/apple-touch-icon.png': 'ffeef8b5217227e4833ade47f49e959f0358fac7b55fd26c41b7364d376a5650',
  './assets/icons/icon-192.png': '12aa69e13b8c7f8c616e3de8f1aedbaf86794ea1d3d0d4ee7499a6c9ce5c7e3d',
  './assets/icons/icon-512.png': 'fada0778106541e81a891d30c432357fc592897e2b47a5e85a6e40ed2a5d1c6b',
  './assets/icons/icon-512-maskable.png': '37e87664ae29d3fe4fcfd589ce87a4bd4e6477f4b7733f763d02191f5a9f8e76',
  './assets/icons/fork-knife.png': 'f0a9cc2204d6a548195032a58e8e2f2cbd072be07bf91169405e226cbfd9d08c',
  './assets/exercises/e1.webp': 'c70445c2e5846c646cca7ae53bd67ca941d1db00ba7334ff3c4d6d40fc0f2135',
  './assets/exercises/e2.webp': '4eb26a005d79328d42073cafd5b20db9c030cc9045dc91d6505dc56540a498f1',
  './assets/exercises/e3.webp': '637ec033ae5dd2d59b8da702cdb62dfa7c8ab4f6f2d1340d4a187f9e7c31d85a',
  './assets/exercises/e4.webp': '45bb80f4adb8b7f4bebab05cc47ecaa781f700f91f490c7ed078f09e6a706852',
  './assets/exercises/e5.webp': '73b3f9a3ed874c8a374eec338e37795e5c2c76578aaeb7e3b2ffc67919b9f24f',
  './assets/exercises/e6.webp': 'c96e7dece1afac32ac43f8b4c1f821f827c1fbcc2132a4a2f4da398343120aca',
  './assets/exercises/e7.webp': '2591618fc9311c1f3d90addf16aa16af05f03ba75028e0df949a589d01bafe6b',
  './assets/exercises/e8.webp': '2e8769e4caa9fce5715eea7dc26c4830942ebd9f8a9dd046c51c1f8175734a10',
  './assets/exercises/e9.webp': '2f3afd5d3fbbd48b09cd2eb88c04673bc941164975603ffa285180c027d45323',
  './assets/exercises/e10.webp': '376fbb9a28b3e566e60e2ac08d4cf13850662f760c5a47074caa0ab3eea67fc2',
  './assets/exercises/e11.webp': '44200d1f62a1bb44f1a545881a50210b295b8584231f12176453f4d6008905a2',
  './assets/exercises/e12.webp': 'fe07000d07d0bdd4ce4fbb570d0ae6c828392610b4d719b52e1c25e34ac51463',
  './assets/exercises/e13.webp': '3a49f2192ecf6207485bf05deb3bfbf66cac2e258d284ae0ad3fc1e75e1aae69',
  './assets/exercises/e14.webp': '10c260bc0206b990205535efb71c053286831143995fe7a0abafc76ff2fa88f6',
  './assets/exercises/e15.webp': '09234a1a5ab57efa8f4e9777506d5df313265b1e8d7a44fd24778e05f2d77a4b',
  './assets/exercises/e16.webp': 'be3ed94b77b25806da9cf90d1948dce27dea27e0c4aa754f514549d0a0b9b6f6',
  './assets/exercises/e17.webp': '719173ee327f1729d64bb50f7ecf2336d093237c1bb9bee8d303bcea337533de',
  './assets/exercises/e18.webp': '3f2766e875ef5dab50c4acdacd8e14d42c6e44f5d7e331a5dd19bfac77bb4cd0',
  './assets/exercises/e19.webp': '16195be547f1bf160c735f9e4a9a18d41ae6dcca4822ab8aab81d7fc770a9749',
  './assets/exercises/e20.webp': '7b8410a832b84da228b41be3c12b0c268ea86617bd9f13be12aed2483b8788b0',
  './assets/exercises/e21.webp': '5776528843574ff474eecde0a186393bc900e2ad99a7561080a77c5c7625799d',
  './assets/exercises/e26.webp': 'b4b16f6080dc13fa41f4894268bef04d939f5fcceea9a1c7e1e856406d78e268',
  './assets/exercises/e28.webp': '47dc022e1dcb06f19f37eed93fc49af7004cc61368763cd2f66e751280884491',
  './assets/exercises/e30.webp': '2ed40dea84647f9cdd2a2cde2e3f94eb482a4ba054d9f8f09fcb405c8d1c9a55',
  './assets/exercises/e78.webp': '535e7fb00b29c40afe45fab1201c20c3a7ef2b7d123a505f7e8b576c49adf430',
  './assets/exercises/e79.webp': '46af9d1a912fa2eed36c68e2508677c6cfe68979919ebc8d45222d5d56887e13',
  './assets/exercises/e80.webp': '2874eeabcdda2206658a66222a998c50874abbb6eb8af6a39c4646b9b319d67e',
  './assets/exercises/e81.webp': '3585905482ca83de5201ebd9bf93d69886ae3922fb610d1e8d8e66a9ad2d3143',
  './assets/exercises/e82.webp': '90ce25fd4fc43b72cb61af629065a311ae11f08f39594f8eaf97d9f020d020b7',
  './assets/exercises/e83.webp': '79f67326430c17eb116eed7b5f8f26d8add6ddbe0e7aa9443ad486c35ffc3780',
  './assets/exercises/e84.webp': '14bfa0d80754afd9da271e2281fe51f00cb0f48f56fd04da77e69b7c04f27e15',
  './assets/exercises/e85.webp': '96c760a2cf636dc90b8bc4f7be058cafc931b503224c089b9c7d2203b4e3643e',
  './assets/exercises/e86.webp': 'f98b8c8df3021de7e6223b18eb39c2554bc67dc67902bb37eb39e790bf0697df',
  './assets/exercises/e87.webp': '9c02eb0c8ce0a6069aa9f3bcefeb1a4558afc46bc882a7bc5a81a176afd8ec19',
  './assets/exercises/e88.webp': '312bb9b41a8e1e94cb8a68d47b9662e387e883e760a40a142c93e269b71d8b8d',
  './assets/exercises/e89.webp': '3c0c79d6a73719ab5fcd5f663906e5fb974f02ab94ab975442d32a5e2bc27513',
  './assets/exercises/e90.webp': 'a2e24d0aed39939c3100cccb5c182e20cb21b12e2fbdc9436f8b2c1fb4b262f3',
  './assets/exercises/e91.webp': '300b46abd263945e0391d8e09b805cba9cc9bb4fb5e2602fc9a471492626287a',
  './assets/exercises/e92.webp': 'e276773e7b51915746aa56d14fe7f26d479fc27c8a4630c8620e0835dae7539f',
  './assets/exercises/e93.webp': '341e8d3c96c8974671d036e8bf3228d1cbe7458645505b5a7b15b9549c0739da',
  './assets/exercises/e94.webp': '1521724ed152dfe6c5492bf0fe18a2c8f93bb81cd2b87e81783fb9163f39eb3e',
  './assets/exercises/e95.webp': '32446c34eed5a72a4fdff1244816c97f19be959c635c94a737da49a78b11f3b7',
  './assets/exercises/e96.webp': '06cf4709cf775bf27f08ddc46f6e56c97c167dde95f04ab4a253c4608aac5c9b',
  './assets/exercises/e97.webp': '3dc1de5fc2919e145b0403a6eae9ebc47d448263c99b83eaee74096f3521de57',
  './assets/exercises/e98.webp': '8761609f99025953fd69fe41c3f71aa2a243152ba00e430170d49c8f502bfb12',
  './assets/exercises/e100.webp': '678b3c793f27287b0298378622189742c9628026c015ed58299a5bb3d9dae7ee',
  './assets/exercises/e101.webp': '6204811e2934acc50c1ddcff292d7e066b005d33dc599b3457aff46ad099ace1',
  './assets/exercises/e102.webp': 'ef069f2efc312bbb712af98047e607cc582f28e0566d16a6ec550af6c623710b',
  './assets/exercises/e103.webp': 'd1ac2f971c0c5f82ad6ca54168f6a7d49912af500e47fc48d6de0e3c1460fb32',
  './assets/exercises/e104.webp': 'b2b10a10f8270fbaf408fd90f8406a65014edee5025f5485582668c517a1325b',
  './assets/exercises/e105.webp': '2df7b35208493122a804183a5e486fb6d8df36cbcb14a02c1744cb0da05e4cf2',
  './assets/exercises/e106.webp': 'daa3ff7ab89ad6534952ac7cbbb9e835f44bfa84627a8522ceba147faff1d44b',
  './assets/exercises/e107.webp': 'db6e2ffd9f229e1bf8a873950ecd52d37704ebeac2abc89427fed354ba58857a',
  './assets/exercises/e108.webp': '1a53a346b61be56f3694c571a8cf38afae1cb27ecaf8fe1924661c8c9a5ba306',
  './assets/exercises/e109.webp': 'b274bdfd9ba7eecafd6d4baff11d2076b564143851f55638b1f8a56c8a602d17',
  './assets/exercises/e110.webp': '2ecdda3ae2d3778883736dc469bbbbe3eace518c64747f972237377cd5dcb6d1',
  './assets/exercises/e111.webp': 'fb922724437e99dedb08109b4b4f9968ffcff8aacc7baa7de25e0414e00de35c',
  './assets/exercises/e112.webp': '7426cd9d1340af983c459a5b70c62e93d21715778d68496f81a1e7340fc7a119',
  './assets/exercises/e113.webp': 'eac30484f57d2fa587e8fd25c8c713d32ed167c6b79689bec41e31d03b582c62',
  './assets/exercises/e114.webp': '1d3dd40495e0d5abac83ca06037d6498044728af5a58b983d1996861a4ae7802',
  './assets/exercises/e115.webp': '97183d3761a05748af55addecd18ff2eb36a06a6246998eae07cb96faf614457',
  './assets/exercises/e116.webp': '1c7f5b4f288559cccbdc92932f1abd5c08ebcd50adeb6e64b74b8cd06703f58d',
  './assets/exercises/e117.webp': '5ec6be108dedc8f5a347a17552aa5a447c02463453da4ff7d8ed854450188705',
  './assets/exercises/e118.webp': '64f0b3f0d547214f2fb54288541b4eb457f2456d6dab803735d83ee49b814567',
  './assets/exercises/e119.webp': '5edd248c4e4adf6a6194833db0a904f75bb2bc591c9881805498c63eb793cf65',
  './assets/exercises/e120.webp': '95d78675572a17d0144dd130bbe2bcaf4f3a77563b7062a170def5fca6c9b0e6',
  './assets/exercises/e121.webp': 'd8dc0e007a5db469f29999a31849f43ad6754689166c42157329d29190223d6a',
  './assets/exercises/e122.webp': 'd06bc93b2adc023852104e10550de73f527465265f5ec57724364b61b1dcbdea',
  './assets/exercises/e123.webp': 'f165589fc6e3987926e42c70f1b9b44afc0ecd1628bf022b082f15a8ee71bd73',
  './assets/exercises/e124.webp': 'ed126a2f74171e646c338b24957af86dadbdee5573b4f25094c5f85e768eedc4',
  './assets/exercises/e125.webp': '5ba822c0dcb7f2c33d27e1f3eaadda41ec74697116b238ad6f5fadf85e18d79a',
  './assets/exercises/e35.webp': 'f07fc5da5cbd22158d6900534726c9b2e67851e410861eaf6a6dfdeabed319d3',
  './assets/exercises/e38.webp': '03ae6f7b1c8af36ee16d7a5a727a50e609d54fb45f8e77564cb288d7ff2d4442',
  './assets/exercises/e41.webp': '014da03b9a8aec973ecb6ac5193c2a936a34424dfd88cdddad12d01e54ff2647',
  './assets/exercises/e45.webp': 'ec7580a7c3b9ebb8ccd94ce4af53671a9131a81dc62d3a0ea5c3e677969b871f',
  './assets/exercises/e47.webp': '3f7bd53db58f7a492fa49cc48dd493f26caf212d9ccd89916c75feb835fdf345',
  './assets/exercises/e52.webp': '299dd7171967d8cf735e13988f164a23f530ec3ca76e7956beba88b36d3da03f',
  './assets/exercises/e53.webp': '2ab7165d175824aa69b5a29abf4acc98781b5f6ef1292c2215deffdcde042f26',
  './assets/exercises/e54.webp': '519814f332681b908cc91412cd6580586741b1aa195b30c7ef7559648290e9ea',
  './assets/exercises/e60.webp': 'f9b73f85101165968cef96dc75779d06b2f6f25615d2e45e7c8a871c683381cc',
  './assets/exercises/e61.webp': 'df7f34777aa109563a64211ed34643cd95eea13c6f2039a314d62f274656c561',
  './assets/exercises/e62.webp': '6c6db960e61d9b5ca164270254a33ffa6fd982a4212845d902dbd8a0148a1367',
  './assets/exercises/e66.webp': 'e0d0df3ca2b90cb732d4ee1826bee8fb94bf8b5997bdc1b4dde19346a134069b',
  './assets/exercises/e69.webp': '8ff55e197f1c7006fc39f2ded427ae96483975c6ac293f0805884439a95b93df',
  './assets/exercises/e71.webp': '813cdec3280a84846e7aa2ab4b7a0863899a53775a32e44f15c557af8b063e8e',
  './assets/exercises/e72.webp': '919302a8555068fc1ce50b84d06cbd61c9c54deef6c54d46bb355f922868bf2b',
  './assets/exercises/e73.webp': '7fe8d3e324c895a94e47179b5c8a0cb201dbe082d205a6e94f8e1c095eaa763b',
  './assets/exercises/e76.webp': 'e4f4177e87a2909d0aca4b1751db1d9e8658b972735db14c3f968eb1b1fa6f15',
  './assets/exercises/e77.webp': '96a4909d2ca57d3ea0759353533af489c3fcf5dbbcd1471630fe56eb8586b404',
};
// </Prüfsummen>
const FONT_CACHE_NAME = 'trainingsplan-fonts-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './css/soft.css',
  './js/data/app-data.js',
  './js/01-storage.js',
  './js/02-state-theme.js',
  './js/02b-soft-accent.js',
  './js/03-input-widgets.js',
  './js/04-utils.js',
  './js/04b-cardio.js',
  './js/05-calendar.js',
  './js/06-navigation.js',
  './js/06b-dialog.js',
  './js/07-home.js',
  './js/08a-stats-progress-charts.js',
  './js/08b-stats-muscle-balance.js',
  './js/08c-stats-progress-list.js',
  './js/08d-stats-dashboard.js',
  './js/08e-stats-dashboard-food.js',
  './js/08f-stats-detail-ui.js',
  './js/08g-stats-cardio.js',
  './js/09a-start-select.js',
  './js/09b-start-select-mode-settings.js',
  './js/09c-start-select-tiles.js',
  './js/10-plan-settings.js',
  './js/11a-active-session.js',
  './js/11b-active-session-render.js',
  './js/11c-active-session-rest.js',
  './js/11d-rest-liquid.js',
  './js/12-session-summary.js',
  './js/13-session-detail-pdf.js',
  './js/data/food-data.js',
  './js/15a-food-core.js',
  './js/15b-food-day.js',
  './js/15c-food-add.js',
  './js/15d-food-stats.js',
  './js/data/micro-data.js',
  './js/15e-food-micros.js',
  './js/15f-food-supplements.js',
  './js/15g-food-json.js',
  './js/15h-food-photo.js',
  './js/15i-food-stock.js',
  './js/16-period-pdf.js',
  './js/14-app-init.js',
  './js/17-tutorial.js',
  './js/18-stats-report-pdf.js',
  './js/19-pdf-documents.js',
  './js/20-installhinweis.js',
  './js/21-soft-ui.js',
  './js/22-gyms.js',
  './js/23-app-symbol.js',
  './js/vendor/jspdf.umd.min.js',
  './assets/soft/taste-minus-hell.png',
  './assets/soft/taste-minus-hell-gedrueckt.png',
  './assets/soft/taste-minus-dunkel.png',
  './assets/soft/taste-minus-dunkel-gedrueckt.png',
  './assets/soft/taste-plus-hell.png',
  './assets/soft/taste-plus-hell-gedrueckt.png',
  './assets/soft/taste-plus-dunkel.png',
  './assets/soft/taste-plus-dunkel-gedrueckt.png',
  './assets/icons/favicon.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
  './assets/icons/fork-knife.png',
  './assets/exercises/e1.webp',
  './assets/exercises/e2.webp',
  './assets/exercises/e3.webp',
  './assets/exercises/e4.webp',
  './assets/exercises/e5.webp',
  './assets/exercises/e6.webp',
  './assets/exercises/e7.webp',
  './assets/exercises/e8.webp',
  './assets/exercises/e9.webp',
  './assets/exercises/e10.webp',
  './assets/exercises/e11.webp',
  './assets/exercises/e12.webp',
  './assets/exercises/e13.webp',
  './assets/exercises/e14.webp',
  './assets/exercises/e15.webp',
  './assets/exercises/e16.webp',
  './assets/exercises/e17.webp',
  './assets/exercises/e18.webp',
  './assets/exercises/e19.webp',
  './assets/exercises/e20.webp',
  './assets/exercises/e21.webp',
  './assets/exercises/e26.webp',
  './assets/exercises/e28.webp',
  './assets/exercises/e30.webp',
  './assets/exercises/e78.webp',
  './assets/exercises/e79.webp',
  './assets/exercises/e80.webp',
  './assets/exercises/e81.webp',
  './assets/exercises/e82.webp',
  './assets/exercises/e83.webp',
  './assets/exercises/e84.webp',
  './assets/exercises/e85.webp',
  './assets/exercises/e86.webp',
  './assets/exercises/e87.webp',
  './assets/exercises/e88.webp',
  './assets/exercises/e89.webp',
  './assets/exercises/e90.webp',
  './assets/exercises/e91.webp',
  './assets/exercises/e92.webp',
  './assets/exercises/e93.webp',
  './assets/exercises/e94.webp',
  './assets/exercises/e95.webp',
  './assets/exercises/e96.webp',
  './assets/exercises/e97.webp',
  './assets/exercises/e98.webp',
  './assets/exercises/e100.webp',
  './assets/exercises/e101.webp',
  './assets/exercises/e102.webp',
  './assets/exercises/e103.webp',
  './assets/exercises/e104.webp',
  './assets/exercises/e105.webp',
  './assets/exercises/e106.webp',
  './assets/exercises/e107.webp',
  './assets/exercises/e108.webp',
  './assets/exercises/e109.webp',
  './assets/exercises/e110.webp',
  './assets/exercises/e111.webp',
  './assets/exercises/e112.webp',
  './assets/exercises/e113.webp',
  './assets/exercises/e114.webp',
  './assets/exercises/e115.webp',
  './assets/exercises/e116.webp',
  './assets/exercises/e117.webp',
  './assets/exercises/e118.webp',
  './assets/exercises/e119.webp',
  './assets/exercises/e120.webp',
  './assets/exercises/e121.webp',
  './assets/exercises/e122.webp',
  './assets/exercises/e123.webp',
  './assets/exercises/e124.webp',
  './assets/exercises/e125.webp',
  './assets/exercises/e35.webp',
  './assets/exercises/e38.webp',
  './assets/exercises/e41.webp',
  './assets/exercises/e45.webp',
  './assets/exercises/e47.webp',
  './assets/exercises/e52.webp',
  './assets/exercises/e53.webp',
  './assets/exercises/e54.webp',
  './assets/exercises/e60.webp',
  './assets/exercises/e61.webp',
  './assets/exercises/e62.webp',
  './assets/exercises/e66.webp',
  './assets/exercises/e69.webp',
  './assets/exercises/e71.webp',
  './assets/exercises/e72.webp',
  './assets/exercises/e73.webp',
  './assets/exercises/e76.webp',
  './assets/exercises/e77.webp',
];

// Google Fonts: eigene Domains für das CSS (googleapis.com, liefert je nach
// User-Agent unterschiedliche @font-face-Regeln) und die eigentlichen
// Font-Dateien (gstatic.com). Beide senden korrekte CORS-Header, die
// Responses kommen also mit type "cors" an (nicht "opaque") und lassen sich
// wie normale Same-Origin-Antworten cachen.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

// Dateitypen, die sich praktisch nie ändern (Icons/Bilder) — für die bleibt
// cache-first sinnvoll (maximale Geschwindigkeit + Offline).
const CACHE_FIRST_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico'];
function isCacheFirstAsset(url){
  return CACHE_FIRST_EXTENSIONS.some(ext => url.pathname.endsWith(ext));
}

// Eine Antwort gilt als cachefähig, wenn sie entweder von der eigenen Origin
// kommt (type "basic") oder von einer bekannten Cross-Origin-Quelle mit
// funktionierendem CORS (type "cors", z. B. Google Fonts). "opaque"
// (Cross-Origin ohne CORS) bleibt bewusst ausgeschlossen, da sich deren
// Status/Erfolg nicht prüfen lässt — ein Fehler würde sonst als "Erfolg"
// gecacht.
function isCacheableResponse(res){
  return !!res && res.status === 200 && (res.type === 'basic' || res.type === 'cors');
}

// App-Symbol passend zum Stil (siehe js/23-app-symbol.js): Die Seite legt ihre Wahl unter
// 'appSymbol' in der App-Datenbank ab, hier wird sie nur gelesen. Fehlt sie, gilt das Original.
function readAppSymbolId(){
  return new Promise((resolve) => {
    try{
      const req = indexedDB.open('eisenprotokoll-db');
      req.onupgradeneeded = () => req.transaction.abort(); // noch keine Datenbank: keine leere anlegen
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        const done = (v) => { db.close(); resolve(typeof v === 'string' && /^[a-z-]+$/.test(v) && v !== 'yellow' ? v : null); };
        try{
          const get = db.transaction('kv', 'readonly').objectStore('kv').get('appSymbol');
          get.onsuccess = () => done(get.result && get.result.value);
          get.onerror = () => done(null);
        }catch(e){ done(null); }
      };
    }catch(e){ resolve(null); }
  });
}
function manifestWithSymbol(manifest, id){
  const swap = (icon) => ({ ...icon, src: `assets/icons/symbole/${id}-${icon.purpose === 'maskable' ? 'maskable-512' : icon.sizes.split('x')[0]}.png` });
  return {
    ...manifest,
    icons: manifest.icons.map(swap),
    shortcuts: (manifest.shortcuts || []).map(s => ({ ...s, icons: (s.icons || []).map(swap) }))
  };
}
async function respondWithManifest(event){
  const res = await shellFirst(event, './manifest.json').catch(() => null);
  if (!res || !res.ok) return res || Response.error();
  const id = await readAppSymbolId();
  if (!id) return res;
  const original = res.clone();
  try{
    return new Response(JSON.stringify(manifestWithSymbol(await res.json(), id)), { headers: { 'Content-Type': 'application/manifest+json' } });
  }catch(e){ return original; }
}

// Installation: nur der Kern (HTML/CSS/JS/Manifest) — ohne ihn startet die App offline nicht.
// Ist eine Kern-Datei wegen Netz-/Serverproblemen nicht ladbar, schlägt die Installation
// BEWUSST fehl: Der bisherige Service Worker samt vollständigem Cache bleibt dann aktiv, und
// der Browser versucht es beim nächsten Start erneut. (Vorher wurde trotzdem aktiviert und der
// alte Cache gelöscht — die App ließ sich danach ohne Internet nicht mehr öffnen.)
// Ein 404 (vergessene Datei beim Hochladen) blockiert das Update weiterhin nicht, außer bei
// der Startseite selbst.
// Die Bilder (mehrere MB) lädt cacheImages() danach im Hintergrund, damit die App schon
// wenige Augenblicke nach dem ersten Öffnen offline startet.
const CORE_FILES = APP_SHELL.filter((url) => !isCacheFirstAsset(new URL(url, self.location.href)));
const IMAGE_FILES = APP_SHELL.filter((url) => isCacheFirstAsset(new URL(url, self.location.href)));

async function sha256(res){
  const hash = await crypto.subtle.digest('SHA-256', await res.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Unveränderte Dateien aus einem vorhandenen Cache übernehmen statt sie neu zu laden. Verglichen
// wird der tatsächliche Inhalt, eine alte Fassung kann so nicht durchrutschen.
async function reuseStored(cache, url){
  for (const key of await caches.keys()){
    if (key === FONT_CACHE_NAME || !key.startsWith('trainingsplan-')) continue;
    const stored = await (await caches.open(key)).match(url);
    if (!stored || await sha256(stored.clone()) !== FILE_HASHES[url]) continue;
    if (key !== CACHE_NAME) await cache.put(url, stored);
    return true;
  }
  return false;
}

// cache:'reload' umgeht den HTTP-Cache des Browsers – sonst kann beim Update eine alte Fassung
// einer Datei (z. B. ein ersetztes Übungsbild) im neuen Cache landen.
// Ergebnis: true = gespeichert, false = Datei gibt es nicht (404); sonst Fehler.
async function precache(cache, url){
  if (await reuseStored(cache, url)) return true;
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (res.status === 404) return false;
  if (!isCacheableResponse(res)) throw new Error(`${url}: Status ${res.status}`);
  // Kurz nach dem Veröffentlichen liefert GitHub Pages teils schon das neue sw.js, aber noch alte
  // Dateien. Die dürfen nicht gespeichert werden, sonst bliebe die App bis zum nächsten Update
  // darauf stehen. Als Fehler behandelt versucht es der Browser später erneut.
  if (await sha256(res.clone()) !== FILE_HASHES[url]) throw new Error(`${url}: noch nicht der neue Stand`);
  await cache.put(url, res);
  return true;
}

async function installCore(){
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(CORE_FILES.map(async (url) => {
    const stored = await precache(cache, url).catch(() => precache(cache, url)); // ein zweiter Versuch
    if (stored) return;
    if (url === './' || url === './index.html') throw new Error(`${url} fehlt`);
    console.warn('Precache: Datei fehlt, wird übersprungen:', url);
  }));
  await self.skipWaiting();
}
self.addEventListener('install', (event) => { event.waitUntil(installCore()); });

self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });

// Angestoßen von der Seite (index.html, Nachricht 'cache-images'): fehlende Bilder nachladen.
// Alte Caches werden erst gelöscht, wenn alles da ist — bis dahin liefern sie die Bilder.
// Bricht das ab (Netz weg, App geschlossen), geht es beim nächsten Start dort weiter.
// Auch Kern-Dateien werden geprüft, falls der Speicher Lücken hat.
let imageJob = null;
function cacheImages(){
  if (!imageJob) imageJob = runImageJob().finally(() => { imageJob = null; });
  return imageJob;
}
async function runImageJob(){
  const cache = await caches.open(CACHE_NAME);
  const queue = [...CORE_FILES, ...IMAGE_FILES];
  let failed = 0;
  // Wenige gleichzeitig, damit die App selbst nicht auf ihre eigenen Anfragen warten muss
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length && !self.registration.waiting){ // wartet eine neuere Fassung, übernimmt sie das
      const url = queue.shift();
      if (await cache.match(url)) continue;
      try{ await precache(cache, url); }catch(e){ failed++; }
    }
  }));
  if (failed) return;
  // Nur eigene Speicher: die Vorrat-App liegt unter derselben Adresse
  const keys = await caches.keys();
  // Ist schon eine neuere Fassung unterwegs, gehört einer der Speicher ihr: nichts löschen.
  // (Erst nach keys() prüfen, sonst könnte sie dazwischen angelegt werden.)
  if (self.registration.installing || self.registration.waiting) return;
  await Promise.all(keys.filter((key) => key.startsWith('trainingsplan-') && key !== CACHE_NAME && key !== FONT_CACHE_NAME).map((key) => caches.delete(key)));
}

// Erst der aktuelle Cache, dann (solange noch vorhanden) ältere.
async function matchCached(request){
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(request)) || caches.match(request);
}

// Dateien der App: sofort aus dem Cache dieser Version. Das Netz ist nur gefragt, wenn dort
// etwas fehlt. Bewusst kein Nachladen einzelner Dateien im Hintergrund — sonst mischen sich alte
// und neue Skripte. Neue Fassungen kommen immer vollständig über die Installation oben.
const CORE_BY_HREF = new Map(CORE_FILES.map((url) => [new URL(url, self.location.href).href, url]));
function shellUrlFor(url){
  return CORE_BY_HREF.get(url.origin + url.pathname); // ohne ?shortcut=… / ?resume=…
}
async function shellFirst(event, shellUrl){
  const cached = await (await caches.open(CACHE_NAME)).match(shellUrl);
  return cached || networkFirst(event);
}

// Ein Netz, das zwar "da" ist, aber nicht antwortet (Funkloch, Studio-WLAN), lässt fetch()
// minutenlang hängen, ohne zu scheitern. Deshalb nur kurz warten und dann den gespeicherten
// Stand nehmen. Nach einem Zeitlimit gehen weitere Anfragen kurz direkt an den Cache, sonst
// würde nach der Seite jede Skriptdatei erneut warten.
const NETWORK_TIMEOUT_MS = 2500;
const NETWORK_PAUSE_MS = 15000;
let networkSlowUntil = 0;

async function networkFirst(event){
  const { request } = event;
  const network = fetch(request);
  // Auch eine Antwort, die erst nach dem Zeitlimit eintrifft, wird noch gespeichert
  event.waitUntil(network.then(async (res) => {
    if (!isCacheableResponse(res)) return;
    const copy = res.clone();
    await (await caches.open(CACHE_NAME)).put(request, copy);
  }).catch(() => {}));

  let cached = await matchCached(request);
  if (!cached && request.mode === 'navigate') cached = await matchCached('./index.html');
  if (!cached) return network;
  if (self.navigator.onLine === false || Date.now() < networkSlowUntil) return cached;

  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => { networkSlowUntil = Date.now() + NETWORK_PAUSE_MS; resolve(null); }, NETWORK_TIMEOUT_MS);
  });
  const res = await Promise.race([network.catch(() => null), timeout]);
  clearTimeout(timer);
  // Serverfehler (5xx) sind für den Start so gut wie kein Netz
  return res && res.status < 500 ? res : cached;
}

// Fetch:
// - Google Fonts (CSS + Dateien): Cache-first in eigenem, dauerhaftem Cache —
//   ändert sich praktisch nie, muss also nicht bei jedem Laden neu vom Netz
//   geholt werden, und bleibt so garantiert offline verfügbar.
// - Icons/Bilder: Cache-first (unverändert, für Geschwindigkeit + Offline).
// - Dateien der App (HTML/CSS/JS aus APP_SHELL): sofort aus dem Cache, siehe shellFirst().
// - Alles andere: Network-first; ohne Netz oder ohne Antwort innerhalb von NETWORK_TIMEOUT_MS
//   der gespeicherte Stand, siehe networkFirst().
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Fremd-Origins (außer den bekannten Font-Hosts unten) lässt der Service Worker komplett
  // unangetastet durch den Browser laufen, statt sie abzufangen — Bugfix: vorher griff für
  // ALLES, was nicht auf einen Cache-first-Dateityp (Bild) endete, die generische
  // Network-first-Route weiter unten, die jede erfolgreiche Antwort in CACHE_NAME schreibt.
  // Damit landete jede Open-Food-Facts-Barcode-Abfrage und jede Online-Textsuche (Essenstracker,
  // 15a-food-core.js) dauerhaft im App-Shell-Cache und wurde erst beim nächsten CACHE_NAME-Bump
  // wieder gelöscht — der Cache wuchs so unbegrenzt mit Fremd-API-Antworten statt nur die
  // eigene App-Shell zu enthalten.
  if (url.origin !== self.location.origin && !FONT_HOSTS.includes(url.hostname)) return;

  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then((cache) =>
        cache.match(request).then((cachedResponse) => {
          if (cachedResponse) return cachedResponse;
          // Das Schrift-CSS blockiert das Zeichnen der Seite: bei hängendem Netz aufgeben,
          // die App erscheint dann in der Systemschrift.
          return fetch(request, { signal: AbortSignal.timeout(Date.now() < networkSlowUntil ? 500 : NETWORK_TIMEOUT_MS * 2) }).then((networkResponse) => {
            if (isCacheableResponse(networkResponse)) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(() => Response.error());
        })
      )
    );
    return;
  }

  if (url.href === new URL('manifest.json', self.registration.scope).href) {
    event.respondWith(respondWithManifest(event));
    return;
  }

  if (isCacheFirstAsset(url)) {
    event.respondWith(
      matchCached(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request).then((networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  const shellUrl = shellUrlFor(url);
  event.respondWith(shellUrl ? shellFirst(event, shellUrl) : networkFirst(event));
});

/* ---------------------------------------------------
   Sperrbildschirm-/Statusleisten-Benachrichtigung bei laufendem Training
--------------------------------------------------- */
// Die Benachrichtigung selbst wird von der Seite aus erzeugt/aktualisiert
// (showActiveTrainingNotification() in js/11a-active-session.js) — sie MUSS über
// registration.showNotification() laufen, da der Konstruktor "new Notification()" auf Android
// nicht erlaubt ist. Hier steckt nur die Reaktion auf einen Tap darauf.
//
// Verhalten: Läuft die App noch irgendwo (Tab/PWA-Fenster, evtl. nur im Hintergrund), wird
// dieses Fenster in den Vordergrund geholt statt ein zweites zu öffnen — sonst gäbe es zwei
// Instanzen und die laufende Trainings-Session (nur im Speicher der einen Seite) wäre in der
// neuen nicht sichtbar. Erst wenn gar kein Fenster mehr existiert, wird eines geöffnet; der
// Query-Parameter ?resume=training signalisiert der frisch startenden App, direkt zur aktiven
// Trainingsseite zu springen (siehe Auswertung in js/14-app-init.js).
// Pausentimer-Backup: Die Seite meldet das Pausenende; der SW hält die Wartezeit per
// event.waitUntil() am Leben und zeigt die Benachrichtigung (mit Ton/Vibration), falls die
// Seite im Hintergrund eingefroren wurde und selbst nichts mehr anzeigen konnte. Eine bereits
// von der Seite gezeigte Meldung (gleicher Tag) wird nicht doppelt ausgelöst.
//
// Solange ein waitUntil() läuft, kann eine neue Fassung den Service Worker nicht ablösen. Deshalb
// endet das Warten bei Abbruch sofort.
let restTimerToken = 0;
let stopRestWait = () => {};
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'cache-images'){ event.waitUntil(cacheImages()); return; }
  // Die Seite vergleicht das mit ihrer eigenen Version, siehe index.html. (Die frühere Nachricht
  // 'version' bewusst nicht beantworten: dann zeigt die Fassung mit Update-Banner keines mehr.)
  if (msg.type === 'build'){ event.source.postMessage({ type: 'build', stamp: BUILD_STAMP }); return; }
  if (msg.type === 'rest-cancel'){ restTimerToken++; stopRestWait(); return; }
  if (msg.type !== 'rest-start' || !msg.endTime) return;
  const token = ++restTimerToken;
  const wait = Math.max(0, msg.endTime - Date.now()) + 1500;
  stopRestWait();
  event.waitUntil(new Promise(resolve => {
    const timer = setTimeout(resolve, wait);
    stopRestWait = () => { clearTimeout(timer); resolve(); };
  }).then(async () => {
    if (token !== restTimerToken) return;
    if (self.Notification && Notification.permission !== 'granted') return;
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientsList.some(c => c.visibilityState === 'visible')) return;
    const existing = await self.registration.getNotifications({ tag: 'trainingsplan-rest-timer' });
    if (existing.length) return;
    const symbolId = await readAppSymbolId();
    await self.registration.showNotification('Pause beendet 💪', {
      body: 'Weiter geht\'s mit dem nächsten Satz.',
      icon: symbolId ? `assets/icons/symbole/${symbolId}-192.png` : 'assets/icons/icon-192.png',
      badge: 'assets/icons/icon-192.png',
      tag: 'trainingsplan-rest-timer',
      renotify: true,
      silent: false,
      vibrate: [250, 120, 250]
    });
  }));
});

self.addEventListener('notificationclick', (event) => {
  if (event.notification.tag === 'trainingsplan-rest-timer'){
    event.notification.close();
    event.waitUntil((async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all){ if ('focus' in c) return c.focus(); }
      if (self.clients.openWindow) return self.clients.openWindow('./?resume=training');
    })());
    return;
  }
  if (event.notification.tag !== 'training-active') return;
  event.notification.close();
  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of allClients){
      if ('focus' in client){
        // Der Seite mitteilen, dass sie zur Trainingsansicht wechseln soll — ein reines
        // focus() würde nur den letzten Bildschirm zeigen, nicht zwingend das Training.
        client.postMessage({ type: 'open-active-training' });
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow('./?resume=training');
  })());
});
