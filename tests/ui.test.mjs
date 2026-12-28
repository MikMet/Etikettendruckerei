import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isViewId } from '../js/ui.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

const requiredIds = [
	'addText', 'addQr', 'addBarcode', 'addImage', 'imageInput',
	'connectBtn', 'printerStatus', 'printViewStatus', 'printBtn',
	'density', 'densityValue', 'feedEnabled', 'feedMm', 'copies', 'showAllDevices', 'showAllDevicesHint',
	'labelName', 'labelWidth', 'labelHeight', 'presetSelect', 'labelInfo',
	'preview', 'elementProps', 'log',
	'templateName', 'saveTemplate', 'templateList', 'exportBtn', 'importBtn', 'importInput',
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
