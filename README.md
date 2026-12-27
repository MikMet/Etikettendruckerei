# Etikettendruckerei

Offline-Etiketteneditor mit Direktdruck für den **Phomemo M200** – als schlanke
Web-App (PWA) ohne Build-Schritt, **ohne Telemetrie, ohne Tracking, ohne
Online-Funktionen**. Alle Daten (Etiketten, Vorlagen, Bilder) bleiben im
Browser (localStorage) auf dem eigenen Gerät.

## Funktionen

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
- In der App **„Drucker verbinden“** klicken und den M200 auswählen.
  Wird er nicht gefunden: Option **„Alle Bluetooth-Geräte anzeigen“**
  aktivieren und erneut verbinden.
- Etikett gestalten und **„Drucken“** klicken.

### Am iPhone/iPad

Etiketten lassen sich erstellen und verwalten. **Gedruckt werden kann vom
iPhone aus nicht**: Apple erlaubt Web Bluetooth in iOS-Browsern nicht. Der
Druck erfolgt am Notebook/PC (Windows, macOS, Linux) oder Android. Eine
native iOS-Hülle (Phase 2) ist eine mögliche Erweiterung.

### Lokal testen

```bash
python3 -m http.server 8080
# dann http://localhost:8080 öffnen (localhost gilt als sicherer Kontext,
# Web Bluetooth funktioniert hier ebenfalls)
```

## Entwicklung

Keine Abhängigkeiten, kein Build-Schritt – reines HTML/CSS/JavaScript.

```bash
npm test   # Unit-Tests fuer Raster-Encoder und M200-Druckjob (Node >= 18)
```

Struktur:

| Pfad | Inhalt |
| --- | --- |
| `js/label.js` | Etiketten-Modell, Element-Standardwerte, Formate |
| `js/geometry.js` | Rotierte Trefferflächen, Auswahlrahmen und Griffpositionen |
| `js/render.js` | Rendert Etiketten auf Canvas, misst Text und erzeugt das 1-Bit-Druckraster |
| `js/raster.js` | Reine Raster-Funktionen (Schwellwert, Dithering, Bit-Packing) |
| `js/printer.js` | M200-Druckjob und Web-Bluetooth-Transport |
| `js/storage.js` | Lokaler Speicher (Vorlagen, Einstellungen) |
| `js/app.js` | Oberfläche und Ablaufsteuerung |
| `sw.js` | Service Worker für Offline-Betrieb |
| `tests/` | Node-Unit-Tests |

Lizenzen eingebundener Bibliotheken und Protokoll-Quellen:
siehe [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Datenschutz

Die App enthält keine Analyse-, Tracking- oder Werbedienste und lädt zur
Laufzeit keine externen Ressourcen. Es werden keine Daten übertragen –
außer der Druckauftrag geht per Bluetooth direkt an den eigenen Drucker.
