import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrinterJob, initMainMenu, initPrinterOptions, initStartView, state } from '../js/app.js';
import { M200, buildM200Job } from '../js/printer.js';
import { PRINTER_MODELS } from '../js/printers.js';
import * as storage from '../js/storage.js';
import {
	FakeElement,
	FakeDocument,
	FakeWindow,
	createLocalStorage,
	installGlobals,
} from './helpers/fake-dom.mjs';

function resetState() {
	state.label = { version: 1, name: 'Etikett', widthMm: 50, heightMm: 30, elements: [] };
	state.selectedId = null;
	state.selectedPrinterId = M200.id;
	state.settings = { ...M200.defaultSettings };
	state.printing = false;
	state.transport = {
		disconnectCalls: 0,
		disconnect() { this.disconnectCalls += 1; },
		isConnected: () => false,
		getDeviceName: () => '',
	};
}

function createPrinterDom() {
	const document = new FakeDocument();
	const window = new FakeWindow();
	for (const id of [
		'mainMenuBtn', 'mainMenu', 'printerModelOptions', 'newLabelWidth', 'labelWidth',
		'labelWidthHint', 'labelInfo', 'density', 'densityValue', 'feedEnabled', 'feedMm',
		'copies', 'showAllDevices', 'showAllDevicesHint', 'printerStatus', 'printViewStatus',
		'printBtn', 'connectBtn', 'printerModelName', 'menuPrinterModelName',
	]) document.register(id);

	const wrapper = new FakeElement();
	const navigationItem = new FakeElement('button');
	navigationItem.dataset.viewTarget = 'print';
	document.getElementById('mainMenu').hidden = true;
	document.getElementById('mainMenu').appendChild(navigationItem);
	document.setQuery('.main-menu-wrapper', wrapper);

	const statusText = new FakeElement('span');
	statusText.dataset.statusText = '';
	document.getElementById('printerStatus').appendChild(statusText);
	document.getElementById('printBtn').appendChild(new FakeElement('span'));
	const connectLabel = new FakeElement('span');
	connectLabel.dataset.connectLabel = '';
	document.getElementById('connectBtn').appendChild(connectLabel);

	document.setQueryAll('[data-printer-model]', [
		document.getElementById('printerModelName'),
		document.getElementById('menuPrinterModelName'),
	]);
	document.setQueryAll('input[name="printer-model"]', () => (
		document.getElementById('printerModelOptions').querySelectorAll('input')
	));
	document.setQuery('.range-labels span:first-child', new FakeElement('span'));
	document.setQuery('.range-labels span:last-child', new FakeElement('span'));
	return { document, window, wrapper, navigationItem };
}

function createWorkflowDom() {
	const document = new FakeDocument();
	const window = new FakeWindow();
	for (const id of [
		'newLabelPreset', 'newLabelName', 'newLabelWidth', 'newLabelHeight', 'newLabelForm',
		'resumeLabelBtn', 'brandHome', 'labelName', 'labelWidth', 'labelHeight', 'presetSelect',
		'elementProps', 'labelInfo', 'preview',
	]) document.register(id);
	document.getElementById('newLabelName').value = 'Etikett';
	document.getElementById('newLabelWidth').value = '50';
	document.getElementById('newLabelHeight').value = '30';
	document.getElementById('preview').context = {
		fillRect() {},
		save() {},
		restore() {},
	};
	const canvasArea = new FakeElement();
	canvasArea.clientWidth = 600;
	document.setQuery('.canvas-area', canvasArea);

	const sections = ['start', 'editor', 'print', 'templates'].map((view) => {
		const section = new FakeElement('section');
		section.dataset.view = view;
		section.hidden = view !== 'start';
		return section;
	});
	const buttons = ['start', 'editor', 'print', 'templates'].map((view) => {
		const button = new FakeElement('button');
		button.dataset.viewTarget = view;
		return button;
	});
	document.setQueryAll('[data-view]', sections);
	document.setQueryAll('[data-view-target]', buttons);
	return { document, window, sections };
}

test('Hauptmenü: öffnet, schließt bei Navigation, Außenklick, Escape und Viewwechsel', () => {
	const { document, window, wrapper, navigationItem } = createPrinterDom();
	const restore = installGlobals({ document, window });
	try {
		initMainMenu();
		const button = document.getElementById('mainMenuBtn');
		const menu = document.getElementById('mainMenu');
		assert.equal(menu.hidden, true);
		button.dispatch('click');
		assert.equal(menu.hidden, false);
		assert.equal(button.getAttribute('aria-expanded'), 'true');
		navigationItem.dispatch('click');
		assert.equal(menu.hidden, true);

		button.dispatch('click');
		document.dispatch('click', { target: new FakeElement() });
		assert.equal(menu.hidden, true);
		button.dispatch('click');
		document.dispatch('click', { target: wrapper });
		assert.equal(menu.hidden, false);

		document.dispatch('keydown', { key: 'Escape' });
		assert.equal(menu.hidden, true);
		assert.equal(button.focused, true);
		button.dispatch('click');
		window.dispatch('app:viewchange');
		assert.equal(menu.hidden, true);
		assert.equal(button.getAttribute('aria-label'), 'Hauptmenü öffnen');
	} finally {
		restore();
	}
});

