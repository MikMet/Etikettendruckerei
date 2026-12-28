import { DEFAULT_PRINTER_ID, findPrinterModel, getPrinterModel } from './printers.js';

const KEYS = {
	templates: 'etikettendruckerei.templates.v1',
	current: 'etikettendruckerei.current.v1',
	settings: 'etikettendruckerei.settings.v1',
	printers: 'etikettendruckerei.printers.v1',
	labelFormats: 'etikettendruckerei.label-formats.v1',
};

function read(key, fallback) {
	try {
		const raw = localStorage.getItem(key);
		return raw ? JSON.parse(raw) : fallback;
	} catch {
		return fallback;
	}
}

function write(key, value) {
	localStorage.setItem(key, JSON.stringify(value));
}

function normalizePrinterSettings(model, settings) {
	const normalized = {
		...model.defaultSettings,
		...(settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {}),
	};
	delete normalized.feedEnabled;
	delete normalized.feedMm;
	return normalized;
}

function readPrinterData() {
	const stored = read(KEYS.printers, null);
	const data = stored && typeof stored === 'object' && !Array.isArray(stored)
		? stored
		: { selectedModelId: DEFAULT_PRINTER_ID, models: {} };
	if (!data.models || typeof data.models !== 'object' || Array.isArray(data.models)) data.models = {};
	const legacy = read(KEYS.settings, null);
	if (legacy && typeof legacy === 'object' && !Array.isArray(legacy) && !data.models[DEFAULT_PRINTER_ID]) {
		data.models[DEFAULT_PRINTER_ID] = normalizePrinterSettings(getPrinterModel(DEFAULT_PRINTER_ID), legacy);
	}
	return data;
}

function writePrinterData(data) {
	write(KEYS.printers, data);
}

export function loadTemplates() {
	return read(KEYS.templates, []);
}

export function saveTemplate(name, label) {
	const templates = loadTemplates();
	const existing = templates.findIndex((t) => t.name === name);
	const entry = { name, savedAt: new Date().toISOString(), label: JSON.parse(JSON.stringify(label)) };
	if (existing >= 0) templates[existing] = entry;
	else templates.push(entry);
	write(KEYS.templates, templates);
	return templates;
}

export function deleteTemplate(name) {
	const templates = loadTemplates().filter((t) => t.name !== name);
	write(KEYS.templates, templates);
	return templates;
}

export function loadCurrent() {
	return read(KEYS.current, null);
}

export function saveCurrent(label) {
	write(KEYS.current, label);
}

export function loadLabelFormatOverrides(formatId) {
	const stored = read(KEYS.labelFormats, {});
	const formats = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
	const saved = formats[formatId];
	return saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...saved } : {};
}

export function saveLabelFormatOverrides(formatId, overrides) {
	if (!formatId) throw new Error('Format-ID fehlt');
	const stored = read(KEYS.labelFormats, {});
	const formats = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
	formats[formatId] = { ...formats[formatId], ...overrides };
	write(KEYS.labelFormats, formats);
}

export function loadSelectedPrinterId() {
	const data = readPrinterData();
	return findPrinterModel(data.selectedModelId) ? data.selectedModelId : DEFAULT_PRINTER_ID;
}

export function saveSelectedPrinterId(modelId) {
	if (!findPrinterModel(modelId)) throw new Error(`Unbekanntes Druckermodell: ${modelId}`);
	const data = readPrinterData();
	data.selectedModelId = modelId;
	writePrinterData(data);
}

export function loadPrinterSettings(modelId) {
	const model = getPrinterModel(modelId);
	const saved = readPrinterData().models[model.id];
	return normalizePrinterSettings(model, saved);
}

export function savePrinterSettings(modelId, settings) {
	const model = findPrinterModel(modelId);
	if (!model) throw new Error(`Unbekanntes Druckermodell: ${modelId}`);
	const data = readPrinterData();
	data.models[model.id] = normalizePrinterSettings(model, settings);
	writePrinterData(data);
}

export function loadSettings() {
	return loadPrinterSettings(DEFAULT_PRINTER_ID);
}

export function saveSettings(settings) {
	savePrinterSettings(DEFAULT_PRINTER_ID, settings);
}
