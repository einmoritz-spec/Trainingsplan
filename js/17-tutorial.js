// Tutorialmodus (Einstellungen → Daten und Hilfe → Tutorial).
// Führt beim ersten Besuch jeder wichtigen Ansicht durch die Bedienung: das jeweilige Element
// wird hervorgehoben (Spotlight) und eine kleine Karte erklärt es. Zwei Arten von Schritten:
//  • Info-Schritt:     "Weiter" geht zum nächsten Schritt.
//  • Mitmach-Schritt:  (do: 'tap' | 'longpress' | 'drag') — man muss es selbst tun. Nur das
//                      hervorgehobene Element ist dann bedienbar; öffnet die Aktion ein Popup,
//                      blendet sich die Tour aus und macht danach weiter. Führt die Aktion in eine
//                      andere Ansicht, übernimmt dort das nächste Kapitel.
// Die Ansicht wird rein über charakteristische Elemente in #app erkannt (MutationObserver),
// dadurch brauchen die Render-Funktionen (auch der nachgeladene Essenstracker) nichts zu wissen.
// Erledigte Kapitel stehen in plan.tutorialDone. Bei einer frischen Installation startet die
// Tour automatisch (erster Schritt mit "Überspringen"), sonst über die Einstellungen.

const TUTORIAL_CHAPTERS = [
  {
    id: 'home', detect: '#btnStart',
    steps: [
      { title: 'Willkommen!', text: 'Diese kurze Tour führt dich einmal durch die App – du probierst alles direkt selbst aus. Du kannst sie überspringen und jederzeit in den Einstellungen wieder starten.' },
      { sel: '.week-strip-wrap', title: 'Kalender', text: 'Deine Trainingstage der letzten Wochen. Nach links wischen für ältere Wochen, antippen für die Monatsübersicht.' },
      { sel: '#backupReminder', title: 'Backup-Erinnerung', text: 'Erinnert dich, wenn dein letztes Backup zu lange her ist – „Jetzt sichern“ speichert alle Daten als Datei.' },
      { sel: '#btnHistoryLabel, #btnHomeHistoryToggle', title: 'Verlauf', text: 'Hier erscheinen deine letzten Einheiten – antippen zeigt alle Details.' },
      { sel: '#btnProgress', title: 'Statistiken', text: 'Fortschritt pro Übung, Rekorde, Muskelbalance und Körpergewicht.' },
      { sel: '#btnPlan', title: 'Übungen', text: 'Alle deine Übungen: bearbeiten, Bilder hinzufügen oder neue anlegen.' },
      { sel: '#btnSettings', title: 'Einstellungen', text: 'Design, Zahleneingabe, Performancemodus, Backup – und das Tutorial.' },
      { sel: '#btnHomeMealsToggle', title: 'Mahlzeiten', text: 'Deine Mahlzeiten von heute auf einen Blick – mit + direkt etwas eintragen.', when: () => isFoodTrackerEnabled() },
      { sel: '#btnFoodTracker', title: 'Essenstracker', text: 'Öffnet deinen Ernährungstracker. Beim ersten Öffnen gibt es dort eine eigene kurze Tour.', when: () => isFoodTrackerEnabled() },
      { sel: '#btnStart', do: 'tap', title: 'Los geht’s', text: 'Tippe auf „Training starten“. (Kleiner Trick für später: 3 Sekunden gedrückt halten ändert schnell die Akzentfarbe.)' }
    ]
  },
  {
    id: 'startSelect', detect: '#startGrid',
    steps: [
      { sel: '#startGrid', title: 'Kategorien', text: 'Jede Kachel ist eine Trainingsart. Bei A/B-Kacheln startet A oder B sofort das passende Training.' },
      { sel: '.start-cell[data-editmode]', do: 'longpress', title: 'Gedrückt halten', text: 'Halte eine Kachel gedrückt: Dort kannst du sie umbenennen, einfärben oder ausblenden. Probier’s aus – und schließ das Fenster danach wieder.' },
      { sel: '#btnAddCategory', title: 'Mehr hinzufügen', text: 'Mit + legst du eine eigene Kategorie an oder trägst ein vergangenes Training nach.' },
      { sel: '.split-cell-top, .start-edit-btn', do: 'tap', title: 'Übungen festlegen', text: 'Tippe auf den Namen einer Kachel (bzw. auf ✎), um festzulegen, welche Übungen drankommen.' }
    ]
  },
  {
    id: 'modeEdit', detect: '#btnModeAddExercise',
    steps: [
      { sel: '.period-btn[data-tab]', title: 'Split A / B', text: 'Zwei Trainingspläne zum Abwechseln. Die App merkt sich, welcher als Nächstes dran ist.' },
      { sel: '#modeEditRows .muscle-group-header', do: 'tap', title: 'Übungen auswählen', text: 'Tippe auf eine Muskelgruppe, um sie aufzuklappen.' },
      { sel: '#modeEditRows .free-row:not(.checked)', do: 'tap', title: 'Antippen = auswählen', text: 'Tippe eine Übung an – sie wird ausgewählt (oder wieder abgewählt).' },
      { sel: '.mode-sel-list .free-row, #modeEditRows:not(:has(.muscle-group-header)) .free-row.checked', watch: '#modeEditRows', do: 'drag', title: 'Reihenfolge', text: 'Die ausgewählten Übungen kommen in dieser Reihenfolge dran. Halte eine gedrückt und zieh sie an eine andere Stelle.', when: () => document.querySelectorAll('#modeEditRows .free-row.checked').length > 1 },
      { sel: '#btnModeAddExercise', title: 'Neue Übung', text: 'Hier legst du eigene Übungen an oder wählst aus den Vorlagen – sie landen direkt im Split.' },
      { sel: '#btnBack', do: 'tap', title: 'Fertig', text: 'Alles wird automatisch gespeichert. Tippe auf ← zurück.' }
    ]
  },
  {
    id: 'startTraining', detect: '#startGrid', after: ['modeEdit'],
    steps: [
      { sel: '.split-cell-btn, .start-option:not(.frei)', do: 'tap', title: 'Erstes Training', text: 'Tippe jetzt auf eine Kategorie (bei A/B auf A oder B), um ein Training zu starten.' }
    ]
  },
  {
    id: 'active', detect: '#thumbAdd',
    steps: [
      { sel: '.thumb-strip', title: 'Deine Übungen', text: 'Antippen springt zu einer Übung. Gedrückt halten und ziehen sortiert sie um.' },
      { sel: '#currentSets', title: 'Sätze', text: 'Gewicht und Wiederholungen eintragen und den Satz abhaken. Vom letzten Mal ist alles schon vorausgefüllt.' },
      { sel: '#btnAddSet', do: 'tap', title: 'Satz hinzufügen', text: 'Tippe hier, um einen weiteren Satz hinzuzufügen.' },
      { sel: '#plateEl', title: 'Pause', text: 'Nach jedem abgehakten Satz läuft hier die Pause herunter. Antippen für eine andere Pausenlänge.' },
      { sel: '#btnActiveTools', title: 'Trainingstools', text: 'Scheibenrechner, Aufwärmsätze, Deload und die Anzeige deines letzten Trainings.', when: () => !!tutorialFind('#btnActiveTools') },
      { sel: '#thumbAdd', do: 'tap', title: 'Übung dazunehmen', text: 'Tippe auf +, um spontan eine Übung dazuzunehmen – mit Suche, neuer Übung oder Vorlage. Schließ das Fenster danach einfach wieder.' },
      { sel: '#btnActiveBack', title: 'Zwischendurch raus', text: 'Führt zur Startseite – das Training läuft im Hintergrund weiter und ist oben jederzeit wieder erreichbar.' },
      { title: 'Training beenden', text: 'Bei der letzten Übung (oder sobald alles abgehakt ist) erscheint unten „Training beenden“. Danach gibt es eine Zusammenfassung mit deinen Rekorden. Viel Spaß beim Training!' }
    ]
  },
  {
    id: 'summary', detect: '#btnSummaryDone',
    steps: [
      { sel: '#btnSummaryPdf, #btnSummaryShare', title: 'Teilen & PDF', text: 'Die Einheit als PDF sichern oder teilen.' },
      { sel: '#btnSummaryDone', do: 'tap', title: 'Geschafft!', text: 'Tippe auf „Fertig“ – die Einheit steht jetzt im Verlauf.' }
    ]
  },
  {
    id: 'homeAfter', detect: '#btnStart', after: ['summary'],
    steps: [
      { sel: '#btnProgress', do: 'tap', title: 'Fortschritt', text: 'Schau dir deine Statistiken an – tippe auf „Statistiken“.' }
    ]
  },
  {
    id: 'homeHistory', detect: '#btnStart', after: ['home'], optional: true, when: () => Array.isArray(sessions) && sessions.length > 0,
    steps: [
      { sel: '#btnHomeHistoryToggle', do: 'tap', title: 'Verlauf', text: 'Tippe auf „Verlauf“, um deine letzten Einheiten aufzuklappen.', when: () => !tutorialFind('.history-row') },
      { sel: '.history-row', title: 'Deine Einheiten', text: 'Antippen öffnet alle Details der Einheit.' },
      { sel: '.history-row', do: 'longpress', title: 'Gedrückt halten', text: 'Halte eine Einheit gedrückt: Teilen, mit einer anderen Einheit vergleichen oder löschen. Probier’s aus und schließ das Menü danach wieder.' },
      { sel: '#btnHistoryLabel, #btnHistoryToggle', title: 'Alle Einheiten', text: 'Hier geht’s zur kompletten Liste, filterbar nach Jahr und Kategorie.' }
    ]
  },
  {
    id: 'miniPlayer', detect: '#miniPlayer', optional: true,
    steps: [
      { sel: '#miniPlayer', title: 'Training läuft', text: 'Dein Training läuft im Hintergrund weiter. Antippen bringt dich zurück, ✕ verwirft es.' }
    ]
  },
  {
    id: 'progress', detect: '#cardMuscleBalance',
    steps: [
      { sel: '.dash-hero', title: 'Deine letzten 30 Tage', text: 'Einheiten, Schnitt pro Woche, Wochen-Serie und jeder Trainingstag als Strich.' },
      { sel: '.dash-grid', title: 'Kategorien', text: 'Jede Kachel zeigt den Schnitt pro Einheit, die Veränderung zum Vormonat und den Verlauf. Antippen öffnet die Details.' },
      { sel: '#cardMuscleBalance', title: 'Muskelbalance', text: 'Wie sich deine Sätze der letzten 30 Tage auf die Muskelgruppen verteilen.' },
      { sel: '#cardDistanceStats', title: 'Strecke', text: 'Zurückgelegte Strecke, z. B. bei Ausfallschritten oder auf dem Laufband.', when: () => !!tutorialFind('#cardDistanceStats') },
      { sel: '#cardFoodHero', title: 'Ernährung', text: 'Deine Ernährung der letzten 7 Tage, darunter Protein, Tracking-Serie und Makros. Antippen öffnet die Essens-Statistik.', when: () => !!tutorialFind('#cardFoodHero') },
      { sel: '.dash-ex-list', title: 'Übungen', text: 'Deine zuletzt trainierten Übungen mit Verlauf – „Rekord“ markiert ein neues Bestgewicht.' },
      { sel: '#btnAllExercises', title: 'Alle Übungen', text: 'Öffnet eine eigene Seite mit allen Übungen, nach Muskelgruppen zum Aufklappen.' },
      { sel: '#btnProgressExportPdf', title: 'Export', text: 'Ein Bericht als PDF – für eine Woche, einen Monat, alles oder einen eigenen Zeitraum. Jede Unterseite – Diagramme, Kalender, Muskelbalance, Einheiten – erklärt sich beim ersten Öffnen selbst.' }
    ]
  },
  {
    id: 'plan', detect: '#planSearch',
    steps: [
      { sel: '.pl-search', title: 'Suchen', text: 'Nach Übung oder Muskel filtern.' },
      { sel: '#planRowsContainer .pl-group-h', do: 'tap', title: 'Gruppe öffnen', text: 'Tippe auf eine Muskelgruppe.' },
      { sel: '#planRowsContainer .pl-group.open .plan-card', title: 'Übung bearbeiten', text: 'Übung antippen: Sätze, Wiederholungen, Gewichtsschritte, Bild und mehr ändern. ⋯ zum Ausblenden.' },
      { sel: '#btnAdd', title: 'Übung hinzufügen', text: 'Eigene Übung Schritt für Schritt anlegen oder fertige aus den Vorlagen wählen.' }
    ]
  },
  {
    id: 'settings', view: 'settings', detect: '#settingsNav',
    steps: [
      { sel: '.set-search', title: 'Suchen', text: 'Tippe ein, was du ändern willst, zum Beispiel „Pause“ oder „Farbe“. Treffer kannst du direkt umstellen.' },
      { sel: '[data-set-nav="training"]', title: 'Training', text: 'Hier liegt unter anderem der Performancemodus: Er schlägt erst mehr Wiederholungen bis zum oberen Ende deines Bereichs vor, dann mehr Gewicht. Mit RPE erfasst du die gefühlte Anstrengung pro Satz.' },
      { sel: '[data-set-nav="essen"]', title: 'Essen', text: 'Schaltet den Essenstracker ein. Er erscheint dann auf der Startseite.' },
      { sel: '[data-set-nav="daten"]', title: 'Daten und Hilfe', text: 'Sichere regelmäßig deine Daten als Datei und spiel sie bei Bedarf wieder ein. Auch dieses Tutorial schaltest du hier aus oder wieder ein.' }
    ]
  },
  {
    id: 'food', detect: '#ftStatsBtn', optional: true, when: () => isFoodTrackerEnabled(),
    steps: [
      { title: 'Essenstracker', text: 'Hier erfasst du, was du isst – Kalorien und Makros pro Tag.' },
      { sel: '#dLabel', title: 'Tag wechseln', text: 'Pfeile oder Wischen blättern durch die Tage, Datum antippen öffnet den Kalender.' },
      { sel: '#ftStatsBtn', title: 'Tagesübersicht', text: 'Kalorien und Makros von heute. Antippen öffnet die Statistik.' },
      { sel: '#ftCopyPrevBtn', title: 'Wie gestern', text: 'Übernimmt die Einträge vom Vortag mit einem Tipp.', when: () => !!tutorialFind('#ftCopyPrevBtn') },
      { sel: '#settingsBtn', title: 'Ziele', text: 'Kalorien- und Makroziele festlegen, Daten sichern.' },
      { sel: '.meal-add, .soft-meal-add', do: 'tap', title: 'Essen eintragen', text: 'Tippe bei einer Mahlzeit auf +.' }
    ]
  },
  {
    id: 'foodAdd', detect: '#ftFoodSearchInput', optional: true, when: () => isFoodTrackerEnabled(),
    steps: [
      { sel: '#ftFoodSearchInput', title: 'Suchen', text: 'Lebensmittel eintippen – auch Mehrzahl und kleine Tippfehler werden gefunden. Die Lupe sucht zusätzlich online.' },
      { sel: '#ftScanBtn', title: 'Barcode', text: 'Verpackung scannen und Nährwerte automatisch übernehmen.' },
      { sel: '#ftNewCustomFoodBtn', title: 'Eigenes Lebensmittel', text: 'Selbst anlegen, wenn es nichts Passendes gibt. Viel Spaß!' }
    ]
  },
  // ── Optionale Kapitel: erscheinen beim ersten Besuch der jeweiligen Unterseite ──────────
  // (auch nach Ende der Haupttour, solange sie nicht abgebrochen wurde). Erkannt über den
  // Ansichtsnamen der Navigation (view) plus ein Element, das erst nach dem Rendern existiert.
  {
    id: 'calendar', view: 'monthOverview', detect: '.month-overview-grid', optional: true,
    steps: [
      { sel: '.month-overview-grid', title: 'Kalender', text: 'Jeder markierte Tag ist ein Training, die Farbe zeigt die Kategorie. Tag antippen zeigt, was du gemacht hast. Nach unten scrollen lädt ältere Monate.' },
      { sel: '.month-overview-pdf-btn', title: 'Monats-PDF', text: 'Alle Einheiten des Monats als PDF.' },
      { sel: '.month-overview-report-btn:not(.month-overview-pdf-btn)', do: 'tap', title: 'Monatsbericht', text: 'Tippe auf „Bericht“ – dort siehst du deinen Monat auf einen Blick.' }
    ]
  },
  {
    id: 'monthReport', view: 'monthReport', detect: '.month-report-stat-grid', optional: true,
    steps: [
      { sel: '.month-report-stat-grid', title: 'Dein Monat', text: 'Einheiten, Trainingszeit und bewegtes Gewicht im Vergleich zum Vormonat.' },
      { sel: '.month-report-gains', title: 'Steigerungen', text: 'Bei welchen Übungen du diesen Monat am meisten zugelegt hast.' },
      { sel: '.month-report-muscle-bar', title: 'Muskelgruppen', text: 'Wie sich dein Training auf die Muskelgruppen verteilt hat.' },
      { sel: '.month-report-chart', title: 'Verlauf', text: 'Deine Einheiten im Monatsverlauf.' }
    ]
  },
  {
    id: 'statsChart', view: 'statsChart', detect: '.sd-hero', optional: true,
    steps: [
      { sel: '.sd-hero', title: 'Überblick', text: 'Summe im gewählten Zeitraum, Schnitt pro Einheit und der Vergleich zum Zeitraum davor.' },
      { sel: '#app .sd-card svg', title: 'Verlauf', text: 'Jeder Punkt ist eine Einheit – antippen zeigt den Wert.' },
      { sel: '#btnWorkouts', title: 'Alle Einheiten', text: 'Das Uhr-Symbol öffnet alle Einheiten als Liste.', when: () => !!tutorialFind('#btnWorkouts') }
    ]
  },
  {
    id: 'bodyWeight', view: 'bodyWeightChart', detect: '#btnLogBodyWeight', optional: true,
    steps: [
      { sel: '#btnLogBodyWeight', title: 'Gewicht eintragen', text: 'Trag hier regelmäßig dein Körpergewicht ein – es fließt auch in Klimmzüge, Dips und Körpergewichtsübungen ein.' },
      { sel: '.sd-hero', title: 'Überblick', text: 'Aktuelles Gewicht, Veränderung sowie Tief und Hoch im gewählten Zeitraum.' },
      { sel: '#app .sd-card svg', title: 'Verlauf', text: 'So hat sich dein Gewicht entwickelt.' }
    ]
  },
  {
    id: 'exerciseProgress', view: 'progressDetail', detect: '.ex-hero2', optional: true,
    steps: [
      { sel: '.ex-hero2', title: 'Kennzahlen', text: 'Rekorde und Fortschritt dieser Übung.' },
      { sel: '#progressStatsEditBtn, .progress-stat-editbtn', title: 'Anpassen', text: 'Lege fest, welche Kennzahlen hier stehen (z. B. Bestgewicht, geschätztes 1RM, Volumen).' },
      { sel: '#app svg', title: 'Verlauf', text: 'Jeder Punkt ist eine Einheit – antippen öffnet sie.' }
    ]
  },
  {
    id: 'exerciseSession', view: 'exerciseSessionDetail', detect: '#btnBack', optional: true,
    steps: [
      { title: 'Einzelne Einheit', text: 'Hier siehst du alle Sätze dieser Übung an diesem Tag – mit ← geht es zurück zum Verlauf.' }
    ]
  },
  {
    id: 'muscleBalance', view: 'muscleBalance', detect: '.muscle-balance-charts-row', optional: true,
    steps: [
      { sel: '.muscle-balance-charts-row', title: 'Verteilung', text: 'Wie viel deines Trainings auf welche Muskelgruppe entfällt.' },
      { sel: '.muscle-balance-swatch', title: 'Farben', text: 'Prozentzahl antippen, um die Farbe einer Muskelgruppe zu ändern.' },
      { sel: '.donut-seg', do: 'tap', title: 'Aufschlüsseln', text: 'Tippe auf ein Segment im Diagramm – du siehst, welche Übungen dazu beitragen.' },
      { sel: '#exerciseBreakdown', title: 'Übungen', text: 'Die Übungen dieser Muskelgruppe mit ihrem Anteil.' }
    ]
  },
  {
    id: 'intensity', view: 'intensityStats', detect: '.sd-hero', optional: true,
    steps: [
      { sel: '.sd-hero', title: 'Intensität', text: 'Wie hart deine Einheiten waren – berechnet aus deinen RPE-Angaben pro Satz.' },
      { sel: '#app svg', title: 'Verlauf', text: 'Ein Punkt pro Einheit: deren durchschnittliche Anstrengung.' },
      { sel: '#app .sd-card ~ .sd-card', title: 'Auswertungen', text: 'Trainingslast, Ermüdung im Satzverlauf, Intensität je Muskelgruppe, härteste Übungen und Verteilung – einfach runterscrollen.' }
    ]
  },
  {
    id: 'kcal', view: 'kcalStats', detect: '.sd-hero', optional: true,
    steps: [
      { sel: '.sd-hero', title: 'Kalorien', text: 'Geschätzter Verbrauch durch dein Training.' },
      { sel: '#app .sd-card ~ .sd-card', title: 'Auswertungen', text: 'kcal pro Minute je Trainingsart, Verbrauch je Muskelgruppe und – mit Essenstracker – deine Zufuhr an Trainings- vs. Ruhetagen.' }
    ]
  },
  {
    id: 'cardio', view: 'cardioStats', detect: '.sd-hero', optional: true,
    steps: [
      { sel: '.sd-hero', title: 'Kardio', text: 'Deine Kardio-Zeit im gewählten Zeitraum.' },
      { sel: '#app .sd-card', title: 'Geschätzt', text: 'Strecke, Schritte und kcal – berechnet aus Dauer, Tempo, Neigung, Strecke oder Stufen des Geräts und deinen Körperdaten.' },
      { sel: '#app .sd-card ~ .sd-card', title: 'Auswertungen', text: 'Minuten pro Woche, Zeit je Gerät, letzte Einheiten und Bestwerte. Gerät antippen öffnet den Verlauf.' }
    ]
  },
  {
    id: 'workouts', view: 'workoutsOverview', detect: '.workouts-filter-row', optional: true,
    steps: [
      { sel: '.workouts-filter-row', title: 'Filtern', text: 'Nach Jahr oder Kategorie filtern.' },
      { sel: '#app .wk-month-h, #app .workouts-year-header', title: 'Nach Monaten', text: 'Alle Einheiten, nach Monat gruppiert. Einheit antippen öffnet die Details.' }
    ]
  },
  {
    id: 'sessionDetail', view: 'sessionDetail', detect: '#btnRepeat, #btnPdf', optional: true,
    steps: [
      { sel: '#btnToggleErfolge', title: 'Erfolge', text: 'Rekorde und Steigerungen dieser Einheit.', when: () => !!tutorialFind('#btnToggleErfolge') },
      { sel: '#btnEditDuration', title: 'Dauer', text: 'Antippen, um die Dauer nachträglich zu ändern – z. B. wenn das Training versehentlich weiterlief.' },
      { sel: '#btnToggleFull', title: 'Übungen', text: 'Alle Sätze auf einen Blick. Übung antippen zum Bearbeiten oder für den Verlauf.' },
      { sel: '#btnRepeat', title: 'Wiederholen', text: 'Startet ein neues Training mit genau diesen Übungen.' },
      { sel: '.sdx-icons', title: 'Teilen & Sichern', text: 'Teilen, als PDF sichern, exportieren oder löschen.' },
      { sel: '#btnAddPastExercise', title: 'Nachtragen', text: 'Eine vergessene Übung nachträglich hinzufügen.' },
    ]
  },
  {
    id: 'foodStats', view: 'foodStats', detect: '[data-ft-period]', optional: true, when: () => isFoodTrackerEnabled(),
    steps: [
      { sel: '[data-ft-period]', title: 'Zeitraum', text: 'Woche, Monat oder Jahr – Tage unter 1000 kcal und der laufende Tag zählen dabei nicht mit.' },
      { sel: '.ft-hero', title: 'Überblick', text: 'Ø Kalorien im Verhältnis zum Ziel, daneben Protein, Kohlenhydrate und Fett.' },
      { sel: '.ft-macro-card', title: 'Makros', text: 'Wie sich deine Kalorien auf Protein, Kohlenhydrate und Fett verteilen.' },
      { sel: '#ftMainLegend', title: 'Aufschlüsseln', text: 'Makro antippen zeigt, welche Lebensmittel am meisten beitragen.' }
    ]
  },
  {
    id: 'foodCalendar', view: 'foodCalendar', detect: '#ftMonthOverviewList', optional: true, when: () => isFoodTrackerEnabled(),
    steps: [
      { sel: '#ftMonthOverviewList', title: 'Essens-Kalender', text: 'Deine Tage im Überblick – Tag antippen springt direkt dorthin.' }
    ]
  }
];

