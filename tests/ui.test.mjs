import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStatusLog, isViewId, showView } from '../js/ui.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
const styles = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const svgIcon = readFileSync(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

const requiredIds = [
	'addText', 'addQr', 'addBarcode', 'addImage', 'imageInput',
	'connectBtn', 'printerStatus', 'printViewStatus', 'printBtn',
	'density', 'densityValue', 'copies', 'showAllDevices', 'showAllDevicesHint',
	'labelName', 'labelWidth', 'labelHeight', 'labelGapMm', 'labelGapHint', 'presetSelect', 'labelInfo', 'labelWidthHint',
	'preview', 'elementProps', 'log',
	'templateName', 'saveTemplate', 'templateList', 'templateSearch', 'templateCount', 'exportBtn', 'importBtn', 'importInput',
	'brandHome', 'startViewTitle', 'startViewDescription', 'newLabelForm', 'newLabelName', 'newLabelManufacturer', 'newLabelPreset',
	'newLabelDimensions', 'newLabelWidth', 'newLabelHeight', 'newLabelGapMm', 'newLabelGapHint', 'startTemplateList', 'resumeLabelBtn',
	'mainMenuBtn', 'mainMenu', 'printerSubmenu', 'printerModelOptions', 'printerModelName', 'menuPrinterModelName',
];

test('UI: Alle IDs sind eindeutig und alle benötigten Bedienelemente vorhanden', () => {
	assert.equal(new Set(ids).size, ids.length, 'Doppelte HTML-IDs gefunden');
	for (const id of requiredIds) {
		assert.ok(ids.includes(id), `Fehlende ID: ${id}`);
	}
});

test('UI: Navigation und Bereiche verwenden dieselben vier Ziele', () => {
	const targets = [...html.matchAll(/data-view-target="([^"]+)"/g)].map((match) => match[1]);
	const views = [...html.matchAll(/data-view="([^"]+)"/g)].map((match) => match[1]);
	assert.deepEqual([...new Set(targets)].sort(), ['editor', 'print', 'start', 'templates']);
	assert.deepEqual([...new Set(views)].sort(), ['editor', 'print', 'start', 'templates']);
	for (const view of ['start', 'editor', 'print', 'templates']) {
		assert.ok(targets.filter((target) => target === view).length >= 2, `Zu wenige Navigationslinks für ${view}`);
		assert.equal(isViewId(view), true);
	}
	assert.equal(isViewId('unknown'), false);
});

test('Navigation: Unbekanntes Ziel öffnet die Auswahl, danach folgt Editor und Druckdialog', () => {
	const originals = new Map(['document', 'window', 'CustomEvent'].map((name) => [
		name,
		Object.getOwnPropertyDescriptor(globalThis, name),
	]));
	const sections = ['start', 'editor', 'print', 'templates'].map((view) => ({ dataset: { view }, hidden: false }));
	const buttons = ['start', 'editor', 'print', 'templates'].map((view) => ({
		dataset: { viewTarget: view },
		classList: { toggle: () => {} },
		attributes: new Map(),
		setAttribute(name, value) { this.attributes.set(name, value); },
		removeAttribute(name) { this.attributes.delete(name); },
	}));
	const events = [];
	Object.defineProperty(globalThis, 'document', {
		configurable: true,
		value: {
			title: '',
			querySelectorAll: (selector) => selector === '[data-view]' ? sections : buttons,
		},
	});
	Object.defineProperty(globalThis, 'window', {
		configurable: true,
		value: {
			location: { hash: '' },
			history: { pushState: (state, title, hash) => { window.location.hash = hash; } },
			scrollTo: () => {},
			dispatchEvent: (event) => events.push(event),
		},
	});
	Object.defineProperty(globalThis, 'CustomEvent', {
		configurable: true,
		value: class CustomEvent {
			constructor(type, options) {
				this.type = type;
				this.detail = options.detail;
			}
		},
	});
	try {
		assert.equal(showView('unknown', { updateHistory: false }), 'start');
		assert.equal(showView('editor'), 'editor');
		assert.equal(showView('print'), 'print');
		assert.deepEqual(sections.map((section) => section.hidden), [true, true, false, true]);
		assert.equal(window.location.hash, '#print');
		assert.deepEqual(events.map((event) => event.detail.view), ['start', 'editor', 'print']);
		assert.equal(buttons.find((button) => button.dataset.viewTarget === 'print').attributes.get('aria-current'), 'page');
	} finally {
		for (const [name, descriptor] of originals) {
			if (descriptor) Object.defineProperty(globalThis, name, descriptor);
			else delete globalThis[name];
		}
	}
});

test('UI: Logo und Module sind in App und Offline-Cache eingebunden', () => {
	assert.match(html, /src="icons\/logo\.png"/);
	assert.match(html, /href="icons\/brand-192\.png"/);
	assert.match(serviceWorker, /'js\/ui\.js'/);
	assert.match(serviceWorker, /'js\/printers\.js'/);
	assert.match(serviceWorker, /'js\/label-catalog\.js'/);
	assert.match(serviceWorker, /'icons\/logo\.png'/);
	assert.match(serviceWorker, /'icons\/brand-192\.png'/);
	assert.match(serviceWorker, /'icons\/brand-512\.png'/);
	assert.deepEqual(manifest.icons.slice(0, 2).map((icon) => icon.src), [
		'icons/brand-192.png',
		'icons/brand-512.png',
	]);
});

function createFakeLog() {
	const classes = new Set();
	return {
		textContent: '',
		classList: {
			toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
			remove: (name) => classes.delete(name),
			contains: (name) => classes.has(name),
		},
	};
}

test('Statuslog: Normale Meldungen blenden nach vier Sekunden aus', () => {
	const element = createFakeLog();
	const timers = [];
	const cancelled = [];
	const show = createStatusLog(element, {
		displayMs: 4000,
		schedule: (callback, ms) => {
			timers.push({ callback, ms });
			return timers.length;
		},
		cancel: (timer) => cancelled.push(timer),
	});
	show('Verbunden mit M200');
	show('Druckauftrag fertig');
	assert.deepEqual(cancelled, [1]);
	assert.equal(timers[1].ms, 4000);
	assert.equal(element.textContent, 'Druckauftrag fertig');
	timers[1].callback();
	assert.equal(element.textContent, '');
});

test('Statuslog: Fehlermeldungen bleiben sichtbar', () => {
	const element = createFakeLog();
	const timers = [];
	const show = createStatusLog(element, {
		schedule: (callback, ms) => timers.push({ callback, ms }),
		cancel: () => {},
	});
	show('Verbindung fehlgeschlagen', true);
	assert.equal(timers.length, 0);
	assert.equal(element.textContent, 'Verbindung fehlgeschlagen');
	assert.equal(element.classList.contains('error'), true);
});

test('UI: Etikettenauswahl ist eine normale Seite und kein Dialog', () => {
	assert.doesNotMatch(html, /<dialog\b/);
	assert.doesNotMatch(app, /showModal|openStartDialog|closeStartDialog/);
	assert.match(html, /<section class="app-view start-view" data-view="start"/);
	assert.match(html, /<h1 id="startViewTitle">Etikettenauswahl<\/h1>/);
	assert.match(html, /Schritt 1 von 3/);
	assert.match(html, /Schritt 2 von 3/);
	assert.match(html, /Schritt 3 von 3/);
	assert.match(app, /\$\('brandHome'\)\.addEventListener\('click', \(\) => showView\('start'\)\)/);
});

test('UI: Startseite und Logos ohne gelbe Hintergrundflächen', () => {
	const brandRule = styles.match(/\.brand-mark\s*\{([^}]+)\}/s)?.[1] ?? '';
	const startLogoRule = styles.match(/\.start-panel-header > img\s*\{([^}]+)\}/s)?.[1] ?? '';
	for (const rule of [brandRule, startLogoRule]) {
		assert.match(rule, /background:\s*transparent/);
		assert.doesNotMatch(rule, /accent-soft/);
	}
	assert.doesNotMatch(svgIcon, /<rect[^>]+fill="#F7F7F5"/);
});

