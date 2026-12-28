import { LABEL_PRESETS, BARCODE_FORMATS, createLabel, createElement, clampElement, normalizeGapMm } from './label.js';
import {
	CUSTOM_LABEL_MANUFACTURER_ID,
	DEFAULT_LABEL_FORMAT_ID,
	DEFAULT_LABEL_MANUFACTURER_ID,
	LABEL_MANUFACTURERS,
	findLabelFormat,
	getLabelManufacturer,
	labelShapeName,
} from './label-catalog.js';
import { renderLabel, labelToRaster, fitTextElement, fitTextElements } from './render.js';
import { elementCenter, elementCorners, handleAt, handlePositions, hitTestElement, normalizeDegrees } from './geometry.js';
import { BleTransport, buildM200Job, sendJob, describeError, isIOSPlatform } from './printer.js';
import { PRINTER_MODELS, getPrinterModel } from './printers.js';
import * as storage from './storage.js';
import { createStatusLog, initUI, showView } from './ui.js';

const $ = (id) => document.getElementById(id);
const initialPrinterId = storage.loadSelectedPrinterId();

const state = {
	label: storage.loadCurrent() ?? createLabel(),
	selectedId: null,
	selectedPrinterId: initialPrinterId,
	settings: storage.loadPrinterSettings(initialPrinterId),
	transport: new BleTransport(),
	scale: 4,
	printing: false,
	pendingImageTarget: null,
	selectedTemplateName: null,
	templateFilter: '',
};

const setLog = typeof document === 'undefined' ? () => {} : createStatusLog($('log'));

function selectedElement() {
	return state.label.elements.find((el) => el.id === state.selectedId) ?? null;
}

function touch() {
	fitTextElements(state.label);
	for (const el of state.label.elements) clampElement(el, state.label);
	storage.saveCurrent(state.label);
	const preview = refreshPreview();
	refreshLabelInfo();
	return preview;
}

function refreshLabelInfo() {
	const { widthMm, heightMm, elements } = state.label;
	const model = getPrinterModel(state.selectedPrinterId);
	$('labelInfo').textContent = `${widthMm} × ${heightMm} mm · ${labelShapeName(state.label.shape)} · Abstand ${normalizeGapMm(state.label.gapMm)} mm · ${elements.length} Element(e) · ${model.name}: max. ${model.maxWidthMm} mm breit`;
}

