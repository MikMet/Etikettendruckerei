import test from 'node:test';
import assert from 'node:assert/strict';
import {
	loadLabelFormatOverrides,
	loadPrinterSettings,
	loadSelectedPrinterId,
	saveLabelFormatOverrides,
	savePrinterSettings,
	saveSelectedPrinterId,
} from '../js/storage.js';
import { DEFAULT_PRINTER_ID, PRINTER_MODELS } from '../js/printers.js';

const PRINTERS_KEY = 'etikettendruckerei.printers.v1';
const LEGACY_SETTINGS_KEY = 'etikettendruckerei.settings.v1';

function withLocalStorage(initial, run) {
	const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
	const values = new Map(Object.entries(initial).map(([key, value]) => [
		key,
		typeof value === 'string' ? value : JSON.stringify(value),
	]));
	Object.defineProperty(globalThis, 'localStorage', {
		configurable: true,
		value: {
			getItem: (key) => values.get(key) ?? null,
			setItem: (key, value) => values.set(key, String(value)),
		},
	});
	try {
		return run(values);
	} finally {
		if (original) Object.defineProperty(globalThis, 'localStorage', original);
		else delete globalThis.localStorage;
	}
}

test('Druckerregistry: M200 ist Standard und Modell-IDs sind eindeutig', () => {
	assert.equal(DEFAULT_PRINTER_ID, 'phomemo-m200');
	assert.equal(PRINTER_MODELS[0].name, 'Phomemo M200');
	assert.equal(new Set(PRINTER_MODELS.map((model) => model.id)).size, PRINTER_MODELS.length);
	for (const model of PRINTER_MODELS) {
		assert.ok(model.jobType);
		assert.ok(model.maxWidthMm > 0);
		assert.ok(model.defaultSettings);
	}
});

test('Druckerspeicher: Standardmodell und Standardeinstellungen werden geladen', () => {
	withLocalStorage({}, () => {
		assert.equal(loadSelectedPrinterId(), DEFAULT_PRINTER_ID);
		assert.deepEqual(loadPrinterSettings(DEFAULT_PRINTER_ID), PRINTER_MODELS[0].defaultSettings);
	});
});

test('Druckerspeicher: Auswahl und Einstellungen liegen unter dem Modelleintrag', () => {
	withLocalStorage({}, (values) => {
		const settings = { ...PRINTER_MODELS[0].defaultSettings, density: 8, copies: 3 };
		saveSelectedPrinterId(DEFAULT_PRINTER_ID);
		savePrinterSettings(DEFAULT_PRINTER_ID, settings);
		const stored = JSON.parse(values.get(PRINTERS_KEY));
		assert.equal(stored.selectedModelId, DEFAULT_PRINTER_ID);
		assert.deepEqual(stored.models[DEFAULT_PRINTER_ID], settings);
		assert.deepEqual(loadPrinterSettings(DEFAULT_PRINTER_ID), settings);
	});
});

test('Druckerspeicher: Einstellungen weiterer Modelle bleiben getrennt', () => {
	const futureModel = {
		...PRINTER_MODELS[0],
		id: 'future-printer',
		name: 'Future Printer',
		defaultSettings: { ...PRINTER_MODELS[0].defaultSettings },
	};
	PRINTER_MODELS.push(futureModel);
	try {
		withLocalStorage({}, () => {
			savePrinterSettings(DEFAULT_PRINTER_ID, { ...PRINTER_MODELS[0].defaultSettings, density: 2 });
			savePrinterSettings(futureModel.id, { ...futureModel.defaultSettings, density: 7 });
			saveSelectedPrinterId(futureModel.id);
			assert.equal(loadPrinterSettings(DEFAULT_PRINTER_ID).density, 2);
			assert.equal(loadPrinterSettings(futureModel.id).density, 7);
			assert.equal(loadSelectedPrinterId(), futureModel.id);
		});
	} finally {
		PRINTER_MODELS.pop();
	}
});

test('Druckerspeicher: Bestehende Einstellungen werden migriert und alte Vorschubwerte entfernt', () => {
	const legacy = { density: 3, feedEnabled: false, feedMm: 9, copies: 2, showAllDevices: true };
	const expected = { density: 3, copies: 2, showAllDevices: true };
	withLocalStorage({ [LEGACY_SETTINGS_KEY]: legacy }, (values) => {
		assert.deepEqual(loadPrinterSettings(DEFAULT_PRINTER_ID), expected);
		saveSelectedPrinterId(DEFAULT_PRINTER_ID);
		const stored = JSON.parse(values.get(PRINTERS_KEY));
		assert.deepEqual(stored.models[DEFAULT_PRINTER_ID], expected);
	});
});

test('Formatspeicher: Abstands-Overrides bleiben je Etikettenformat getrennt', () => {
	withLocalStorage({}, () => {
		saveLabelFormatOverrides('phomemo-40x30', { gapMm: 3.5 });
		saveLabelFormatOverrides('phomemo-50x30', { gapMm: 1 });
		assert.deepEqual(loadLabelFormatOverrides('phomemo-40x30'), { gapMm: 3.5 });
		assert.deepEqual(loadLabelFormatOverrides('phomemo-50x30'), { gapMm: 1 });
		assert.deepEqual(loadLabelFormatOverrides('phomemo-60x80'), {});
		saveLabelFormatOverrides('phomemo-40x30', { gapMm: 2.5 });
		assert.deepEqual(loadLabelFormatOverrides('phomemo-40x30'), { gapMm: 2.5 });
		assert.throws(() => saveLabelFormatOverrides('', { gapMm: 2 }), /Format-ID fehlt/);
	});
});

test('Druckerspeicher: Unbekannte Auswahl fällt auf das Standardmodell zurück', () => {
	withLocalStorage({
		[PRINTERS_KEY]: { selectedModelId: 'unknown', models: {} },
	}, () => {
		assert.equal(loadSelectedPrinterId(), DEFAULT_PRINTER_ID);
	});
	withLocalStorage({}, () => {
		assert.throws(() => saveSelectedPrinterId('unknown'), /Unbekanntes Druckermodell/);
		assert.throws(() => savePrinterSettings('unknown', {}), /Unbekanntes Druckermodell/);
	});
});