const TUTORIAL_POPUP_SEL = '.add-exercise-overlay, .centered-overlay, .history-context-overlay';
let tutorialRunning = null;   // { chapter, index, waiting, holdWatch }
let tutorialCheckTimer = null;

function isTutorialOn(){
  if (!plan) return false;
  // Noch nie entschieden: bei einer frischen Installation (keine Einheiten, keine Werte)
  // startet die Tour automatisch; wer die App schon nutzt, schaltet sie in den Einstellungen ein.
  if (plan.tutorialMode === undefined){
    const fresh = (!Array.isArray(sessions) || !sessions.length) &&
      !(typeof lastPerformance === 'object' && lastPerformance && Object.keys(lastPerformance).length);
    plan.tutorialMode = fresh;
    plan.tutorialDone = [];
    saveJSON('plan', plan);
  }
  return !!plan.tutorialMode;
}

// Optionale Kapitel (Unterseiten, Essenstracker) kommen auch nach Ende der Haupttour noch beim
// ersten Besuch — außer die Tour wurde per "Überspringen/Tutorial beenden" abgebrochen.
function tutorialOptionalPending(){
  return !!(plan && !plan.tutorialMode && !plan.tutorialStopped &&
    Array.isArray(plan.tutorialDone) && plan.tutorialDone.length &&
    TUTORIAL_CHAPTERS.some(c => c.optional && !plan.tutorialDone.includes(c.id) && (!c.when || c.when())));
}
function tutorialChapterEligible(c){
  return isTutorialOn() || (c.optional && tutorialOptionalPending());
}

