// Rendert ein Etiketten-Modell auf ein Canvas (Vorschau und Druckvorstufe).
// Benoetigt die lokal eingebundenen Bibliotheken qrcode.js und JsBarcode (Globals).

import { rgbaToGrayscale, floydSteinbergGray, thresholdGray, packBits, alignRasterCenter, DOTS_PER_MM } from './raster.js';
import { M200 } from './printer.js';
import { getTextRuns } from './label.js';

const imageCache = new Map();
const TEXT_LINE_HEIGHT = 1.2;

function textFont(element, scale, style = element) {
	return `${style.italic ? 'italic ' : ''}${style.bold ? 'bold ' : ''}${element.fontSizeMm * scale}px system-ui, -apple-system, sans-serif`;
}

function measureTextRuns(ctx, element, runs, scale) {
	let width = 0;
	for (const run of runs) {
		ctx.font = textFont(element, scale, run);
		width += ctx.measureText(run.text).width;
	}
	return width;
}

export function fitTextElement(element) {
	if (element.type !== 'text') return element;
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	const scale = DOTS_PER_MM;
	const lines = String(element.text ?? '').split('\n');
	let offset = 0;
	const lineWidths = lines.map((line) => {
		const width = measureTextRuns(ctx, element, getTextRuns(element, offset, offset + line.length), scale);
		offset += line.length + 1;
		return width;
	});
	const widthPx = Math.max(1, ...lineWidths);
	const width = Math.max(1, widthPx / scale);
	const height = Math.max(1, lines.length * element.fontSizeMm * TEXT_LINE_HEIGHT);
	const centerX = element.x + element.w / 2;
	const right = element.x + element.w;
	if (element.align === 'center') element.x = centerX - width / 2;
	else if (element.align === 'right') element.x = right - width;
	element.w = width;
	element.h = height;
	return element;
}

export function fitTextElements(label) {
	for (const element of label.elements) fitTextElement(element);
	return label;
}

function loadImage(src) {
	if (imageCache.has(src)) return imageCache.get(src);
	const promise = new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
		img.src = src;
	});
	imageCache.set(src, promise);
	return promise;
}

function drawText(ctx, el, scale) {
	const fontPx = el.fontSizeMm * scale;
	ctx.fillStyle = '#000';
	ctx.textBaseline = 'top';
	ctx.textAlign = 'left';
	const lines = String(el.text ?? '').split('\n');
	const lineHeight = fontPx * TEXT_LINE_HEIGHT;
	let offset = 0;
	lines.forEach((line, i) => {
		const runs = getTextRuns(el, offset, offset + line.length).map((run) => {
			ctx.font = textFont(el, scale, run);
			return { run, width: ctx.measureText(run.text).width };
		});
		offset += line.length + 1;
		const lineWidth = runs.reduce((sum, run) => sum + run.width, 0);
		let x = el.x * scale;
		if (el.align === 'center') x = (el.x + el.w / 2) * scale - lineWidth / 2;
		else if (el.align === 'right') x = (el.x + el.w) * scale - lineWidth;
		const y = el.y * scale + i * lineHeight;
		for (const { run, width } of runs) {
			ctx.font = textFont(el, scale, run);
			ctx.fillText(run.text, x, y);
			x += width;
		}
	});
}

function drawQr(ctx, el, scale) {
	// Ruhige Zone von 4 Modulen gemaess QR-Spezifikation
	const qr = qrcode(0, el.ecLevel ?? 'M');
	qr.addData(String(el.content ?? ''));
	qr.make();
	const count = qr.getModuleCount();
	const total = count + 8;
	const boxPx = Math.min(el.w, el.h) * scale;
	const modulePx = boxPx / total;
	const offsetX = (el.x + el.w / 2) * scale - boxPx / 2;
	const offsetY = (el.y + el.h / 2) * scale - boxPx / 2;
	ctx.fillStyle = '#000';
	for (let row = 0; row < count; row++) {
		for (let col = 0; col < count; col++) {
			if (qr.isDark(row, col)) {
				ctx.fillRect(
					offsetX + (col + 4) * modulePx,
					offsetY + (row + 4) * modulePx,
					Math.ceil(modulePx),
					Math.ceil(modulePx),
				);
			}
		}
	}
}