test('Druckerauswahl: erzeugt Modelloptionen, wechselt Einstellungen und sperrt den Wechsel während des Drucks', () => {
	const futureModel = {
		...M200,
		id: 'future-printer',
		name: 'Future Printer',
		maxWidthMm: 60,
		bluetoothNamePrefixes: ['Future'],
		defaultSettings: { ...M200.defaultSettings, density: 4, feedMm: 7, copies: 2 },
	};
	PRINTER_MODELS.push(futureModel);
	const { document, window } = createPrinterDom();
	const localStorage = createLocalStorage();
	const restore = installGlobals({ document, window, localStorage });
	try {
		resetState();
		storage.savePrinterSettings(futureModel.id, futureModel.defaultSettings);
		initPrinterOptions();
		const inputs = document.getElementById('printerModelOptions').querySelectorAll('input');
		assert.deepEqual(inputs.map((input) => input.value), [M200.id, futureModel.id]);
		assert.deepEqual(inputs.map((input) => input.checked), [true, false]);

		inputs[1].dispatch('change');
		assert.equal(state.selectedPrinterId, futureModel.id);
		assert.equal(state.settings.density, 4);
		assert.equal(state.settings.feedMm, 7);
		assert.equal(state.settings.copies, 2);
		assert.equal(storage.loadSelectedPrinterId(), futureModel.id);
		assert.equal(state.transport.disconnectCalls, 1);
		assert.equal(document.getElementById('printerModelName').textContent, futureModel.name);
		assert.equal(document.getElementById('menuPrinterModelName').textContent, futureModel.name);
		assert.equal(document.getElementById('newLabelWidth').max, 60);
		assert.equal(document.getElementById('density').value, 4);
		assert.equal(document.getElementById('copies').value, 2);
		assert.deepEqual(inputs.map((input) => input.checked), [false, true]);

		state.printing = true;
		inputs[0].dispatch('change');
		assert.equal(state.selectedPrinterId, futureModel.id);
		assert.equal(state.transport.disconnectCalls, 1);
		assert.deepEqual(inputs.map((input) => input.checked), [false, true]);
	} finally {
		PRINTER_MODELS.pop();
		restore();
	}
});

test('Etikettenauswahl: Formular erstellt das Etikett und die Buttons führen durch den Workflow', async () => {
	const { document, window, sections } = createWorkflowDom();
	const localStorage = createLocalStorage();
	class FakeCustomEvent {
		constructor(type, options) {
			this.type = type;
			this.detail = options.detail;
		}
	}
	const restore = installGlobals({
		document,
		window,
		localStorage,
		CustomEvent: FakeCustomEvent,
	});
	try {
		resetState();
		initStartView();
		document.getElementById('newLabelName').value = 'Testetikett';
		document.getElementById('newLabelWidth').value = '40';
		document.getElementById('newLabelHeight').value = '20';
		const submit = document.getElementById('newLabelForm').dispatch('submit');
		await new Promise((resolve) => setImmediate(resolve));

		assert.equal(submit.defaultPrevented, true);
		assert.equal(state.label.name, 'Testetikett');
		assert.equal(state.label.widthMm, 40);
		assert.equal(state.label.heightMm, 20);
		assert.equal(storage.loadCurrent().name, 'Testetikett');
		assert.equal(window.location.hash, '#editor');
		assert.equal(document.title, 'Gestalten · Etikettendruckerei');
		assert.deepEqual(sections.map((section) => section.hidden), [true, false, true, true]);

		document.getElementById('brandHome').dispatch('click');
		assert.equal(window.location.hash, '#start');
		assert.deepEqual(sections.map((section) => section.hidden), [false, true, true, true]);
		document.getElementById('resumeLabelBtn').dispatch('click');
		assert.equal(window.location.hash, '#editor');
	} finally {
		restore();
	}
});

test('Druckjob: wählt das M200-Protokoll und meldet fehlende Protokolle', () => {
	const raster = { data: new Uint8Array(76 * 4), widthBytes: 76, heightLines: 4 };
	assert.deepEqual(
		buildPrinterJob(M200, raster, { density: 6 }),
		buildM200Job(raster, { density: 6 }),
	);
	assert.throws(
		() => buildPrinterJob({ name: 'Unbekannt', jobType: 'unknown' }, raster, {}),
		/Druckprotokoll für Unbekannt ist nicht implementiert/,
	);
});