test('UI: Etikettendetails liegen in der Etikettenauswahl statt im Editor', () => {
	const start = html.split('<section class="app-view start-view" data-view="start"')[1].split('<section class="app-view" data-view="editor"')[0];
	const editor = html.split('<section class="app-view" data-view="editor"')[1].split('<section class="app-view" data-view="print"')[0];
	for (const id of ['labelName', 'presetSelect', 'labelWidth', 'labelHeight']) {
		assert.doesNotMatch(editor, new RegExp(`id="${id}"`));
		assert.match(start, new RegExp(`id="${id}"`));
	}
	assert.match(start, /id="newLabelDimensions" class="field-row" hidden/);
	assert.match(start, /<summary>Aktuelles Etikett bearbeiten<\/summary>/);
	assert.match(editor, /Weiter zum Druckdialog/);
});

test('UI: Kompakte Vorlagenkarten im Browser und auf dem Startbildschirm', () => {
	assert.match(html, /id="templateSearch" type="search"/);
	assert.match(html, /id="templateList" class="template-grid"/);
	assert.match(html, /id="startTemplateList" class="template-grid start-template-grid"/);
	assert.match(html, /id="templateCount" class="view-badge"/);
	assert.doesNotMatch(html, /templatePreview|template-preview-details/);
	assert.match(app, /function createTemplateCard/);
	assert.match(app, /async function renderTemplateThumbnail/);
	assert.doesNotMatch(app, /appendTemplateDetail|refreshTemplatePreview/);
});

test('UI: Hersteller und Etikettenabstand liegen in der Auswahl statt im Druckmenü', () => {
	const start = html.split('<section class="app-view start-view" data-view="start"')[1].split('<section class="app-view" data-view="editor"')[0];
	const print = html.split('<section class="app-view" data-view="print"')[1].split('<section class="app-view" data-view="templates"')[0];
	for (const id of ['newLabelManufacturer', 'newLabelPreset', 'newLabelGapMm', 'labelGapMm']) {
		assert.match(start, new RegExp(`id="${id}"`));
	}
	assert.doesNotMatch(print, /id="feedMm"|id="feedEnabled"|Vorschub nach dem Druck/);
	assert.match(print, /id="copies"/);
	assert.match(print, /Abstand zwischen den Exemplaren wird in der Etikettenauswahl festgelegt/);
});

test('UI: Hamburger-Hauptmenü enthält Druckerauswahl und permanente Modellanzeige', () => {
	const header = html.split('<header class="app-header">')[1].split('</header>')[0];
	const menu = header.split('<div id="mainMenu"')[1];
	assert.match(html, /<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"\/><\/symbol>/);
	assert.match(header, /id="mainMenuBtn"[^>]+aria-expanded="false"[^>]+aria-controls="mainMenu"/);
	assert.match(header, /<use href="#i-menu"\/>/);
	assert.match(menu, /<details id="printerSubmenu"/);
	assert.match(menu, /id="printerModelOptions"/);
	assert.match(menu, /Druckeinstellungen öffnen/);
	assert.ok(header.indexOf('id="printerModelName"') < header.indexOf('<div id="mainMenu"'));
	assert.match(header, /id="printerModelName" data-printer-model>Phomemo M200/);
	assert.match(app, /for \(const model of PRINTER_MODELS\)/);
	assert.match(app, /storage\.savePrinterSettings\(state\.selectedPrinterId, state\.settings\)/);
});