// Aktuelle Ansicht laut Navigation (Popups schieben eigene '__overlay__'-Einträge, die zählen nicht).
let tutorialLastView = null;
function tutorialCurrentView(){
  const v = history.state && history.state.view;
  if (v && v !== '__overlay__') tutorialLastView = v;
  return tutorialLastView;
}
function tutorialChapterPresent(c){
  return (!c.view || tutorialCurrentView() === c.view) && (!c.detect || !!tutorialFind(c.detect));
}

function tutorialVisible(el){
  if (!el || el.closest('#tutorialOverlay')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}
// Bevorzugt Elemente, die waagerecht wirklich im Bild liegen (z. B. bei seitlich scrollenden
// Leisten nicht die links herausgescrollte Woche), sonst das erste sichtbare.
function tutorialFind(sel){
  if (!sel) return null;
  const list = Array.from(document.querySelectorAll(sel)).filter(tutorialVisible);
  const vw = window.innerWidth;
  return list.find(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= vw + 1; })
    || list.find(el => { const r = el.getBoundingClientRect(); return r.right > 0 && r.left < vw; })
    || list[0] || null;
}
function tutorialPopupOpen(){ return !!document.querySelector(TUTORIAL_POPUP_SEL); }

function scheduleTutorialCheck(){
  if (tutorialRunning){
    // Gleiche Ansicht neu gerendert → Spotlight nachziehen; Ansicht verlassen → siehe unten.
    clearTimeout(tutorialCheckTimer);
    tutorialCheckTimer = setTimeout(onTutorialViewChanged, 120);
    return;
  }
  if (!isTutorialOn() && !tutorialOptionalPending()) return;
  clearTimeout(tutorialCheckTimer);
  tutorialCheckTimer = setTimeout(checkTutorial, 600);
}

