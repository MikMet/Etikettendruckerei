import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStatusLog, isViewId } from '../js/ui.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
const styles = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
const svgIcon = readFileSync(new URL('../icons/icon.svg', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

const requiredIds = [
	'addText', 'addQr', 'addBarcode', 'addImage', 'imageInput',
	'connectBtn', 'printerStatus', 'printViewStatus', 'printBtn',
	'density', 'densityValue', 'feedEnabled', 'feedMm', 'copies', 'showAllDevices', 'showAllDevicesHint',
	'labelName', 'labelWidth', 'labelHeight', 'presetSelect', 'labelInfo',
	'preview', 'elementProps', 'log',
	'templateName', 'saveTemplate', 'templateList', 'exportBtn', 'importBtn', 'importInput',
	'brandHome', 'startDialog', 'newLabelForm', 'newLabelName', 'newLabelPreset',
	'newLabelWidth', 'newLabelHeight', 'startTemplateList', 'resumeLabelBtn',
];

test('UI: Alle IDs sind eindeutig und alle benötigten Bedienelemente vorhanden', () => {
	assert.equal(new Set(ids).size, ids.length, 'Doppelte HTML-IDs gefunden');
	for (const id of requiredIds) {
		assert.ok(ids.includes(id), `Fehlende ID: ${id}`);
	}
});

test('UI: Navigation und Bereiche verwenden dieselben drei Ziele', () => {
	const targets = [...html.matchAll(/data-view-target="([^"]+)"/g)].map((match) => match[1]);
	const views = [...html.matchAll(/data-view="([^"]+)"/g)].map((match) => match[1]);
	assert.deepEqual([...new Set(targets)].sort(), ['editor', 'print', 'templates']);
	assert.deepEqual([...new Set(views)].sort(), ['editor', 'print', 'templates']);
	for (const view of ['editor', 'print', 'templates']) {
		assert.ok(targets.filter((target) => target === view).length >= 2, `Zu wenige Navigationslinks für ${view}`);
	}
	assert.equal(isViewId('editor'), true);
	assert.equal(isViewId('print'), true);
	assert.equal(isViewId('templates'), true);
	assert.equal(isViewId('unknown'), false);
});

test('UI: Logo und neue Module sind in App und Offline-Cache eingebunden', () => {
	assert.match(html, /src="icons\/logo\.png"/);
	assert.match(html, /href="icons\/brand-192\.png"/);
	assert.match(serviceWorker, /'js\/ui\.js'/);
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

test('UI: Startdialog mit App-Titel und Logos ohne gelbe Hintergrundflächen', () => {
	assert.match(html, /<h2 id="startDialogTitle">Etikettendruckerei<\/h2>/);
	const brandRule = styles.match(/\.brand-mark\s*\{([^}]+)\}/s)?.[1] ?? '';
	const dialogLogoRule = styles.match(/\.start-dialog-header > img\s*\{([^}]+)\}/s)?.[1] ?? '';
	for (const rule of [brandRule, dialogLogoRule]) {
		assert.match(rule, /background:\s*transparent/);
		assert.doesNotMatch(rule, /accent-soft/);
	}
	assert.doesNotMatch(svgIcon, /<rect[^>]+fill="#F7F7F5"/);
});

test('UI: Etikettendetails liegen nicht mehr im Editor, sondern im Startdialog', () => {
	const editor = html.split('<section class="app-view" data-view="editor"')[1].split('<section class="app-view" data-view="print"')[0];
	const dialog = html.split('<dialog id="startDialog"')[1].split('</dialog>')[0];
	for (const id of ['labelName', 'presetSelect', 'labelWidth', 'labelHeight']) {
		assert.doesNotMatch(editor, new RegExp(`id="${id}"`));
		assert.match(dialog, new RegExp(`id="${id}"`));
	}
	assert.match(dialog, /<summary>Aktuelles Etikett bearbeiten<\/summary>/);
});
