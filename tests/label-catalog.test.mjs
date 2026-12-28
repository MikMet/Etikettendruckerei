import test from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_LABEL_FORMAT_ID,
	LABEL_MANUFACTURERS,
	findLabelFormat,
	getLabelManufacturer,
	labelShapeName,
} from '../js/label-catalog.js';
import { createLabel, normalizeGapMm } from '../js/label.js';

test('Etikettenkatalog: gängige Phomemo-Formate sind eindeutig und vollständig', () => {
	const manufacturer = getLabelManufacturer('phomemo');
	assert.equal(manufacturer.name, 'Phomemo');
	assert.match(manufacturer.sourceUrl, /^https:\/\/phomemo\.com\//);
	assert.match(manufacturer.bundleSourceUrl, /^https:\/\/phomemo\.com\//);
	const formats = LABEL_MANUFACTURERS.flatMap((item) => item.formats);
	assert.equal(new Set(formats.map((format) => format.id)).size, formats.length);
	assert.ok(formats.length >= 10);
	for (const format of formats) {
		assert.ok(format.widthMm > 0 && format.widthMm <= 75);
		assert.ok(format.heightMm > 0);
		assert.equal(format.gapMm, 2);
		assert.ok(['rectangle', 'round'].includes(format.shape));
	}
	for (const id of [
		'phomemo-20x20-round',
		'phomemo-40x30',
		'phomemo-40x40-round',
		'phomemo-40x60',
		'phomemo-50x30',
		'phomemo-50x50-round',
		'phomemo-50x80',
		'phomemo-60x40',
		'phomemo-60x80',
		'phomemo-70x40',
		'phomemo-70x80',
	]) {
		assert.equal(findLabelFormat(id).manufacturerId, 'phomemo');
	}
	assert.equal(DEFAULT_LABEL_FORMAT_ID, 'phomemo-40x30');
	assert.equal(findLabelFormat('unknown'), null);
	assert.equal(getLabelManufacturer('unknown'), null);
	assert.equal(labelShapeName('round'), 'Rund');
	assert.equal(labelShapeName('rectangle'), 'Rechteck');
});

test('Etikettenmodell: Formatmetadaten und Abstand werden gespeichert und begrenzt', () => {
	const label = createLabel(50, 50, {
		manufacturerId: 'phomemo',
		formatId: 'phomemo-50x50-round',
		gapMm: 2.5,
		shape: 'round',
	});
	assert.equal(label.manufacturerId, 'phomemo');
	assert.equal(label.formatId, 'phomemo-50x50-round');
	assert.equal(label.gapMm, 2.5);
	assert.equal(label.shape, 'round');
	assert.deepEqual(label.elements, []);
	assert.equal(normalizeGapMm(-1), 0);
	assert.equal(normalizeGapMm(99), 30);
	assert.equal(normalizeGapMm('ungueltig'), 0);
	assert.equal(createLabel().gapMm, 0);
	assert.equal(createLabel().formatId, 'custom');
});
