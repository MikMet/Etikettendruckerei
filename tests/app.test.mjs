import test from 'node:test';
import assert from 'node:assert/strict';
import {
	buildPrintJobs,
	buildPrinterJob,
	initMainMenu,
	initPrinterOptions,
	initStartView,
	initTemplateButtons,
	refreshElementProps,
	refreshStartTemplateList,
	refreshTemplateList,
	state,
} from '../js/app.js';
import { createElement as createLabelElement, createLabel, getTextRuns } from '../js/label.js';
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
	state.label = {
		version: 1,
		name: 'Etikett',
		widthMm: 50,
		heightMm: 30,
		manufacturerId: 'custom',
		formatId: 'custom',
		gapMm: 0,
		shape: 'rectangle',
		elements: [],
	};
	state.selectedId = null;
	state.selectedPrinterId = M200.id;
	state.settings = { ...M200.defaultSettings };
	state.printing = false;
	state.selectedTemplateName = null;
	state.templateFilter = '';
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
		'labelWidthHint', 'labelInfo', 'density', 'densityValue',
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
		'newLabelManufacturer', 'newLabelPreset', 'newLabelName', 'newLabelDimensions', 'newLabelWidth', 'newLabelHeight',
		'newLabelGapMm', 'newLabelGapHint', 'newLabelForm', 'resumeLabelBtn', 'brandHome',
		'labelName', 'labelWidth', 'labelHeight', 'labelGapMm', 'labelGapHint', 'presetSelect',
		'elementProps', 'labelInfo', 'preview',
	]) document.register(id);
	document.getElementById('newLabelName').value = 'Etikett';
	document.getElementById('newLabelWidth').value = '50';
	document.getElementById('newLabelHeight').value = '30';
	document.getElementById('preview').context = {
		fillRect() {},
		save() {},
		restore() {},
		beginPath() {},
		arc() {},
		clip() {},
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

function createTemplateBrowserDom() {
	const document = new FakeDocument();
	const window = new FakeWindow();
	for (const id of [
		'templateList', 'templateSearch', 'startTemplateList', 'templateCount',
		'templateName', 'saveTemplate', 'exportBtn', 'importBtn', 'importInput',
	]) document.register(id);
	const createElement = document.createElement.bind(document);
	document.createElement = (tagName) => {
		const element = createElement(tagName);
		if (tagName === 'canvas') {
			element.context = {
				fillRect() {},
				save() {},
				restore() {},
				beginPath() {},
				arc() {},
				clip() {},
			};
		}
		return element;
	};
	return { document, window };
}

function createTextPropsDom() {
	const document = new FakeDocument();
	const window = new FakeWindow();
	for (const id of ['elementProps', 'preview', 'labelInfo']) document.register(id);
	const calls = [];
	const context = {
		measureText(text) { return { width: String(text).length * 8 }; },
		fillText(text, x, y) { calls.push({ text, x, y, font: this.font }); },
		fillRect() {},
		save() {},
		restore() {},
		beginPath() {},
		rect() {},
		clip() {},
		translate() {},
		rotate() {},
		setLineDash() {},
		moveTo() {},
		lineTo() {},
		closePath() {},
		stroke() {},
		fill() {},
		arc() {},
	};
	const createElement = document.createElement.bind(document);
	document.createElement = (tagName) => {
		const element = createElement(tagName);
		if (tagName === 'canvas') element.context = context;
		return element;
	};
	document.getElementById('preview').context = context;
	document.setQuery('.canvas-area', { clientWidth: 600 });
	return { document, window, calls };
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
		defaultSettings: { ...M200.defaultSettings, density: 4, copies: 2, showAllDevices: true },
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
		assert.equal(state.settings.showAllDevices, true);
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

test('Etikettenauswahl: Katalog, Format-Overrides, Custom-Maße und Workflow funktionieren', async () => {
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
		assert.equal(document.getElementById('newLabelManufacturer').value, 'phomemo');
		assert.equal(document.getElementById('newLabelPreset').value, 'phomemo-40x30');
		assert.equal(document.getElementById('newLabelWidth').value, 40);
		assert.equal(document.getElementById('newLabelHeight').value, 30);
		assert.equal(document.getElementById('newLabelWidth').readOnly, true);
		assert.equal(document.getElementById('newLabelDimensions').hidden, true);
		assert.equal(document.getElementById('newLabelGapMm').value, 2);

		document.getElementById('newLabelPreset').value = 'phomemo-50x30';
		document.getElementById('newLabelPreset').dispatch('change');
		assert.equal(document.getElementById('newLabelWidth').value, 50);
		assert.equal(document.getElementById('newLabelHeight').value, 30);
		document.getElementById('newLabelGapMm').value = '2.5';
		document.getElementById('newLabelGapMm').dispatch('change');
		assert.deepEqual(storage.loadLabelFormatOverrides('phomemo-50x30'), { gapMm: 2.5 });
		document.getElementById('newLabelPreset').value = 'phomemo-40x30';
		document.getElementById('newLabelPreset').dispatch('change');
		document.getElementById('newLabelPreset').value = 'phomemo-50x30';
		document.getElementById('newLabelPreset').dispatch('change');
		assert.equal(document.getElementById('newLabelGapMm').value, 2.5);
		document.getElementById('newLabelName').value = 'Testetikett';
		const submit = document.getElementById('newLabelForm').dispatch('submit');
		await new Promise((resolve) => setImmediate(resolve));

		assert.equal(submit.defaultPrevented, true);
		assert.equal(state.label.name, 'Testetikett');
		assert.equal(state.label.widthMm, 50);
		assert.equal(state.label.heightMm, 30);
		assert.equal(state.label.gapMm, 2.5);
		assert.equal(state.label.manufacturerId, 'phomemo');
		assert.equal(state.label.formatId, 'phomemo-50x30');
		assert.equal(state.label.shape, 'rectangle');
		assert.equal(storage.loadCurrent().name, 'Testetikett');
		assert.equal(window.location.hash, '#editor');
		assert.equal(document.title, 'Gestalten · Etikettendruckerei');
		assert.deepEqual(sections.map((section) => section.hidden), [true, false, true, true]);

		document.getElementById('brandHome').dispatch('click');
		assert.equal(window.location.hash, '#start');
		assert.deepEqual(sections.map((section) => section.hidden), [false, true, true, true]);
		document.getElementById('resumeLabelBtn').dispatch('click');
		assert.equal(window.location.hash, '#editor');

		document.getElementById('brandHome').dispatch('click');
		document.getElementById('newLabelManufacturer').value = 'custom';
		document.getElementById('newLabelManufacturer').dispatch('change');
		assert.equal(document.getElementById('newLabelPreset').value, 'custom');
		assert.equal(document.getElementById('newLabelWidth').readOnly, false);
		assert.equal(document.getElementById('newLabelHeight').readOnly, false);
		assert.equal(document.getElementById('newLabelDimensions').hidden, false);
		assert.equal(document.getElementById('newLabelGapMm').value, 0);
		document.getElementById('newLabelWidth').value = '45';
		document.getElementById('newLabelHeight').value = '25';
		document.getElementById('newLabelForm').dispatch('submit');
		await new Promise((resolve) => setImmediate(resolve));
		assert.equal(state.label.widthMm, 45);
		assert.equal(state.label.heightMm, 25);
		assert.equal(state.label.manufacturerId, 'custom');
		assert.equal(state.label.formatId, 'custom');
		assert.equal(state.label.gapMm, 0);
	} finally {
		restore();
	}
});

test('Textinspektor: Inhalt, Formatierung, Ausrichtung und Position in der gewünschten Reihenfolge', async () => {
	const { document, window, calls } = createTextPropsDom();
	const localStorage = createLocalStorage();
	const restore = installGlobals({ document, window, localStorage });
	const flush = () => new Promise((resolve) => setImmediate(resolve));
	try {
		resetState();
		const element = createLabelElement('text', state.label);
		element.text = 'Hallo Welt';
		state.label.elements = [element];
		state.selectedId = element.id;
		refreshElementProps();
		const container = document.getElementById('elementProps');
		assert.equal(container.children.length, 4);
		const [, specific, geometry, remove] = container.children;
		assert.ok(specific.children[0].querySelector('textarea'));
		assert.equal(specific.children[1].querySelector('input').type, 'number');
		assert.equal(specific.children[2].className, 'text-format-actions');
		assert.ok(specific.children[4].querySelector('select'));
		assert.equal(geometry.children[0].textContent, 'X (mm)');
		assert.equal(geometry.children[1].textContent, 'Y (mm)');
		assert.equal(geometry.children.at(-1).textContent, 'Drehung (°)');
		assert.equal(remove.textContent, 'Element löschen');

		const textarea = container.querySelector('textarea');
		const bold = container.querySelectorAll('button').find((button) => button.dataset.format === 'bold');
		const italic = container.querySelectorAll('button').find((button) => button.dataset.format === 'italic');
		textarea.setSelectionRange(0, 5);
		bold.dispatch('click');
		await flush();
		assert.equal(bold.getAttribute('aria-pressed'), 'true');
		assert.equal(textarea.selectionStart, 0);
		assert.equal(textarea.selectionEnd, 5);
		textarea.setSelectionRange(6, 11);
		italic.dispatch('click');
		await flush();
		assert.deepEqual(getTextRuns(element), [
			{ text: 'Hallo', bold: true, italic: false },
			{ text: ' ', bold: false, italic: false },
			{ text: 'Welt', bold: false, italic: true },
		]);
		assert.equal(storage.loadCurrent().elements[0].textFormats.length, 2);

		calls.length = 0;
		textarea.value = 'Hallo liebe Welt';
		textarea.setSelectionRange(6, 6);
		textarea.dispatch('input');
		await flush();
		assert.equal(element.text, 'Hallo liebe Welt');
		assert.deepEqual(getTextRuns(element), [
			{ text: 'Hallo', bold: true, italic: false },
			{ text: ' liebe ', bold: false, italic: false },
			{ text: 'Welt', bold: false, italic: true },
		]);
		assert.deepEqual(calls.map((call) => call.text), ['Hallo', ' liebe ', 'Welt']);
		assert.match(calls[0].font, /^bold /);
		assert.match(calls[2].font, /^italic /);
		assert.equal(storage.loadCurrent().elements[0].text, 'Hallo liebe Welt');
	} finally {
		restore();
	}
});

test('Vorlagen-Browser: kompakte Karten ohne Detaildaten, Suche, Speichern und Löschen', async () => {
	const { document, window } = createTemplateBrowserDom();
	const localStorage = createLocalStorage();
	const restore = installGlobals({ document, window, localStorage });
	const flush = () => new Promise((resolve) => setImmediate(resolve));
	try {
		resetState();
		const addressLabel = createLabel(40, 30, { gapMm: 2 });
		addressLabel.name = 'Adressetikett';
		const roundLabel = createLabel(50, 50, { gapMm: 3, shape: 'round' });
		roundLabel.name = 'Rundlogo';
		storage.saveTemplate('Adressetikett', addressLabel);
		storage.saveTemplate('Rundlogo', roundLabel);
		initTemplateButtons();
		await refreshTemplateList();

		const list = document.getElementById('templateList');
		assert.equal(document.getElementById('templateCount').textContent, '2 Vorlagen');
		assert.equal(list.children.length, 2);
		assert.equal(state.selectedTemplateName, null);
		assert.equal(list.children[0].querySelectorAll('strong')[0].textContent, 'Adressetikett');
		assert.equal(list.children[0].querySelectorAll('small').length, 0);
		assert.equal(list.children[0].querySelectorAll('dl').length, 0);
		assert.ok(list.children[0].querySelectorAll('canvas')[0].width > 0);
		assert.equal(list.children[1].querySelectorAll('canvas')[0].classList.contains('is-round'), true);
		assert.equal(list.children[1].querySelectorAll('button').length, 2);

		const search = document.getElementById('templateSearch');
		search.value = 'adress';
		search.dispatch('input');
		await flush();
		assert.equal(list.children.length, 1);
		assert.equal(document.getElementById('templateCount').textContent, '1 von 2');
		assert.equal(list.children[0].querySelectorAll('strong')[0].textContent, 'Adressetikett');
		search.value = 'nicht vorhanden';
		search.dispatch('input');
		await flush();
		assert.match(list.children[0].textContent, /Keine Vorlagen entsprechen/);

		search.value = '';
		search.dispatch('input');
		await flush();
		const remove = list.children[1].querySelectorAll('button').find((button) => button.textContent === '×');
		remove.dispatch('click');
		await flush();
		assert.deepEqual(storage.loadTemplates().map((template) => template.name), ['Adressetikett']);
		assert.equal(document.getElementById('templateCount').textContent, '1 Vorlage');

		document.getElementById('templateName').value = 'Neue Vorlage';
		state.label = createLabel(30, 20);
		document.getElementById('saveTemplate').dispatch('click');
		await flush();
		assert.equal(state.selectedTemplateName, 'Neue Vorlage');
		assert.equal(storage.loadTemplates().length, 2);
		const newCard = list.children.find((card) => card.querySelectorAll('strong')[0]?.textContent === 'Neue Vorlage');
		assert.ok(newCard);
		assert.equal(newCard.querySelectorAll('button')[0].classList.contains('is-active'), true);
	} finally {
		restore();
	}
});

test('Startbildschirm: zeigt dieselben Miniaturkarten ohne Detaildaten und Lösch-Icon', async () => {
	const { document, window } = createTemplateBrowserDom();
	const localStorage = createLocalStorage();
	const restore = installGlobals({ document, window, localStorage });
	try {
		resetState();
		storage.saveTemplate('Adressetikett', createLabel(40, 30));
		storage.saveTemplate('Rundlogo', createLabel(50, 50, { shape: 'round' }));
		await refreshStartTemplateList();
		const cards = document.getElementById('startTemplateList').children;
		assert.equal(cards.length, 2);
		assert.equal(cards[0].querySelectorAll('strong')[0].textContent, 'Adressetikett');
		assert.equal(cards[1].querySelectorAll('strong')[0].textContent, 'Rundlogo');
		assert.ok(cards[0].querySelectorAll('canvas')[0].width > 0);
		assert.equal(cards[1].querySelectorAll('canvas')[0].classList.contains('is-round'), true);
		for (const card of cards) {
			assert.equal(card.querySelectorAll('button').length, 1);
			assert.equal(card.querySelectorAll('small').length, 0);
			assert.equal(card.querySelectorAll('dl').length, 0);
		}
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

test('Druckjobs: Etikettenabstand wird nur zwischen den Exemplaren ausgegeben', () => {
	const raster = { data: new Uint8Array(76 * 4), widthBytes: 76, heightLines: 4 };
	const jobs = buildPrintJobs(M200, raster, { density: 6, gapMm: 2, copies: 3 });
	assert.equal(jobs.length, 3);
	assert.deepEqual([...jobs[0].at(-1).data], [0x1b, 0x4a, 16]);
	assert.deepEqual([...jobs[1].at(-1).data], [0x1b, 0x4a, 16]);
	assert.equal(jobs[2].at(-1).progress, true);

	const continuousJobs = buildPrintJobs(M200, raster, { density: 6, gapMm: 0, copies: 2 });
	assert.equal(continuousJobs[0].at(-1).progress, true);
	assert.equal(continuousJobs[1].at(-1).progress, true);
});