function checkTutorial(){
  if ((!isTutorialOn() && !tutorialOptionalPending()) || tutorialRunning) return;
  // Popup offen (z. B. Körpergewicht-Abfrage beim ersten Start): später erneut prüfen.
  if (tutorialPopupOpen()){ clearTimeout(tutorialCheckTimer); tutorialCheckTimer = setTimeout(checkTutorial, 1000); return; }
  const done = new Set(plan.tutorialDone || []);
  const chapter = TUTORIAL_CHAPTERS.find(c =>
    !done.has(c.id) && tutorialChapterEligible(c) && (!c.when || c.when()) &&
    (!c.after || c.after.every(a => done.has(a))) && tutorialChapterPresent(c));
  if (!chapter) return;
  tutorialRunning = { chapter, index: -1, waiting: false, holdWatch: false };
  advanceTutorial();
}

// Nächsten passenden Schritt suchen (Elemente können erst durch die vorige Aktion entstehen).
function advanceTutorial(){
  const run = tutorialRunning;
  if (!run) return;
  const steps = run.chapter.steps;
  let i = run.index + 1;
  while (i < steps.length){
    const s = steps[i];
    if ((!s.when || s.when()) && (!s.sel || tutorialFind(s.sel))) break;
    i++;
  }
  if (i >= steps.length){ endTutorialChapter(); return; }
  run.index = i;
  run.waiting = false;
  run.holdWatch = false;
  renderTutorialStep();
}

