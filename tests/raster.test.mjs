import test from 'node:test';
import assert from 'node:assert/strict';
import {
	rgbaToGrayscale,
	thresholdGray,
	floydSteinbergGray,
	packBits,
	alignRasterCenter,
} from '../js/raster.js';

test('rgbaToGrayscale: Weiss, Schwarz und Transparenz', () => {
	const rgba = new Uint8Array([
		255, 255, 255, 255, // weiss
		0, 0, 0, 255, // schwarz
		0, 0, 0, 0, // transparent -> Papierweiss
	]);
	const gray = rgbaToGrayscale(rgba, 3, 1);
	assert.deepEqual([...gray], [255, 0, 255]);
});

test('thresholdGray: unter Schwellwert schwarz', () => {
	const bits = thresholdGray(new Uint8Array([0, 127, 128, 255]));
	assert.deepEqual([...bits], [1, 1, 0, 0]);
});

test('packBits: MSB zuerst, Zeilen auf Bytes aufgefuellt', () => {
	// 9 Pixel breit: Pixel 0 und 8 schwarz
	const bits = new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 1]);
	const raster = packBits(bits, 9, 1);
	assert.equal(raster.widthBytes, 2);
	assert.equal(raster.heightLines, 1);
	assert.deepEqual([...raster.data], [0b10000000, 0b10000000]);
});

test('alignRasterCenter: zentriert auf Druckkopfbreite', () => {
	const raster = { data: new Uint8Array([0xff, 0xff]), widthBytes: 2, heightLines: 1 };
	const aligned = alignRasterCenter(raster, 6);
	assert.equal(aligned.widthBytes, 6);
	assert.deepEqual([...aligned.data], [0, 0, 0xff, 0xff, 0, 0]);
});

test('alignRasterCenter: breitere Raster bleiben unveraendert', () => {
	const raster = { data: new Uint8Array([1, 2, 3]), widthBytes: 3, heightLines: 1 };
	assert.equal(alignRasterCenter(raster, 2), raster);
});

test('floydSteinbergGray: Schwarz bleibt schwarz, Weiss bleibt weiss', () => {
	const black = floydSteinbergGray(new Uint8Array(16).fill(0), 4, 4);
	assert.ok([...black].every((b) => b === 1));
	const white = floydSteinbergGray(new Uint8Array(16).fill(255), 4, 4);
	assert.ok([...white].every((b) => b === 0));
});

test('floydSteinbergGray: Grauverlauf wird gemustert', () => {
	const width = 32;
	const height = 8;
	const gray = new Uint8Array(width * height);
	for (let i = 0; i < gray.length; i++) gray[i] = Math.round((i / gray.length) * 255);
	const bits = floydSteinbergGray(gray, width, height);
	const blackCount = bits.reduce((sum, b) => sum + b, 0);
	assert.ok(blackCount > 0 && blackCount < bits.length, 'erwartet schwarze und weisse Pixel');
	// Linke (dunkle) Haelfte muss mehr Schwarz enthalten als die rechte
	let left = 0;
	let right = 0;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (bits[y * width + x]) (x < width / 2 ? left++ : right++);
		}
	}
	assert.ok(left > right);
});
