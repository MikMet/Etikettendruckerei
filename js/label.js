// Etiketten-Modell. Alle Massen in mm, Schriftgroessen in mm.

export const LABEL_PRESETS = [
	{ id: '50x30', name: '50 × 30 mm', widthMm: 50, heightMm: 30 },
	{ id: '40x30', name: '40 × 30 mm', widthMm: 40, heightMm: 30 },
	{ id: '57x32', name: '57 × 32 mm', widthMm: 57, heightMm: 32 },
	{ id: '50x25', name: '50 × 25 mm', widthMm: 50, heightMm: 25 },
	{ id: '75x50', name: '75 × 50 mm', widthMm: 75, heightMm: 50 },
	{ id: 'custom', name: 'Benutzerdefiniert', widthMm: null, heightMm: null },
];

export const BARCODE_FORMATS = [
	{ id: 'CODE128', name: 'Code 128 (universell)' },
	{ id: 'EAN13', name: 'EAN-13' },
	{ id: 'EAN8', name: 'EAN-8' },
	{ id: 'UPC', name: 'UPC-A' },
	{ id: 'CODE39', name: 'Code 39' },
	{ id: 'ITF14', name: 'ITF-14' },
];

let counter = 0;
export function uid() {
	counter += 1;
	return `e${Date.now().toString(36)}_${counter}`;
}

export function normalizeGapMm(value) {
	return Math.max(0, Math.min(30, Number(value) || 0));
}

function textValue(element) {
	return String(element.text ?? '');
}

function baseTextStyle(element) {
	return { bold: Boolean(element.bold), italic: Boolean(element.italic) };
}

function sameTextStyle(a, b) {
	return a.bold === b.bold && a.italic === b.italic;
}

function clampTextOffset(value, length) {
	const number = Number(value);
	if (!Number.isFinite(number)) return 0;
	return Math.max(0, Math.min(length, Math.trunc(number)));
}

function textStyles(element) {
	const text = textValue(element);
	const base = baseTextStyle(element);
	const styles = Array.from({ length: text.length }, () => ({ ...base }));
	if (!Array.isArray(element.textFormats)) return styles;
	for (const format of element.textFormats) {
		if (!format || typeof format !== 'object') continue;
		const start = clampTextOffset(format.start, text.length);
		const end = clampTextOffset(format.end, text.length);
		for (let index = start; index < end; index++) {
			if (typeof format.bold === 'boolean') styles[index].bold = format.bold;
			if (typeof format.italic === 'boolean') styles[index].italic = format.italic;
		}
	}
	return styles;
}

function storeTextStyles(element, styles) {
	const base = baseTextStyle(element);
	const formats = [];
	let start = 0;
	while (start < styles.length) {
		let end = start + 1;
		while (end < styles.length && sameTextStyle(styles[start], styles[end])) end++;
		const style = styles[start];
		if (style.bold !== base.bold || style.italic !== base.italic) {
			const format = { start, end };
			if (style.bold !== base.bold) format.bold = style.bold;
			if (style.italic !== base.italic) format.italic = style.italic;
			formats.push(format);
		}
		start = end;
	}
	element.textFormats = formats;
}

export function getTextRuns(element, start = 0, end = textValue(element).length) {
	const text = textValue(element);
	const from = clampTextOffset(start, text.length);
	const to = clampTextOffset(end, text.length);
	if (to <= from) return [];
	const styles = textStyles(element);
	const runs = [];
	let runStart = from;
	while (runStart < to) {
		let runEnd = runStart + 1;
		while (runEnd < to && sameTextStyle(styles[runStart], styles[runEnd])) runEnd++;
		runs.push({
			text: text.slice(runStart, runEnd),
			bold: styles[runStart].bold,
			italic: styles[runStart].italic,
		});
		runStart = runEnd;
	}
	return runs;
}