function drawSelection(canvas, element) {
	const ctx = canvas.getContext('2d');
	const corners = elementCorners(element, state.scale);
	const positions = handlePositions(element, state.scale, { bounds: { width: canvas.width, height: canvas.height } });
	ctx.strokeStyle = '#4B4D50';
	ctx.fillStyle = '#FDFD02';
	ctx.lineWidth = 1.5;
	ctx.setLineDash([5, 3]);
	ctx.beginPath();
	ctx.moveTo(corners.nw.x, corners.nw.y);
	ctx.lineTo(corners.ne.x, corners.ne.y);
	ctx.lineTo(corners.se.x, corners.se.y);
	ctx.lineTo(corners.sw.x, corners.sw.y);
	ctx.closePath();
	ctx.stroke();
	ctx.setLineDash([]);
	ctx.beginPath();
	ctx.moveTo(positions.topMid.x, positions.topMid.y);
	ctx.lineTo(positions.rotate.x, positions.rotate.y);
	ctx.stroke();
	for (const name of ['nw', 'ne', 'se', 'sw']) {
		const point = positions[name];
		ctx.beginPath();
		ctx.rect(point.x - 5, point.y - 5, 10, 10);
		ctx.fill();
		ctx.stroke();
	}
	ctx.beginPath();
	ctx.arc(positions.rotate.x, positions.rotate.y, 6, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();
}

async function refreshPreview() {
	const areaWidth = document.querySelector('.canvas-area').clientWidth || 600;
	state.scale = Math.max(2, Math.min(8, (areaWidth - 32) / state.label.widthMm));
	$('preview').classList.toggle('is-round', state.label.shape === 'round');
	await renderLabel($('preview'), state.label, state.scale);
	const el = selectedElement();
	if (el) drawSelection($('preview'), el);
}

// ---------- Elementen-Inspektor ----------

function numberField(labelText, value, onChange, { min = 0, max = 1000, step = 0.5 } = {}) {
	const wrapper = document.createElement('label');
	wrapper.className = 'field';
	wrapper.textContent = labelText;
	const input = document.createElement('input');
	input.type = 'number';
	input.min = min;
	input.max = max;
	input.step = step;
	input.value = value;
	input.addEventListener('change', () => onChange(Number(input.value)));
	wrapper.appendChild(input);
	return wrapper;
}

function textField(labelText, value, onChange, { textarea = false, live = false } = {}) {
	const wrapper = document.createElement('label');
	wrapper.className = 'field';
	wrapper.textContent = labelText;
	const input = document.createElement(textarea ? 'textarea' : 'input');
	if (!textarea) input.type = 'text';
	input.value = value;
	input.addEventListener(live ? 'input' : 'change', () => onChange(input.value));
	wrapper.appendChild(input);
	return wrapper;
}

function checkboxField(labelText, checked, onChange) {
	const wrapper = document.createElement('label');
	wrapper.className = 'checkbox';
	const input = document.createElement('input');
	input.type = 'checkbox';
	input.checked = checked;
	input.addEventListener('change', () => onChange(input.checked));
	wrapper.appendChild(input);
	wrapper.appendChild(document.createTextNode(labelText));
	return wrapper;
}

function selectField(labelText, value, options, onChange) {
	const wrapper = document.createElement('label');
	wrapper.className = 'field';
	wrapper.textContent = labelText;
	const select = document.createElement('select');
	for (const option of options) {
		const el = document.createElement('option');
		el.value = option.id;
		el.textContent = option.name;
		el.selected = option.id === value;
		select.appendChild(el);
	}
	select.addEventListener('change', () => onChange(select.value));
	wrapper.appendChild(select);
	return wrapper;
}

function refreshElementProps() {
	const container = $('elementProps');
	container.replaceChildren();
	const el = selectedElement();
	if (!el) {
		container.innerHTML = '<p class="empty-state">Wähle ein Element in der Vorschau aus.</p>';
		return;
	}
	const update = (fn, rebuild = true) => (value) => {
		fn(value);
		touch();
		if (rebuild) refreshElementProps();
	};

	const typeNames = { text: 'Text', qr: 'QR-Code', barcode: 'Barcode', image: 'Bild' };
	const heading = document.createElement('p');
	heading.className = 'element-type';
	heading.innerHTML = `<strong>${typeNames[el.type] ?? el.type}</strong>`;
	container.appendChild(heading);

	const geometry = document.createElement('fieldset');
	geometry.className = 'property-group';
	geometry.appendChild(numberField('X (mm)', el.x, update((v) => (el.x = v)), { max: state.label.widthMm }));
	geometry.appendChild(numberField('Y (mm)', el.y, update((v) => (el.y = v)), { max: state.label.heightMm }));
	if (el.type === 'text') {
		const hint = document.createElement('p');
		hint.className = 'hint';
		hint.textContent = 'Der Rahmen passt sich automatisch an den Text an.';
		geometry.appendChild(hint);
	} else {
		geometry.appendChild(numberField('Breite (mm)', el.w, update((v) => (el.w = v)), { min: 1, max: state.label.widthMm }));
		geometry.appendChild(numberField('Höhe (mm)', el.h, update((v) => (el.h = v)), { min: 1, max: state.label.heightMm }));
	}
	geometry.appendChild(numberField('Drehung (°)', el.rotation ?? 0, update((v) => (el.rotation = normalizeDegrees(v))), { min: 0, max: 359, step: 1 }));
	container.appendChild(geometry);

	const specific = document.createElement('fieldset');
	specific.className = 'property-group';
	if (el.type === 'text') {
		specific.appendChild(textField('Inhalt', el.text, update((v) => (el.text = v), false), { textarea: true, live: true }));
		specific.appendChild(numberField('Schriftgröße (mm)', el.fontSizeMm, update((v) => (el.fontSizeMm = v)), { min: 1, max: 20, step: 0.5 }));
		specific.appendChild(checkboxField('Fett', el.bold, update((v) => (el.bold = v))));
		specific.appendChild(
			selectField('Ausrichtung', el.align, [
				{ id: 'left', name: 'Links' },
				{ id: 'center', name: 'Zentriert' },
				{ id: 'right', name: 'Rechts' },
			], update((v) => (el.align = v))),
		);
	} else if (el.type === 'qr') {
		specific.appendChild(textField('Inhalt', el.content, update((v) => (el.content = v)), { textarea: true }));
		specific.appendChild(
			selectField('Fehlerkorrektur', el.ecLevel, [
				{ id: 'L', name: 'L (7 %)' },
				{ id: 'M', name: 'M (15 %)' },
				{ id: 'Q', name: 'Q (25 %)' },
				{ id: 'H', name: 'H (30 %)' },
			], update((v) => (el.ecLevel = v))),
		);
	} else if (el.type === 'barcode') {
		specific.appendChild(textField('Inhalt', el.content, update((v) => (el.content = v))));
		specific.appendChild(selectField('Format', el.format, BARCODE_FORMATS, update((v) => (el.format = v))));
		specific.appendChild(checkboxField('Text anzeigen', el.showText, update((v) => (el.showText = v))));
	} else if (el.type === 'image') {
		const name = document.createElement('p');
		name.className = 'hint';
		name.textContent = el.name || 'Bild';
		specific.appendChild(name);
		specific.appendChild(checkboxField('Beim Druck rastern (empfohlen)', el.dither !== false, update((v) => (el.dither = v))));
		const replace = document.createElement('button');
		replace.type = 'button';
		replace.className = 'button button--secondary button--full';
		replace.textContent = 'Bild ersetzen';
		replace.addEventListener('click', () => {
			state.pendingImageTarget = el.id;
			$('imageInput').click();
		});
		specific.appendChild(replace);
	}
	container.appendChild(specific);

	const remove = document.createElement('button');
	remove.type = 'button';
	remove.className = 'button button--danger button--full';
	remove.textContent = 'Element löschen';
	remove.addEventListener('click', () => {
		state.label.elements = state.label.elements.filter((e) => e.id !== el.id);
		state.selectedId = null;
		touch();
		refreshElementProps();
	});
	container.appendChild(remove);
}

function focusTextEditor() {
	if (selectedElement()?.type !== 'text') return;
	const textarea = $('elementProps').querySelector('textarea');
	if (!textarea) return;
	textarea.scrollIntoView({ block: 'center', inline: 'nearest' });
	textarea.focus({ preventScroll: true });
	textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

// ---------- Vorschau: Auswahl und Verschieben ----------

function eventToCanvasPoint(event) {
	const canvas = $('preview');
	const rect = canvas.getBoundingClientRect();
	return {
		x: ((event.clientX - rect.left) * canvas.width) / rect.width,
		y: ((event.clientY - rect.top) * canvas.height) / rect.height,
	};
}

function eventToMm(event) {
	const point = eventToCanvasPoint(event);
	return { x: point.x / state.scale, y: point.y / state.scale };
}

function hitTest(point) {
	const elements = state.label.elements;
	for (let i = elements.length - 1; i >= 0; i--) {
		if (hitTestElement(elements[i], point)) return elements[i];
	}
	return null;
}

function createDrag(element, point, event, mode) {
	const center = elementCenter(element);
	return {
		id: element.id,
		mode,
		startX: point.x,
		startY: point.y,
		startClientX: event.clientX,
		startClientY: event.clientY,
		origX: element.x,
		origY: element.y,
		origW: element.w,
		origH: element.h,
		origFontSize: element.fontSizeMm,
		origRotation: element.rotation ?? 0,
		centerX: center.x,
		centerY: center.y,
		startAngle: Math.atan2(point.y - center.y, point.x - center.x),
		startDistance: Math.hypot(point.x - center.x, point.y - center.y),
		pointerType: event.pointerType,
		moved: false,
	};
}

let drag = null;
let editTap = false;
const TAP_TOLERANCE_PX = 8;
const HANDLE_HIT_RADIUS_PX = 14;

function initPointerEvents() {
	const canvas = $('preview');
	canvas.addEventListener('pointerdown', (event) => {
		editTap = false;
		const canvasPoint = eventToCanvasPoint(event);
		const point = { x: canvasPoint.x / state.scale, y: canvasPoint.y / state.scale };
		const selected = selectedElement();
		const handle = selected
			? handleAt(selected, canvasPoint, state.scale, HANDLE_HIT_RADIUS_PX, { bounds: { width: canvas.width, height: canvas.height } })
			: null;
		if (selected && handle) {
			drag = createDrag(selected, point, event, handle === 'rotate' ? 'rotate' : 'scale');
			canvas.setPointerCapture(event.pointerId);
			refreshPreview();
			return;
		}
		const el = hitTest(point);
		state.selectedId = el?.id ?? null;
		if (el) {
			drag = createDrag(el, point, event, 'move');
			canvas.setPointerCapture(event.pointerId);
		}
		refreshPreview();
		refreshElementProps();
	});
	canvas.addEventListener('pointermove', (event) => {
		if (!drag) return;
		if (!drag.moved) {
			drag.moved = Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) > TAP_TOLERANCE_PX;
		}
		if (!drag.moved) return;
		const el = state.label.elements.find((e) => e.id === drag.id);
		if (!el) return;
		const point = eventToMm(event);
		if (drag.mode === 'move') {
			el.x = drag.origX + (point.x - drag.startX);
			el.y = drag.origY + (point.y - drag.startY);
			clampElement(el, state.label);
		} else if (drag.mode === 'rotate') {
			const angle = Math.atan2(point.y - drag.centerY, point.x - drag.centerX);
			const delta = ((angle - drag.startAngle) * 180) / Math.PI;
			el.rotation = normalizeDegrees(Math.round(drag.origRotation + delta));
		} else if (drag.mode === 'scale' && drag.startDistance > 0) {
			const distance = Math.hypot(point.x - drag.centerX, point.y - drag.centerY);
			const factor = distance / drag.startDistance;
			if (el.type === 'text') {
				el.fontSizeMm = Math.max(1, Math.min(20, drag.origFontSize * factor));
				fitTextElement(el);
			} else {
				el.w = Math.max(1, drag.origW * factor);
				el.h = Math.max(1, drag.origH * factor);
			}
			el.x = drag.centerX - el.w / 2;
			el.y = drag.centerY - el.h / 2;
			clampElement(el, state.label);
		}
		refreshPreview();
	});
	canvas.addEventListener('pointerup', () => {
		if (!drag) return;
		const finishedDrag = drag;
		drag = null;
		editTap = !finishedDrag.moved && finishedDrag.mode === 'move' && finishedDrag.pointerType === 'touch' && selectedElement()?.type === 'text';
		touch();
		refreshElementProps();
	});
	canvas.addEventListener('pointercancel', () => {
		drag = null;
		editTap = false;
	});
	canvas.addEventListener('click', () => {
		if (!editTap) return;
		editTap = false;
		focusTextEditor();
	});
}

// ---------- Drucker ----------

function constrainLabelToPrinter(model) {
	if (state.label.widthMm <= model.maxWidthMm) return;
	state.label.widthMm = model.maxWidthMm;
	state.label.manufacturerId = CUSTOM_LABEL_MANUFACTURER_ID;
	state.label.formatId = CUSTOM_LABEL_MANUFACTURER_ID;
	syncLabelFields();
	touch();
}

function refreshPrinterModel() {
	const model = getPrinterModel(state.selectedPrinterId);
	document.querySelectorAll('[data-printer-model]').forEach((element) => {
		element.textContent = model.name;
	});
	for (const id of ['newLabelWidth', 'labelWidth']) $(id).max = model.maxWidthMm;
	$('labelWidthHint').textContent = `Maximale Druckbreite: ${model.maxWidthMm} mm. Das Etikett wird zentriert ausgegeben.`;
	document.querySelectorAll('input[name="printer-model"]').forEach((input) => {
		input.checked = input.value === model.id;
	});
	refreshLabelInfo();
}

function selectPrinter(modelId) {
	const model = getPrinterModel(modelId);
	if (model.id === state.selectedPrinterId) return;
	if (state.printing) {
		setLog('Druckerwechsel ist während eines Druckauftrags nicht möglich.', true);
		refreshPrinterModel();
		return;
	}
	state.transport.disconnect();
	state.selectedPrinterId = model.id;
	constrainLabelToPrinter(model);
	storage.saveSelectedPrinterId(model.id);
	state.settings = storage.loadPrinterSettings(model.id);
	syncSettingsFields();
	refreshPrinterModel();
	refreshPrinterStatus();
	setLog(`${model.name} ausgewählt. Die Druckeinstellungen werden je Modell gespeichert.`);
}

function initPrinterOptions() {
	const container = $('printerModelOptions');
	for (const model of PRINTER_MODELS) {
		const label = document.createElement('label');
		label.className = 'printer-model-option';
		const input = document.createElement('input');
		input.type = 'radio';
		input.name = 'printer-model';
		input.value = model.id;
		input.checked = model.id === state.selectedPrinterId;
		input.addEventListener('change', () => selectPrinter(model.id));
		const copy = document.createElement('span');
		const name = document.createElement('strong');
		name.textContent = model.name;
		const meta = document.createElement('small');
		meta.textContent = `Druckbreite bis ${model.maxWidthMm} mm`;
		copy.append(name, meta);
		label.append(input, copy);
		container.appendChild(label);
	}
}

function initMainMenu() {
	const button = $('mainMenuBtn');
	const menu = $('mainMenu');
	const wrapper = document.querySelector('.main-menu-wrapper');
	const setOpen = (open) => {
		menu.hidden = !open;
		button.setAttribute('aria-expanded', String(open));
		button.setAttribute('aria-label', open ? 'Hauptmenü schließen' : 'Hauptmenü öffnen');
	};
	button.addEventListener('click', () => setOpen(menu.hidden));
	menu.querySelectorAll('[data-view-target]').forEach((item) => {
		item.addEventListener('click', () => setOpen(false));
	});
	document.addEventListener('click', (event) => {
		if (!menu.hidden && !wrapper.contains(event.target)) setOpen(false);
	});
	document.addEventListener('keydown', (event) => {
		if (event.key === 'Escape' && !menu.hidden) {
			setOpen(false);
			button.focus();
		}
	});
	window.addEventListener('app:viewchange', () => setOpen(false));
}

function refreshPrinterStatus() {
	const connected = state.transport.isConnected();
	const stateName = connected ? 'connected' : 'disconnected';
	const statusText = connected ? `Verbunden: ${state.transport.getDeviceName()}` : 'Drucker nicht verbunden';
	$('printerStatus').dataset.state = stateName;
	$('printerStatus').querySelector('[data-status-text]').textContent = statusText;
	$('printViewStatus').dataset.state = stateName;
	$('printViewStatus').textContent = statusText;
	$('printBtn').disabled = !connected || state.printing;
	$('printBtn').querySelector('span').textContent = state.printing ? 'Druckt …' : 'Etikett drucken';
	$('connectBtn').querySelector('[data-connect-label]').textContent = connected ? 'Trennen' : 'Drucker verbinden';
	$('connectBtn').setAttribute('aria-label', connected ? 'Drucker trennen' : 'Drucker verbinden');
}

async function onConnectClick() {
	if (state.transport.isConnected()) {
		state.transport.disconnect();
		refreshPrinterStatus();
		return;
	}
	try {
		setLog('Suche Drucker …');
		const model = getPrinterModel(state.selectedPrinterId);
		const showAllDevices = state.settings.showAllDevices || isIOSPlatform();
		await state.transport.connect({ showAllDevices, namePrefixes: model.bluetoothNamePrefixes });
		setLog(`Verbunden mit ${state.transport.getDeviceName()}.`);
	} catch (error) {
		setLog(`Verbindung fehlgeschlagen: ${describeError(error)}`, true);
	}
	refreshPrinterStatus();
}

function buildPrinterJob(model, raster, options) {
	if (model.jobType === 'm200') return buildM200Job(raster, options);
	throw new Error(`Druckprotokoll für ${model.name} ist nicht implementiert`);
}

function buildPrintJobs(model, raster, { density, gapMm, copies }) {
	const count = Math.max(1, Math.min(20, Math.trunc(Number(copies) || 1)));
	const feedDots = Math.round(normalizeGapMm(gapMm) * model.dotsPerMm);
	const regularJob = buildPrinterJob(model, raster, { density });
	const gapJob = feedDots > 0
		? buildPrinterJob(model, raster, { density, feedDots })
		: regularJob;
	return Array.from({ length: count }, (_, index) => index < count - 1 ? gapJob : regularJob);
}

async function onPrintClick() {
	if (state.printing || !state.transport.isConnected()) return;
	state.printing = true;
	refreshPrinterStatus();
	try {
		const model = getPrinterModel(state.selectedPrinterId);
		setLog('Erzeuge Druckdaten …');
		const raster = await labelToRaster(state.label, model);
		const jobs = buildPrintJobs(model, raster, {
			density: state.settings.density,
			gapMm: state.label.gapMm,
			copies: state.settings.copies,
		});
		for (let copy = 1; copy <= jobs.length; copy++) {
			await sendJob(state.transport, jobs[copy - 1], (percent) => {
				setLog(`Drucke Exemplar ${copy}/${jobs.length} … ${percent} %`);
			});
			if (copy < jobs.length) await new Promise((resolve) => setTimeout(resolve, 600));
		}
		setLog('Druckauftrag fertig gesendet.');
	} catch (error) {
		setLog(`Druck fehlgeschlagen: ${describeError(error)}`, true);
	} finally {
		state.printing = false;
		refreshPrinterStatus();
	}
}

// ---------- Vorlagen & Import/Export ----------

function loadTemplate(template) {
	state.label = JSON.parse(JSON.stringify(template.label));
	state.selectedTemplateName = template.name;
	state.selectedId = null;
	syncLabelFields();
	touch();
	refreshElementProps();
	setLog(`Vorlage „${template.name}“ geladen.`);
	showView('editor');
}

function appendTemplateDetail(list, term, value) {
	const wrapper = document.createElement('div');
	const label = document.createElement('dt');
	label.textContent = term;
	const detail = document.createElement('dd');
	detail.textContent = value;
	wrapper.append(label, detail);
	list.appendChild(wrapper);
}

async function refreshTemplatePreview(template, emptyMessage) {
	const container = $('templatePreview');
	container.replaceChildren();
	if (!template) {
		const empty = document.createElement('p');
		empty.className = 'template-preview-empty';
		empty.textContent = emptyMessage;
		container.appendChild(empty);
		return;
	}

	const header = document.createElement('div');
	header.className = 'template-preview-header';
	const heading = document.createElement('div');
	const name = document.createElement('h3');
	name.textContent = template.name;
	const subtitle = document.createElement('p');
	subtitle.textContent = `${template.label.widthMm} × ${template.label.heightMm} mm · ${labelShapeName(template.label.shape)}`;
	heading.append(name, subtitle);
	header.appendChild(heading);

	const canvasArea = document.createElement('div');
	canvasArea.className = 'template-preview-canvas-area';
	const canvas = document.createElement('canvas');
	canvas.setAttribute('aria-label', `Vorschau der Vorlage ${template.name}`);
	canvas.classList.toggle('is-round', template.label.shape === 'round');
	canvasArea.appendChild(canvas);

	const details = document.createElement('dl');
	details.className = 'template-preview-details';
	appendTemplateDetail(details, 'Abstand', `${normalizeGapMm(template.label.gapMm)} mm`);
	appendTemplateDetail(details, 'Elemente', String(template.label.elements.length));
	const savedAt = new Date(template.savedAt);
	appendTemplateDetail(details, 'Gespeichert', Number.isNaN(savedAt.getTime())
		? 'Unbekannt'
		: savedAt.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }));
	appendTemplateDetail(details, 'Hersteller', getLabelManufacturer(template.label.manufacturerId)?.name ?? 'Benutzerdefiniert');

	const actions = document.createElement('div');
	actions.className = 'template-preview-actions';
	const load = document.createElement('button');
	load.type = 'button';
	load.className = 'button button--accent';
	load.textContent = 'Im Editor öffnen';
	load.addEventListener('click', () => loadTemplate(template));
	const remove = document.createElement('button');
	remove.type = 'button';
	remove.className = 'button button--danger';
	remove.textContent = 'Löschen';
	remove.addEventListener('click', () => deleteTemplate(template));
	actions.append(load, remove);
	container.append(header, canvasArea, details, actions);

	const areaWidth = canvasArea.clientWidth || 600;
	const scale = Math.max(0.5, Math.min(
		8,
		(areaWidth - 32) / template.label.widthMm,
		360 / template.label.heightMm,
	));
	await renderLabel(canvas, template.label, scale);
}

