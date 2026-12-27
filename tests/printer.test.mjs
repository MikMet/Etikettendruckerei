import test from 'node:test';
import assert from 'node:assert/strict';
import {
	M200,
	buildM200Job,
	chunkBytes,
	sendJob,
	clampDensity,
	densityToEscN,
	densityToHeatTime,
} from '../js/printer.js';

const sampleRaster = { data: new Uint8Array(76 * 4).fill(0xaa), widthBytes: 76, heightLines: 4 };

test('Dichte-Mappings fuer M200', () => {
	assert.equal(clampDensity(0), 1);
	assert.equal(clampDensity(9), 8);
	assert.equal(densityToEscN(6), 13);
	assert.equal(densityToHeatTime(1), 40);
	assert.equal(densityToHeatTime(8), 200);
});

test('buildM200Job: Befehlsfolge und Raster-Header', () => {
	const job = buildM200Job(sampleRaster, { density: 6 });
	assert.deepEqual([...job[0].data], [0x1b, 0x40]);
	assert.deepEqual([...job[1].data], [0x1b, 0x4e, 0x04, 13]);
	assert.deepEqual([...job[2].data], [0x1b, 0x37, 0x07, 140, 0x02]);
	assert.deepEqual([...job[3].data], [0x1d, 0x7c, 6]);
	assert.deepEqual([...job[4].data], [0x1d, 0x76, 0x30, 0x00, 76, 0, 4, 0]);

	const rasterChunks = job.filter((s) => s.progress);
	const sent = rasterChunks.reduce((sum, s) => sum + s.data.length, 0);
	assert.equal(sent, sampleRaster.data.length);
	assert.ok(rasterChunks.every((s) => s.data.length <= 128 && s.delayAfterMs === 20));
	assert.equal(job.at(-1).progress, true, 'ohne Vorschub endet der Job mit Rasterdaten');
});

test('buildM200Job: optionaler Vorschub am Ende', () => {
	const job = buildM200Job(sampleRaster, { density: 6, feedDots: 40 });
	assert.deepEqual([...job.at(-1).data], [0x1b, 0x4a, 40]);
	assert.equal(job.at(-1).delayAfterMs, 500);
	assert.equal(job.at(-2).delayBeforeMs, 300);
});

test('chunkBytes: zerlegt ohne Datenverlust', () => {
	const data = new Uint8Array(300).map((_, i) => i % 251);
	const chunks = chunkBytes(data, 128);
	assert.deepEqual(chunks.map((c) => c.length), [128, 128, 44]);
	const merged = new Uint8Array(300);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.length;
	}
	assert.deepEqual([...merged], [...data]);
});

test('sendJob: sendet alle Segmente in Reihenfolge und meldet Fortschritt', async () => {
	const job = buildM200Job(sampleRaster, { density: 6, feedDots: 8 });
	const sent = [];
	const transport = { send: async (data) => sent.push([...data]) };
	const progress = [];
	const sleeps = [];
	await sendJob(transport, job, (p) => progress.push(p), async (ms) => sleeps.push(ms));

	const expectedBytes = job.reduce((sum, s) => sum + s.data.length, 0);
	const sentBytes = sent.reduce((sum, bytes) => sum + bytes.length, 0);
	assert.equal(sentBytes, expectedBytes);
	assert.equal(progress.at(-1), 100);
	assert.ok(sleeps.includes(20) && sleeps.includes(300) && sleeps.includes(500));
	assert.ok(M200.widthBytes === 76);
});
