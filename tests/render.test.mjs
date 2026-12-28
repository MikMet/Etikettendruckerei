import test from 'node:test';
import assert from 'node:assert/strict';
import { createLabel } from '../js/label.js';
import { labelToRaster, renderLabel } from '../js/render.js';
import { M200 } from '../js/printer.js';
import { installGlobals } from './helpers/fake-dom.mjs';

test('Runde Etiketten: Der Inhalt wird auf die Kreisfläche begrenzt', async () => {
	const calls = [];
	const context = {
		fillRect() {},
		save() {},
		restore() {},
		beginPath() { calls.push(['beginPath']); },
		arc(...args) { calls.push(['arc', ...args]); },
		clip() { calls.push(['clip']); },
	};
	const canvas = { width: 0, height: 0, getContext: () => context };
	await renderLabel(canvas, createLabel(50, 50, { shape: 'round' }), 2);
	assert.equal(canvas.width, 100);
	assert.equal(canvas.height, 100);
	assert.deepEqual(calls.find((call) => call[0] === 'arc'), ['arc', 50, 50, 50, 0, Math.PI * 2]);
	assert.equal(calls.filter((call) => call[0] === 'clip').length, 1);
});

test('Druckraster: übernommen werden DPI und Druckkopfbreite des ausgewählten Modells', async () => {
	let canvas;
	const context = {
		fillRect() {},
		save() {},
		restore() {},
		getImageData(x, y, width, height) {
			return { data: new Uint8ClampedArray(width * height * 4).fill(255) };
		},
	};
	const document = {
		createElement(tagName) {
			assert.equal(tagName, 'canvas');
			canvas = {
				width: 0,
				height: 0,
				getContext: () => context,
			};
			return canvas;
		},
	};
	const restore = installGlobals({ document });
	try {
		const model = { ...M200, dotsPerMm: 4, widthBytes: 40 };
		const raster = await labelToRaster(createLabel(10, 20), model);
		assert.equal(canvas.width, 40);
		assert.equal(canvas.height, 80);
		assert.equal(raster.widthBytes, 40);
		assert.equal(raster.heightLines, 80);
		assert.equal(raster.data.length, 40 * 80);
		assert.equal(raster.data.every((value) => value === 0), true);
	} finally {
		restore();
	}
});