async function refreshTemplateList() {
	const list = $('templateList');
	list.replaceChildren();
	const templates = storage.loadTemplates();
	const filter = state.templateFilter.trim().toLocaleLowerCase('de-DE');
	const visibleTemplates = templates.filter((template) => (
		template.name.toLocaleLowerCase('de-DE').includes(filter)
	));
	$('templateCount').textContent = filter
		? `${visibleTemplates.length} von ${templates.length}`
		: `${templates.length} ${templates.length === 1 ? 'Vorlage' : 'Vorlagen'}`;
	if (!visibleTemplates.some((template) => template.name === state.selectedTemplateName)) {
		state.selectedTemplateName = visibleTemplates[0]?.name ?? null;
	}

	if (visibleTemplates.length === 0) {
		const empty = document.createElement('li');
		empty.className = 'empty-state';
		empty.textContent = templates.length === 0
			? 'Noch keine Vorlagen gespeichert.'
			: 'Keine Vorlagen entsprechen der Suche.';
		list.appendChild(empty);
		await refreshTemplatePreview(null, templates.length === 0
			? 'Noch keine Vorlagen vorhanden. Speichere links das aktuelle Etikett als Vorlage.'
			: 'Ändere oder lösche den Suchbegriff, um wieder Vorlagen zu sehen.');
		return;
	}

	for (const template of visibleTemplates) {
		const item = document.createElement('li');
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'template-list-button';
		const selected = template.name === state.selectedTemplateName;
		button.classList.toggle('is-active', selected);
		if (selected) button.setAttribute('aria-current', 'true');
		else button.removeAttribute('aria-current');
		const name = document.createElement('strong');
		name.textContent = template.name;
		const meta = document.createElement('small');
		meta.textContent = `${template.label.widthMm} × ${template.label.heightMm} mm · ${template.label.elements.length} Element(e)`;
		button.append(name, meta);
		button.addEventListener('click', () => {
			state.selectedTemplateName = template.name;
			refreshTemplateList();
		});
		item.appendChild(button);
		list.appendChild(item);
	}
	await refreshTemplatePreview(
		visibleTemplates.find((template) => template.name === state.selectedTemplateName),
		'Wähle eine Vorlage aus, um ihre Vorschau zu sehen.',
	);
}

