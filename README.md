# Etikettendruckerei

Offline-Etiketteneditor mit Direktdruck für den **Phomemo M200** – als schlanke
Web-App (PWA) ohne Build-Schritt, **ohne Telemetrie, ohne Tracking, ohne
Online-Funktionen**. Alle Daten (Etiketten, Vorlagen, Bilder) bleiben im
Browser (localStorage) auf dem eigenen Gerät.

## Funktionen

- Normale Schrittfolge **Etikettenauswahl → Editor → Druckdialog** ohne modalen
  Startdialog; seitliche Navigation auf dem Desktop und untere Menüleiste auf Smartphones
- Hamburger-Hauptmenü mit Drucker-Untermenü; das ausgewählte Modell steht dauerhaft
  in der Kopfzeile und alle Druckeinstellungen werden getrennt je Druckermodell gespeichert
- Etikettenauswahl mit **Hersteller und abhängiger Formatauswahl**, zunächst für gängige
  Phomemo-Etiketten; benutzerdefinierte Maße bleiben möglich
- Formate übernehmen Breite, Höhe und Form (Rechteck/Rund); der Abstand zwischen Etiketten
  ist je Format editierbar und wird lokal gespeichert
- Öffnen einer **gespeicherten Vorlage** oder Fortsetzen des letzten Stands; Name, Format,
  Maße und Etikettenabstand des aktuellen Etiketts lassen sich einklappbar bearbeiten
- Statusmeldungen wie „Verbunden mit …“ blenden sich nach vier Sekunden automatisch aus
- Etiketten frei gestalten: **Text**, **QR-Codes**, **Barcodes** (Code 128,
  EAN-13/EAN-8, UPC-A, Code 39, ITF-14) und **Bilder/Logos**
- Textrahmen passen sich live an Text und Schriftgröße an; Fett und Kursiv gelten wahlweise für den gesamten Text oder markierte Abschnitte
- Elemente per Maus oder Touch verschieben, an Eck-Griffen skalieren und am runden Griff drehen
- Texte durch kurzes Antippen bearbeiten; Position, Größe und Drehung sind auch numerisch einstellbar
- **Vorlagen-Browser** mit Suche und kompakten Karten aus Etiketten-Miniatur und Name;
  dieselbe Kartenanzeige auch auf dem Startbildschirm, Vorlagen lokal speichern, öffnen,
  löschen sowie als JSON exportieren/importieren
- **Direktdruck per Bluetooth (Web Bluetooth)** auf den M200, inklusive
  Druckdichte (1–8) und Exemplarzahl; der Etikettenabstand wird nur zwischen Exemplaren ausgegeben
- Bilder werden beim Druck mit Floyd-Steinberg-Dithering auf 1 Bit reduziert,
  Text und Codes bleiben gestochen scharf
- Nach dem ersten Laden **vollständig offline** nutzbar (Service Worker)
- Druckkopfbreite 75 mm (608 Punkte, 203 DPI), Etiketten werden zentriert
  ausgegeben; gängige Phomemo-Formate als Vorlagen, runde Etiketten werden kreisförmig begrenzt

## Nutzung

### GitHub Pages (Hosting)

1. Repository auf GitHub öffnen → **Settings → Pages**
2. **Source:** „Deploy from a branch“, **Branch:** `main`, Ordner `/ (root)` → Save
3. Nach ein bis zwei Minuten ist die App unter
   `https://<username>.github.io/<repository>/` erreichbar.

### Vorlagen-Browser

- Im Bereich **„Vorlagen“** und auf dem **Startbildschirm** erscheinen gespeicherte Vorlagen als kompakte Karten mit Miniatur und Name.
- Ein Klick auf eine Karte öffnet die Vorlage direkt im Editor. Im Vorlagen-Browser entfernt das kleine **×-Symbol** eine Vorlage.
- Über die Suche lassen sich Vorlagen nach Namen filtern. Formatdetails und eine große Detailansicht werden bewusst nicht angezeigt, damit mehr Vorlagen gleichzeitig sichtbar sind.

### Etiketten auswählen

1. Unter **„Neues Etikett“** zuerst den Hersteller und danach die Etikette auswählen.
2. Breite, Höhe und Form werden aus dem Format übernommen; die separaten Maßfelder sind
   dabei ausgeblendet. Bei **„Benutzerdefiniert“** lassen sich eigene Maße eingeben.