function drawBarcode(ctx, el, scale) {
	const off = document.createElement('canvas');
	JsBarcode(off, String(el.content ?? ''), {
		format: el.format ?? 'CODE128',
		displayValue: Boolean(el.showText),
		margin: 0,
		width: 2,
		height: 60,
		fontSize: 18,
	});
	const boxW = el.w * scale;
	const boxH = el.h * scale;
	const factor = Math.min(boxW / off.width, boxH / off.height);
	const w = off.width * factor;
	const h = off.height * factor;
	ctx.drawImage(off, (el.x + el.w / 2) * scale - w / 2, (el.y + el.h / 2) * scale - h / 2, w, h);
}

async function drawImageElement(ctx, el, scale, forPrint) {
	if (!el.dataUrl) return;
	const img = await loadImage(el.dataUrl);
	const boxW = Math.max(1, Math.round(el.w * scale));
	const boxH = Math.max(1, Math.round(el.h * scale));
	const factor = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
	const w = Math.max(1, Math.round(img.naturalWidth * factor));
	const h = Math.max(1, Math.round(img.naturalHeight * factor));
	const dx = Math.round((el.x + el.w / 2) * scale - w / 2);
	const dy = Math.round((el.y + el.h / 2) * scale - h / 2);

	if (!forPrint || el.dither === false) {
		ctx.drawImage(img, dx, dy, w, h);
		return;
	}
	// Bilder werden vor dem Druck mit Floyd-Steinberg auf 1 Bit reduziert,
	// damit Text und Codes danach schwellenwertscharf bleiben.
	const off = document.createElement('canvas');
	off.width = w;
	off.height = h;
	const offCtx = off.getContext('2d', { willReadFrequently: true });
	offCtx.drawImage(img, 0, 0, w, h);
	const imageData = offCtx.getImageData(0, 0, w, h);
	const gray = rgbaToGrayscale(imageData.data, w, h);
	const bits = floydSteinbergGray(gray, w, h);
	const out = offCtx.createImageData(w, h);
	for (let i = 0; i < bits.length; i++) {
		const v = bits[i] ? 0 : 255;
		out.data[i * 4] = v;
		out.data[i * 4 + 1] = v;
		out.data[i * 4 + 2] = v;
		out.data[i * 4 + 3] = 255;
	}
	offCtx.putImageData(out, 0, 0);
	ctx.drawImage(off, dx, dy);
}

export async function renderLabel(canvas, label, scale, { forPrint = false } = {}) {
	canvas.width = Math.max(1, Math.round(label.widthMm * scale));
	canvas.height = Math.max(1, Math.round(label.heightMm * scale));
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.save();
	if (label.shape === 'round') {
		ctx.beginPath();
		ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) / 2, 0, Math.PI * 2);
		ctx.clip();
	}
	for (const el of label.elements) {
		ctx.save();
		const centerX = (el.x + el.w / 2) * scale;
		const centerY = (el.y + el.h / 2) * scale;
		ctx.translate(centerX, centerY);
		ctx.rotate(((el.rotation ?? 0) * Math.PI) / 180);
		ctx.translate(-centerX, -centerY);
		ctx.beginPath();
		ctx.rect(el.x * scale, el.y * scale, el.w * scale, el.h * scale);
		ctx.clip();
		try {
			if (el.type === 'text') drawText(ctx, el, scale);
			else if (el.type === 'qr') drawQr(ctx, el, scale);
			else if (el.type === 'barcode') drawBarcode(ctx, el, scale);
			else if (el.type === 'image') await drawImageElement(ctx, el, scale, forPrint);
		} catch (error) {
			ctx.fillStyle = '#c00';
			ctx.font = `${3 * scale}px system-ui, sans-serif`;
			ctx.textAlign = 'left';
			ctx.textBaseline = 'top';
			ctx.fillText(`Fehler: ${error.message}`, el.x * scale, el.y * scale);
		}
		ctx.restore();
	}
	ctx.restore();
	return canvas;
}

// Wandelt ein Etikett in ein zentriertes 1-Bit-Raster fuer das Druckermodell um.
// Rückgabe: { data, widthBytes, heightLines }
export async function labelToRaster(label, model = M200) {
	fitTextElements(label);
	const canvas = document.createElement('canvas');
	await renderLabel(canvas, label, model.dotsPerMm, { forPrint: true });
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const gray = rgbaToGrayscale(imageData.data, canvas.width, canvas.height);
	const bits = thresholdGray(gray, 128);
	const packed = packBits(bits, canvas.width, canvas.height);
	return alignRasterCenter(packed, model.widthBytes);
}