export function updateTextContent(element, value) {
	const previous = textValue(element);
	const next = String(value ?? '');
	if (previous === next) return element;
	const oldStyles = textStyles(element);
	let prefix = 0;
	while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++;
	let suffix = 0;
	while (
		suffix < previous.length - prefix
		&& suffix < next.length - prefix
		&& previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
	) suffix++;
	const oldEnd = previous.length - suffix;
	const newEnd = next.length - suffix;
	const inherited = oldStyles[Math.max(0, prefix - 1)] ?? oldStyles[prefix] ?? baseTextStyle(element);
	const styles = [
		...oldStyles.slice(0, prefix),
		...Array.from({ length: Math.max(0, newEnd - prefix) }, () => ({ ...inherited })),
		...oldStyles.slice(oldEnd),
	];
	element.text = next;
	storeTextStyles(element, styles);
	return element;
}

export function isTextFormatActive(element, start, end, property) {
	const text = textValue(element);
	const from = clampTextOffset(start, text.length);
	const to = clampTextOffset(end, text.length);
	const styles = textStyles(element);
	if (from === to) {
		const style = styles[Math.min(from, Math.max(0, text.length - 1))];
		return style?.[property] ?? Boolean(element[property]);
	}
	for (let index = from; index < to; index++) {
		if (!styles[index][property]) return false;
	}
	return to > from;
}

export function toggleTextFormat(element, start, end, property) {
	if (property !== 'bold' && property !== 'italic') throw new Error(`Unbekannte Textformatierung: ${property}`);
	const text = textValue(element);
	const from = clampTextOffset(start, text.length);
	const to = clampTextOffset(end, text.length);
	const collapsed = from === to;
	const value = !isTextFormatActive(element, from, to, property);
	const styles = textStyles(element);
	const formatStart = collapsed ? 0 : from;
	const formatEnd = collapsed ? text.length : to;
	for (let index = formatStart; index < formatEnd; index++) styles[index][property] = value;
	if (collapsed) element[property] = value;
	storeTextStyles(element, styles);
	return value;
}

export function createLabel(widthMm = 50, heightMm = 30, {
	manufacturerId = 'custom',
	formatId = 'custom',
	gapMm = 0,
	shape = 'rectangle',
} = {}) {
	return {
		version: 1,
		name: 'Etikett',
		widthMm,
		heightMm,
		manufacturerId,
		formatId,
		gapMm: normalizeGapMm(gapMm),
		shape,
		elements: [],
	};
}

export function createElement(type, label) {
	const cx = label.widthMm / 2;
	const cy = label.heightMm / 2;
	const base = { id: uid(), x: 0, y: 0, w: 0, h: 0, rotation: 0 };
	switch (type) {
		case 'text':
			return {
				...base,
				type,
				x: 2,
				y: cy - 3,
				w: label.widthMm - 4,
				h: 6,
				text: 'Text',
				fontSizeMm: 4,
				bold: false,
				italic: false,
				textFormats: [],
				align: 'center',
			};
		case 'qr':
			return {
				...base,
				type,
				x: cx - 8,
				y: cy - 8,
				w: 16,
				h: 16,
				content: 'https://example.org',
				ecLevel: 'M',
			};
		case 'barcode':
			return {
				...base,
				type,
				x: 2,
				y: cy - 6,
				w: label.widthMm - 4,
				h: 12,
				content: '123456789',
				format: 'CODE128',
				showText: true,
			};
		case 'image':
			return {
				...base,
				type,
				x: cx - 10,
				y: cy - 7,
				w: 20,
				h: 14,
				dataUrl: '',
				name: '',
				dither: true,
			};
		default:
			throw new Error(`Unbekannter Elementtyp: ${type}`);
	}
}

export function clampElement(element, label) {
	element.w = Math.max(1, Math.min(element.w, label.widthMm));
	element.h = Math.max(1, Math.min(element.h, label.heightMm));
	element.x = Math.max(0, Math.min(element.x, label.widthMm - element.w));
	element.y = Math.max(0, Math.min(element.y, label.heightMm - element.h));
	return element;
}
