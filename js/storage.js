// Lokaler Speicher: Vorlagen, aktuelles Etikett und Einstellungen.
// Ausschliesslich localStorage, keine Netzwerkzugriffe.

const KEYS = {
	templates: 'etikettendruckerei.templates.v1',
	current: 'etikettendruckerei.current.v1',
	settings: 'etikettendruckerei.settings.v1',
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

export function loadSettings() {
	return read(KEYS.settings, { density: 6, feedEnabled: true, feedMm: 5, copies: 1, showAllDevices: false });
}

export function saveSettings(settings) {
	write(KEYS.settings, settings);
}