async function deleteTemplate(template) {
	storage.deleteTemplate(template.name);
	if (state.selectedTemplateName === template.name) state.selectedTemplateName = null;
	await refreshTemplateList();
	setLog(`Vorlage „${template.name}“ gelöscht.`);
}

function exportLabel() {
	const blob = new Blob([JSON.stringify(state.label, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = `${state.label.name || 'etikett'}.etikett.json`;
	link.click();
	URL.revokeObjectURL(url);
}

async function importLabel(file) {
	try {
		const parsed = JSON.parse(await file.text());
		if (!parsed || !Array.isArray(parsed.elements) || typeof parsed.widthMm !== 'number') {
			throw new Error('Ungültiges Dateiformat');
		}
		state.label = parsed;
		state.selectedId = null;
		syncLabelFields();
		touch();
		refreshElementProps();
		setLog('Etikett importiert.');
		showView('editor');
	} catch (error) {
		setLog(`Import fehlgeschlagen: ${describeError(error)}`, true);
	}
}

// ---------- Etikettenauswahl ----------

function refreshStartTemplateList() {
	const list = $('startTemplateList');
	list.replaceChildren();
	const templates = storage.loadTemplates();
	if (templates.length === 0) {
		const empty = document.createElement('p');
		empty.className = 'start-template-empty';
		empty.textContent = 'Noch keine Vorlagen vorhanden. Links kannst du ein neues Etikett erstellen.';
		list.appendChild(empty);
		return;
	}
	for (const template of templates) {
		const item = document.createElement('div');
		item.className = 'start-template-item';
		const name = document.createElement('span');
		name.textContent = template.name;
		const meta = document.createElement('small');
		meta.textContent = `${template.label.widthMm} × ${template.label.heightMm} mm`;
		name.appendChild(meta);
		const open = document.createElement('button');
		open.type = 'button';
		open.className = 'button button--secondary button--small';
		open.textContent = 'Öffnen';
		open.addEventListener('click', () => loadTemplate(template));
		item.append(name, open);
		list.appendChild(item);
	}
}

function configuredLabelFormat(formatId) {
	const format = findLabelFormat(formatId);
	return format ? { ...format, ...storage.loadLabelFormatOverrides(formatId) } : null;
}

function applyNewLabelFormat() {
	const format = configuredLabelFormat($('newLabelPreset').value);
	$('newLabelWidth').readOnly = Boolean(format);
	$('newLabelHeight').readOnly = Boolean(format);
	if (format) {
		$('newLabelWidth').value = format.widthMm;
		$('newLabelHeight').value = format.heightMm;
		$('newLabelGapMm').value = normalizeGapMm(format.gapMm);
		$('newLabelGapHint').textContent = `Gespeicherter Wert: ${normalizeGapMm(format.gapMm)} mm. Editierbarer Startwert, keine einheitliche Herstellerangabe – bitte an deine Rolle anpassen.`;
	} else {
		$('newLabelGapHint').textContent = 'Abstand zwischen zwei Etiketten. 0 mm für Endlosmaterial.';
	}
}

function populateNewLabelFormats(preferredFormatId) {
	const manufacturerId = $('newLabelManufacturer').value;
	const manufacturer = getLabelManufacturer(manufacturerId);
	const select = $('newLabelPreset');
	select.replaceChildren();
	if (manufacturer) {
		for (const format of manufacturer.formats) {
			const option = document.createElement('option');
			option.value = format.id;
			option.textContent = `${format.widthMm} × ${format.heightMm} mm · ${labelShapeName(format.shape)}`;
			select.appendChild(option);
		}
		select.value = manufacturer.formats.some((format) => format.id === preferredFormatId)
			? preferredFormatId
			: manufacturer.formats[0].id;
	} else {
		const option = document.createElement('option');
		option.value = CUSTOM_LABEL_MANUFACTURER_ID;
		option.textContent = 'Benutzerdefiniertes Format';
		select.appendChild(option);
		select.value = CUSTOM_LABEL_MANUFACTURER_ID;
		$('newLabelWidth').value = 50;
		$('newLabelHeight').value = 30;
		$('newLabelGapMm').value = 0;
	}
	applyNewLabelFormat();
}

function saveNewLabelGapOverride() {
	const gapMm = normalizeGapMm($('newLabelGapMm').value);
	$('newLabelGapMm').value = gapMm;
	const format = findLabelFormat($('newLabelPreset').value);
	if (format) storage.saveLabelFormatOverrides(format.id, { gapMm });
	return gapMm;
}

function resetNewLabelForm() {
	$('newLabelName').value = 'Etikett';
	$('newLabelManufacturer').value = DEFAULT_LABEL_MANUFACTURER_ID;
	populateNewLabelFormats(DEFAULT_LABEL_FORMAT_ID);
}

function initStartView() {
	const manufacturerSelect = $('newLabelManufacturer');
	manufacturerSelect.replaceChildren();
	for (const manufacturer of [...LABEL_MANUFACTURERS, { id: CUSTOM_LABEL_MANUFACTURER_ID, name: 'Benutzerdefiniert' }]) {
		const option = document.createElement('option');
		option.value = manufacturer.id;
		option.textContent = manufacturer.name;
		manufacturerSelect.appendChild(option);
	}
	manufacturerSelect.addEventListener('change', () => {
		const manufacturer = getLabelManufacturer(manufacturerSelect.value);
		const preferredFormat = manufacturer?.id === DEFAULT_LABEL_MANUFACTURER_ID
			? DEFAULT_LABEL_FORMAT_ID
			: manufacturer?.formats[0]?.id ?? CUSTOM_LABEL_MANUFACTURER_ID;
		populateNewLabelFormats(preferredFormat);
	});
	$('newLabelPreset').addEventListener('change', applyNewLabelFormat);
	$('newLabelGapMm').addEventListener('change', () => {
		saveNewLabelGapOverride();
		applyNewLabelFormat();
	});

	$('newLabelForm').addEventListener('submit', (event) => {
		event.preventDefault();
		const model = getPrinterModel(state.selectedPrinterId);
		const selectedFormat = findLabelFormat($('newLabelPreset').value);
		const width = Math.max(10, Math.min(model.maxWidthMm, Number($('newLabelWidth').value) || 50));
		const height = Math.max(5, Math.min(1000, Number($('newLabelHeight').value) || 30));
		const format = selectedFormat?.widthMm === width && selectedFormat.heightMm === height
			? selectedFormat
			: null;
		const gapMm = saveNewLabelGapOverride();
		state.label = createLabel(width, height, {
			manufacturerId: format?.manufacturerId ?? CUSTOM_LABEL_MANUFACTURER_ID,
			formatId: format?.id ?? CUSTOM_LABEL_MANUFACTURER_ID,
			gapMm,
			shape: format?.shape ?? 'rectangle',
		});
		state.label.name = $('newLabelName').value.trim() || 'Etikett';
		state.selectedId = null;
		syncLabelFields();
		touch();
		refreshElementProps();
		showView('editor');
		setLog(`Etikett „${state.label.name}“ erstellt.`);
	});
	$('resumeLabelBtn').addEventListener('click', () => showView('editor'));
	$('brandHome').addEventListener('click', () => showView('start'));
	resetNewLabelForm();
}

// ---------- Etiketten-Felder & Einstellungen ----------

function syncLabelFields() {
	$('labelName').value = state.label.name;
	$('labelWidth').value = state.label.widthMm;
	$('labelHeight').value = state.label.heightMm;
	$('labelGapMm').value = normalizeGapMm(state.label.gapMm);
	$('labelGapHint').textContent = findLabelFormat(state.label.formatId)
		? 'Gespeicherter Formatwert, editierbar und keine einheitliche Herstellerangabe – bitte an deine Rolle anpassen.'
		: 'Wird zwischen den Exemplaren übertragen. 0 mm für Endlosmaterial.';
	const preset = LABEL_PRESETS.find((p) => p.widthMm === state.label.widthMm && p.heightMm === state.label.heightMm);
	$('presetSelect').value = preset?.id ?? 'custom';
}

function syncSettingsFields() {
	const model = getPrinterModel(state.selectedPrinterId);
	$('density').min = model.minDensity;
	$('density').max = model.maxDensity;
	document.querySelector('.range-labels span:first-child').textContent = `${model.minDensity} · heller`;
	document.querySelector('.range-labels span:last-child').textContent = `${model.maxDensity} · dunkler`;
	$('density').value = state.settings.density;
	$('densityValue').textContent = state.settings.density;
	$('copies').value = state.settings.copies;
	const ios = isIOSPlatform();
	$('showAllDevices').checked = ios || state.settings.showAllDevices;
	$('showAllDevices').disabled = ios;
	$('showAllDevicesHint').hidden = !ios;
}

function initFields() {
	for (const preset of LABEL_PRESETS) {
		const option = document.createElement('option');
		option.value = preset.id;
		option.textContent = preset.name;
		$('presetSelect').appendChild(option);
	}
	$('presetSelect').addEventListener('change', () => {
		const preset = LABEL_PRESETS.find((p) => p.id === $('presetSelect').value);
		if (preset && preset.widthMm) {
			const model = getPrinterModel(state.selectedPrinterId);
			state.label.widthMm = Math.min(preset.widthMm, model.maxWidthMm);
			state.label.heightMm = preset.heightMm;
			state.label.manufacturerId = CUSTOM_LABEL_MANUFACTURER_ID;
			state.label.formatId = CUSTOM_LABEL_MANUFACTURER_ID;
			syncLabelFields();
			touch();
		}
	});
	$('labelName').addEventListener('change', () => {
		state.label.name = $('labelName').value;
		storage.saveCurrent(state.label);
	});
	$('labelWidth').addEventListener('change', () => {
		const model = getPrinterModel(state.selectedPrinterId);
		state.label.widthMm = Math.max(10, Math.min(model.maxWidthMm, Number($('labelWidth').value) || 50));
		state.label.manufacturerId = CUSTOM_LABEL_MANUFACTURER_ID;
		state.label.formatId = CUSTOM_LABEL_MANUFACTURER_ID;
		syncLabelFields();
		touch();
	});
	$('labelHeight').addEventListener('change', () => {
		state.label.heightMm = Math.max(5, Math.min(1000, Number($('labelHeight').value) || 30));
		state.label.manufacturerId = CUSTOM_LABEL_MANUFACTURER_ID;
		state.label.formatId = CUSTOM_LABEL_MANUFACTURER_ID;
		syncLabelFields();
		touch();
	});
	$('labelGapMm').addEventListener('change', () => {
		const gapMm = normalizeGapMm($('labelGapMm').value);
		state.label.gapMm = gapMm;
		const format = findLabelFormat(state.label.formatId);
		if (format) storage.saveLabelFormatOverrides(format.id, { gapMm });
		syncLabelFields();
		touch();
	});

	$('density').addEventListener('input', () => {
		state.settings.density = Number($('density').value);
		$('densityValue').textContent = state.settings.density;
		storage.savePrinterSettings(state.selectedPrinterId, state.settings);
	});
	for (const [id, key, transform] of [
		['copies', 'copies', Number],
		['showAllDevices', 'showAllDevices', (v) => v],
	]) {
		$(id).addEventListener('change', (event) => {
			state.settings[key] = transform(event.target.type === 'checkbox' ? event.target.checked : event.target.value);
			storage.savePrinterSettings(state.selectedPrinterId, state.settings);
		});
	}
}

function initElementButtons() {
	for (const [id, type] of [
		['addText', 'text'],
		['addQr', 'qr'],
		['addBarcode', 'barcode'],
	]) {
		$(id).addEventListener('click', () => {
			const el = createElement(type, state.label);
			state.label.elements.push(el);
			state.selectedId = el.id;
			touch();
			refreshElementProps();
		});
	}
	$('addImage').addEventListener('click', () => {
		state.pendingImageTarget = null;
		$('imageInput').click();
	});
	$('imageInput').addEventListener('change', () => {
		const file = $('imageInput').files[0];
		$('imageInput').value = '';
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			if (state.pendingImageTarget) {
				const el = state.label.elements.find((e) => e.id === state.pendingImageTarget);
				if (el) {
					el.dataUrl = reader.result;
					el.name = file.name;
				}
			} else {
				const el = createElement('image', state.label);
				el.dataUrl = reader.result;
				el.name = file.name;
				state.label.elements.push(el);
				state.selectedId = el.id;
			}
			state.pendingImageTarget = null;
			touch();
			refreshElementProps();
		};
		reader.readAsDataURL(file);
	});
}

function initTemplateButtons() {
	$('saveTemplate').addEventListener('click', async () => {
		const name = $('templateName').value.trim() || state.label.name;
		if (!name) {
			setLog('Bitte einen Namen für die Vorlage angeben.', true);
			return;
		}
		storage.saveTemplate(name, state.label);
		state.selectedTemplateName = name;
		await refreshTemplateList();
		setLog(`Vorlage „${name}“ gespeichert.`);
	});
	$('templateSearch').addEventListener('input', () => {
		state.templateFilter = $('templateSearch').value;
		refreshTemplateList();
	});
	$('exportBtn').addEventListener('click', exportLabel);
	$('importBtn').addEventListener('click', () => $('importInput').click());
	$('importInput').addEventListener('change', () => {
		const file = $('importInput').files[0];
		$('importInput').value = '';
		if (file) importLabel(file);
	});
}

async function main() {
	initFields();
	initElementButtons();
	initTemplateButtons();
	initPointerEvents();
	initPrinterOptions();
	initMainMenu();
	initStartView();
	syncLabelFields();
	constrainLabelToPrinter(getPrinterModel(state.selectedPrinterId));
	syncSettingsFields();
	refreshTemplateList();
	refreshElementProps();
	refreshPrinterModel();
	refreshPrinterStatus();
	await touch();

	$('connectBtn').addEventListener('click', onConnectClick);
	$('printBtn').addEventListener('click', onPrintClick);
	state.transport.onDisconnect = refreshPrinterStatus;
	window.addEventListener('resize', refreshPreview);
	window.addEventListener('app:viewchange', (event) => {
		if (event.detail.view === 'editor') refreshPreview();
		if (event.detail.view === 'start') {
			refreshStartTemplateList();
			resetNewLabelForm();
		}
		if (event.detail.view === 'templates') refreshTemplateList();
	});
	initUI();

	if ('serviceWorker' in navigator) {
		navigator.serviceWorker.register('sw.js').catch(() => {
			// Offline-Betrieb ist dann nicht verfügbar, die App funktioniert sonst normal.
		});
	}
	if (!BleTransport.isAvailable()) {
		$('printViewStatus').textContent = 'Web Bluetooth in diesem Browser nicht verfügbar';
	}
}

export {
	buildPrintJobs,
	buildPrinterJob,
	initMainMenu,
	initPrinterOptions,
	initStartView,
	initTemplateButtons,
	refreshTemplateList,
	state,
};

if (typeof document !== 'undefined') main();