function onTutorialViewChanged(){
  const run = tutorialRunning;
  if (!run) return;
  if (!tutorialChapterPresent(run.chapter)){
    // Ansicht verlassen: kam das durch die Mitmach-Aktion (oder war gerade eine dran), gilt
    // das Kapitel als erledigt; sonst beim nächsten Besuch erneut zeigen.
    const step = currentTutorialStep();
    const finished = run.waiting || (step && step.do);
    tutorialRunning = null;
    removeTutorialOverlay();
    if (finished) markTutorialChapterDone(run.chapter.id).then(scheduleTutorialCheck);
    else scheduleTutorialCheck();
    return;
  }
  if (!run.waiting) positionTutorialStep();
}

async function markTutorialChapterDone(id){
  const done = new Set(plan.tutorialDone || []);
  done.add(id);
  plan.tutorialDone = Array.from(done);
  // Fertig, sobald alle Pflicht-Kapitel gesehen sind (optionale siehe tutorialOptionalPending()).
  const remaining = TUTORIAL_CHAPTERS.filter(c => !done.has(c.id) && !c.optional);
  if (plan.tutorialMode && !remaining.length){
    plan.tutorialMode = false;
    if (typeof showTopToast === 'function') showTopToast('Tutorial abgeschlossen');
    const tg = document.getElementById('tutorialToggle');
    if (tg){ tg.classList.remove('on'); tg.setAttribute('aria-checked', 'false'); }
  }
  await saveJSON('plan', plan);
}