3. Den **Abstand zwischen Etiketten** an die verwendete Rolle anpassen. Die voreingestellten
   **2 mm sind ein editierbarer Startwert und keine einheitliche Herstellerangabe**: Phomemo
   veröffentlicht die Formate, aber keine verlässlichen Abstandswerte für alle Rollen.
   Abweichungen werden je Format lokal gespeichert. `0 mm` ist für Endlosmaterial vorgesehen.

Quellen für die Formatrecherche: [Phomemo M200/M220/M221-Etiketten](https://phomemo.com/collections/labels-for-m200-m220-m221)
und [offizielles M200-Bundle](https://phomemo.com/products/m200-thermal-label-printer-bundle).

### Drucken

- **Browser:** Chrome oder Edge (Web Bluetooth). Firefox und Safari
  unterstützen kein Web Bluetooth.
- Drucker einschalten, die **Phomemo-App auf dem Smartphone schließen**
  (der M200 nimmt nur eine Bluetooth-Verbindung gleichzeitig an).
- Im Hamburger-Menü unter **„Drucker“** das Modell **„Phomemo M200“** auswählen.
  Die Druckeinstellungen gelten jeweils nur für das ausgewählte Modell.
- In der App **„Drucker verbinden“** klicken und den M200 auswählen.
  Wird er nicht gefunden: Option **„Alle Bluetooth-Geräte anzeigen“**
  aktivieren und erneut verbinden.
- Etikett gestalten und **„Drucken“** klicken.

### Am iPhone/iPad

Safari und andere WebKit-Browser unterstützen kein Web Bluetooth. Zum
Direktdruck wird daher ein Web-BLE-Browser wie
**[Bluefy](https://bluefy.app/)** benötigt:

1. Bluefy installieren und die App über ihre **HTTPS-Adresse** öffnen.
2. Drucker einschalten und die **Phomemo-App vollständig schließen**.
3. **„Drucker verbinden“** antippen. Auf iOS zeigt die App automatisch
   **alle Bluetooth-Geräte** an; die entsprechende Option ist dabei aktiv
   und deaktiviert, damit sie nicht versehentlich umgeschaltet wird.
4. M200 auswählen und drucken.

In Safari lassen sich Etiketten weiterhin erstellen und verwalten, aber
nicht direkt drucken.

### Lokal testen

```bash
python3 -m http.server 8080
# dann http://localhost:8080 öffnen (localhost gilt als sicherer Kontext,
# Web Bluetooth funktioniert hier ebenfalls)
```

## Entwicklung

Keine Abhängigkeiten, kein Build-Schritt – reines HTML/CSS/JavaScript.

```bash
npm test   # Unit-, UI- und Funktionstests (Node >= 18)
```

Struktur:

| Pfad | Inhalt |
| --- | --- |
| `js/label.js` | Etiketten-Modell, Element-Standardwerte, Formate und Abstands-Normalisierung |
| `js/label-catalog.js` | Erweiterbarer Katalog für Etikettenhersteller und Formate |
| `js/geometry.js` | Rotierte Trefferflächen, Auswahlrahmen und Griffpositionen |
| `js/render.js` | Rendert Etiketten auf Canvas, misst Text und erzeugt das 1-Bit-Druckraster |
| `js/raster.js` | Reine Raster-Funktionen (Schwellwert, Dithering, Bit-Packing) |
| `js/printer.js` | M200-Druckjob und Web-Bluetooth-Transport |
| `js/printers.js` | Erweiterbare Druckermodell-Registry und Modell-Standardwerte |
| `js/storage.js` | Lokaler Speicher (Vorlagen, Drucker- und Formateinstellungen) |
| `js/ui.js` | Menünavigation und sichtbare Bereiche |
| `js/app.js` | Oberfläche und Ablaufsteuerung |
| `icons/logo.png`, `icons/brand-*.png` | Logo für App-Titel und Anwendungssymbole |
| `sw.js` | Service Worker für Offline-Betrieb |
| `tests/` | Node-Unit-Tests |

Lizenzen eingebundener Bibliotheken und Protokoll-Quellen:
siehe [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Datenschutz

Die App enthält keine Analyse-, Tracking- oder Werbedienste und lädt zur
Laufzeit keine externen Ressourcen. Es werden keine Daten übertragen –
außer der Druckauftrag geht per Bluetooth direkt an den eigenen Drucker.
