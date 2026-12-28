import test from 'node:test';
import assert from 'node:assert/strict';
import {
	createElement,
	createLabel,
	getTextRuns,
	isTextFormatActive,
	toggleTextFormat,
	updateTextContent,
} from '../js/label.js';

test('Textformatierung: ohne Markierung gilt Fett und Kursiv für den gesamten Text', () => {
	const element = createElement('text', createLabel());
	assert.equal(element.italic, false);
	assert.deepEqual(element.textFormats, []);
	assert.equal(toggleTextFormat(element, 2, 2, 'bold'), true);
	assert.equal(toggleTextFormat(element, 2, 2, 'italic'), true);
	assert.equal(element.bold, true);
	assert.equal(element.italic, true);
	assert.deepEqual(element.textFormats, []);
	assert.deepEqual(getTextRuns(element), [{ text: 'Text', bold: true, italic: true }]);
	assert.equal(toggleTextFormat(element, 2, 2, 'bold'), false);
	assert.deepEqual(getTextRuns(element), [{ text: 'Text', bold: false, italic: true }]);
});

test('Textformatierung: markierte Wörter erhalten unabhängige Fett- und Kursivbereiche', () => {
	const element = createElement('text', createLabel());
	element.text = 'Hallo Welt';
	toggleTextFormat(element, 0, 5, 'bold');
	toggleTextFormat(element, 6, 11, 'italic');
	assert.deepEqual(getTextRuns(element), [
		{ text: 'Hallo', bold: true, italic: false },
		{ text: ' ', bold: false, italic: false },
		{ text: 'Welt', bold: false, italic: true },
	]);
	assert.equal(isTextFormatActive(element, 0, 5, 'bold'), true);
	assert.equal(isTextFormatActive(element, 0, 11, 'bold'), false);
	assert.equal(isTextFormatActive(element, 2, 2, 'bold'), true);
	assert.equal(isTextFormatActive(element, 6, 6, 'bold'), false);
	assert.equal(toggleTextFormat(element, 0, 5, 'bold'), false);
	assert.deepEqual(getTextRuns(element), [
		{ text: 'Hallo ', bold: false, italic: false },
		{ text: 'Welt', bold: false, italic: true },
	]);
});

test('Textformatierung: beim Editieren bleiben vorhandene Bereiche und mehrzeilige Offsets erhalten', () => {
	const element = createElement('text', createLabel());
	element.text = 'Hallo Welt';
	toggleTextFormat(element, 0, 5, 'bold');
	updateTextContent(element, 'Hallo liebe Welt');
	assert.deepEqual(getTextRuns(element), [
		{ text: 'Hallo', bold: true, italic: false },
		{ text: ' liebe Welt', bold: false, italic: false },
	]);

	const typed = createElement('text', createLabel());
	typed.text = 'Hallo Welt';
	toggleTextFormat(typed, 0, 5, 'bold');
	updateTextContent(typed, 'HallXoo Welt');
	assert.equal(getTextRuns(typed).find((run) => run.bold)?.text, 'HallXoo');

	const multiline = createElement('text', createLabel());
	multiline.text = 'A\nB';
	toggleTextFormat(multiline, 0, 3, 'italic');
	assert.deepEqual(getTextRuns(multiline, 0, 1), [{ text: 'A', bold: false, italic: true }]);
	assert.deepEqual(getTextRuns(multiline, 2, 3), [{ text: 'B', bold: false, italic: true }]);
});
