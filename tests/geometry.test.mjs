import test from 'node:test';
import assert from 'node:assert/strict';
import {
	normalizeDegrees,
	rotatePoint,
	elementCorners,
	handlePositions,
	handleAt,
	hitTestElement,
} from '../js/geometry.js';

test('normalizeDegrees mappt Winkel auf 0 bis 360', () => {
	assert.equal(normalizeDegrees(370), 10);
	assert.equal(normalizeDegrees(-10), 350);
	assert.equal(normalizeDegrees(Number.NaN), 0);
});

test('rotatePoint dreht im Canvas-Koordinatensystem', () => {
	const point = rotatePoint(1, 0, 0, 0, 90);
	assert.ok(Math.abs(point.x) < 1e-10);
	assert.ok(Math.abs(point.y - 1) < 1e-10);
});

test('elementCorners dreht alle Ecken um die Elementmitte', () => {
	const corners = elementCorners({ x: 10, y: 10, w: 20, h: 10, rotation: 90 });
	assert.ok(Math.abs(corners.nw.x - 25) < 1e-10);
	assert.ok(Math.abs(corners.nw.y - 5) < 1e-10);
});

test('handlePositions begrenzt den Drehgriff auf die Canvas-Grenzen', () => {
	const element = { x: 10, y: 10, w: 20, h: 10, rotation: 0 };
	const free = handlePositions(element, 2);
	assert.equal(free.rotate.y, -4);
	const bounded = handlePositions(element, 2, { bounds: { width: 100, height: 60 } });
	assert.equal(bounded.rotate.x, 40);
	assert.equal(bounded.rotate.y, 12);
});

test('handleAt erkennt Eck- und Dreh-Griffe', () => {
	const element = { x: 10, y: 10, w: 20, h: 10, rotation: 0 };
	const options = { bounds: { width: 100, height: 60 } };
	const positions = handlePositions(element, 2, options);
	assert.equal(handleAt(element, { x: positions.ne.x + 2, y: positions.ne.y }, 2, 14, options), 'ne');
	assert.equal(handleAt(element, positions.rotate, 2, 14, options), 'rotate');
	assert.equal(handleAt(element, { x: 0, y: 0 }, 2, 14, options), null);
});

test('hitTestElement berücksichtigt die Drehung', () => {
	const element = { x: 10, y: 10, w: 20, h: 10, rotation: 90 };
	assert.equal(hitTestElement(element, { x: 24, y: 6 }), true);
	assert.equal(hitTestElement(element, { x: 5, y: 5 }), false);
});