function endTutorialChapter(){
  if (!tutorialRunning) return;
  const id = tutorialRunning.chapter.id;
  tutorialRunning = null;
  removeTutorialOverlay();
  markTutorialChapterDone(id).then(scheduleTutorialCheck);
}

async function stopTutorialCompletely(){
  tutorialRunning = null;
  removeTutorialOverlay();
  plan.tutorialMode = false;
  plan.tutorialStopped = true;
  await saveJSON('plan', plan);
  if (typeof showTopToast === 'function') showTopToast('Tutorial aus – in den Einstellungen wieder aktivierbar');
}

function removeTutorialOverlay(){
  const el = document.getElementById('tutorialOverlay');
  if (el) el.remove();
  window.removeEventListener('resize', positionTutorialStep);
}

function currentTutorialStep(){
  const run = tutorialRunning;
  return run && run.index >= 0 ? run.chapter.steps[run.index] : null;
}

function renderTutorialStep(){
  const run = tutorialRunning;
  const step = currentTutorialStep();
  if (!step) return;
  removeTutorialOverlay();
  const visibleSteps = run.chapter.steps.filter(s => !s.when || s.when());
  const pos = Math.max(1, visibleSteps.indexOf(step) + 1);
  const isFirstEver = run.chapter.id === 'home' && run.index === 0;
  const isLast = !run.chapter.steps.slice(run.index + 1).some(s => !s.when || s.when());

  const overlay = document.createElement('div');
  overlay.id = 'tutorialOverlay';
  overlay.className = 'tutorial-overlay';
  overlay.innerHTML = `
    <div class="tutorial-shade" data-shade="t"></div><div class="tutorial-shade" data-shade="b"></div>
    <div class="tutorial-shade" data-shade="l"></div><div class="tutorial-shade" data-shade="r"></div>
    <div class="tutorial-spot${step.do ? ' tutorial-spot-action' : ''}" id="tutorialSpot"></div>
    <div class="tutorial-card" id="tutorialCard" role="dialog" aria-live="polite">
      <div class="tutorial-count">${pos} / ${visibleSteps.length}</div>
      <div class="tutorial-title">${step.title}</div>
      <div class="tutorial-text">${step.text}</div>
      <div class="tutorial-actions">
        <button type="button" class="tutorial-skip" id="tutorialStop">${isFirstEver ? 'Überspringen' : 'Tutorial beenden'}</button>
        ${step.do
          ? `<button type="button" class="tutorial-skip tutorial-skip-step" id="tutorialNext">Schritt überspringen ›</button>`
          : `<button type="button" class="btn btn-primary btn-small" id="tutorialNext">${isFirstEver ? 'Los geht’s' : isLast ? 'Verstanden' : 'Weiter'}</button>`}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById('tutorialNext').onclick = () => advanceTutorial();
  document.getElementById('tutorialStop').onclick = stopTutorialCompletely;

  const target = tutorialFind(step.sel);
  if (target){
    const r = target.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight - 220){
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }
  positionTutorialStep();
  window.addEventListener('resize', positionTutorialStep);
  requestAnimationFrame(() => overlay.classList.add('show'));
}

function setTutorialShades(hole){
  const vw = window.innerWidth, vh = window.innerHeight;
  const boxes = !hole
    ? { t: [0, 0, vw, vh], b: [0, 0, 0, 0], l: [0, 0, 0, 0], r: [0, 0, 0, 0] }
    : {
        t: [0, 0, vw, hole.top],
        b: [0, hole.top + hole.h, vw, vh - hole.top - hole.h],
        l: [0, hole.top, hole.left, hole.h],
        r: [hole.left + hole.w, hole.top, vw - hole.left - hole.w, hole.h]
      };
  document.querySelectorAll('#tutorialOverlay [data-shade]').forEach(el => {
    const [x, y, w, h] = boxes[el.dataset.shade];
    Object.assign(el.style, { left: x + 'px', top: y + 'px', width: Math.max(0, w) + 'px', height: Math.max(0, h) + 'px' });
  });
}

function positionTutorialStep(){
  const step = currentTutorialStep();
  const spot = document.getElementById('tutorialSpot');
  const card = document.getElementById('tutorialCard');
  if (!step || !spot || !card) return;
  const target = tutorialFind(step.sel);
  const vw = window.innerWidth, vh = window.innerHeight;
  const cw = Math.min(340, vw - 24);
  card.style.width = cw + 'px';
  if (!target){
    spot.style.display = 'none';
    setTutorialShades(null);
    card.removeAttribute('data-place');
    card.style.left = Math.round((vw - cw) / 2) + 'px';
    card.style.top = Math.round(vh / 2 - card.offsetHeight / 2) + 'px';
    return;
  }
  const pad = 6;
  const r = target.getBoundingClientRect();
  const top = Math.max(2, r.top - pad), left = Math.max(2, r.left - pad);
  const w = Math.min(vw - 2 - left, r.right + pad - left), h = Math.min(vh - 2 - top, r.bottom + pad - top);
  spot.style.display = 'block';
  Object.assign(spot.style, { top: (top - 3) + 'px', left: (left - 3) + 'px', width: (w + 6) + 'px', height: (h + 6) + 'px' });
  setTutorialShades({ top, left, w, h });
  const ch = card.offsetHeight;
  let place = 'below';
  let cTop = top + h + 16;
  if (cTop + ch > vh - 8){ cTop = top - ch - 16; place = 'above'; }
  if (cTop < 8){ cTop = Math.max(8, vh - ch - 16); place = ''; }
  let cLeft = r.left + r.width / 2 - cw / 2;
  cLeft = Math.max(12, Math.min(vw - cw - 12, cLeft));
  card.style.top = Math.round(cTop) + 'px';
  card.style.left = Math.round(cLeft) + 'px';
  if (place){
    card.dataset.place = place;
    const arrowX = Math.max(20, Math.min(cw - 20, r.left + r.width / 2 - cLeft));
    card.style.setProperty('--arrow-x', Math.round(arrowX) + 'px');
  } else card.removeAttribute('data-place');
}

// ── Eingaben während der Tour ────────────────────────────────────────────────────────────
// Info-Schritt: nur die Karte ist bedienbar. Mitmach-Schritt: zusätzlich das hervorgehobene
// Element (jedes passende, z. B. jede Kachel). Alles andere wird abgefangen.
function tutorialEventAllowed(ev){
  const t = ev.target;
  if (!(t instanceof Element)) return true;
  if (t.closest('#tutorialCard')) return true;
  if (t.closest(TUTORIAL_POPUP_SEL)) return true; // Popups, die die Aktion geöffnet hat
  const step = currentTutorialStep();
  if (step && step.do && step.sel){
    const hit = t.closest(step.sel);
    if (hit && tutorialVisible(hit)) return true;
  }
  return false;
}

['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'contextmenu'].forEach(type => {
  document.addEventListener(type, (ev) => {
    const run = tutorialRunning;
    if (!run || run.waiting || !document.getElementById('tutorialOverlay')) return;
    if (!tutorialEventAllowed(ev)){
      ev.stopPropagation();
      if (type === 'click' || type === 'contextmenu') ev.preventDefault();
      return;
    }
    const step = currentTutorialStep();
    const onTarget = step && step.do && ev.target instanceof Element &&
      ev.target.closest(step.sel) && !ev.target.closest('#tutorialCard');
    if (!onTarget) return;
    if (step.do === 'tap' && type === 'click') tutorialActionDone();
    if (type === 'pointerdown' || type === 'touchstart') tutorialWatchHold(step, ev.target.closest(step.sel));
  }, true);
});

// Gedrückt halten / Ziehen: erfolgreich, sobald ein Popup aufgeht (Long-Press) bzw. sich nach
// dem Loslassen etwas an der Liste geändert hat (Drag). Ein kurzer Tipp zählt nicht.
// Tipp: zählt auch ohne click-Event (manche Listen arbeiten nur mit Pointer-Events), sobald
// sich das angetippte Element danach verändert hat oder verschwunden ist.
function tutorialWatchHold(step, hitEl){
  const run = tutorialRunning;
  if (!run || run.holdWatch) return;
  const startedAt = Date.now();
  const target = tutorialFind(step.watch || step.sel);
  const before = target ? target.innerHTML : '';
  const hitBefore = hitEl ? hitEl.outerHTML : '';
  run.holdWatch = true;
  const onUp = () => {
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('touchend', onUp, true);
    setTimeout(() => {
      if (tutorialRunning !== run || run.waiting) return;
      run.holdWatch = false;
      const nowEl = tutorialFind(step.watch || step.sel);
      const changed = nowEl && nowEl.innerHTML !== before;
      if (step.do === 'drag' && Date.now() - startedAt > 400 && changed) tutorialActionDone();
      if (step.do === 'tap' && hitEl && (!hitEl.isConnected || hitEl.outerHTML !== hitBefore)) tutorialActionDone();
    }, 450);
  };
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('touchend', onUp, true);
  if (step.do === 'longpress'){
    const poll = setInterval(() => {
      if (tutorialRunning !== run || run.waiting){ clearInterval(poll); return; }
      if (tutorialPopupOpen()){ clearInterval(poll); tutorialActionDone(); }
      else if (Date.now() - startedAt > 3000) clearInterval(poll);
    }, 100);
  }
}

// Aktion ausgeführt: Tour ausblenden, warten bis Popups zu sind und die Ansicht steht, dann
// im selben Kapitel weitermachen — oder, falls in eine andere Ansicht gewechselt wurde, das
// dortige Kapitel übernehmen lassen (siehe onTutorialViewChanged()).
function tutorialActionDone(){
  const run = tutorialRunning;
  if (!run || run.waiting) return;
  run.waiting = true;
  const overlay = document.getElementById('tutorialOverlay');
  if (overlay) overlay.classList.remove('show');
  const startedAt = Date.now();
  const poll = setInterval(() => {
    if (tutorialRunning !== run){ clearInterval(poll); return; }
    if (Date.now() - startedAt < 500 || tutorialPopupOpen()) return;
    clearInterval(poll);
    if (!tutorialChapterPresent(run.chapter)){ onTutorialViewChanged(); return; }
    advanceTutorial();
  }, 150);
}

// Einstellungen: Tutorial ein-/ausschalten. Beim Einschalten von vorn beginnen.
async function setTutorialMode(on){
  plan.tutorialMode = !!on;
  plan.tutorialStopped = !on;
  if (on) plan.tutorialDone = [];
  await saveJSON('plan', plan);
  if (on) goHome();
  else { tutorialRunning = null; removeTutorialOverlay(); }
}

(function initTutorialObserver(){
  const appEl = document.getElementById('app');
  if (!appEl) return;
  new MutationObserver(scheduleTutorialCheck).observe(appEl, { childList: true });
  scheduleTutorialCheck();
})();
