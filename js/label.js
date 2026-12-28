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
