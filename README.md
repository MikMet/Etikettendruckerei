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
- Etikettenauswahl für **neue Etiketten mit Formatwahl** oder das Öffnen einer
  **gespeicherten Vorlage**; der zuletzt bearbeitete Stand kann fortgesetzt werden.
  Name, Format und Maße des aktuellen Etiketts lassen sich dort einklappbar bearbeiten
- Statusmeldungen wie „Verbunden mit …“ blenden sich nach vier Sekunden automatisch aus
- Etiketten frei gestalten: **Text**, **QR-Codes**, **Barcodes** (Code 128,
  EAN-13/EAN-8, UPC-A, Code 39, ITF-14) und **Bilder/Logos**
- Textrahmen passen sich live an Text und Schriftgröße an
- Elemente per Maus oder Touch verschieben, an Eck-Griffen skalieren und am runden Griff drehen
- Texte durch kurzes Antippen bearbeiten; Position, Größe und Drehung sind auch numerisch einstellbar
- **Vorlagen** lokal speichern, laden und löschen; Etiketten als JSON
  exportieren/importieren
- **Direktdruck per Bluetooth (Web Bluetooth)** auf den M200, inklusive
  Druckdichte (1–8), Vorschub und Exemplarzahl
- Bilder werden beim Druck mit Floyd-Steinberg-Dithering auf 1 Bit reduziert,
  Text und Codes bleiben gestochen scharf
- Nach dem ersten Laden **vollständig offline** nutzbar (Service Worker)
- Druckkopfbreite 75 mm (608 Punkte, 203 DPI), Etiketten werden zentriert
  ausgegeben; gängige Etikettenformate als Vorlagen (50×30, 40×30, 57×32 …)

## Nutzung

### GitHub Pages (Hosting)

1. Repository auf GitHub öffnen → **Settings → Pages**
2. **Source:** „Deploy from a branch“, **Branch:** `main`, Ordner `/ (root)` → Save
3. Nach ein bis zwei Minuten ist die App unter
   `https://<username>.github.io/<repository>/` erreichbar.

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
npm test   # Unit- und UI-Tests (Node >= 18)
```

Struktur:

| Pfad | Inhalt |
| --- | --- |
| `js/label.js` | Etiketten-Modell, Element-Standardwerte, Formate |
| `js/geometry.js` | Rotierte Trefferflächen, Auswahlrahmen und Griffpositionen |
| `js/render.js` | Rendert Etiketten auf Canvas, misst Text und erzeugt das 1-Bit-Druckraster |
| `js/raster.js` | Reine Raster-Funktionen (Schwellwert, Dithering, Bit-Packing) |
| `js/printer.js` | M200-Druckjob und Web-Bluetooth-Transport |
| `js/printers.js` | Erweiterbare Druckermodell-Registry und Modell-Standardwerte |
| `js/storage.js` | Lokaler Speicher (Vorlagen, modellspezifische Einstellungen) |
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
