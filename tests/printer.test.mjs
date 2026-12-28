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
	BleTransport,
	describeError,
	isIOSPlatform,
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

const EXPECTED_SERVICE_UUIDS = [
	'0000ff00-0000-1000-8000-00805f9b34fb',
	'0000ffe0-0000-1000-8000-00805f9b34fb',
	'0000ae30-0000-1000-8000-00805f9b34fb',
	'49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

async function withMockBluetooth(requestDevice, run) {
	const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
	Object.defineProperty(globalThis, 'navigator', {
		configurable: true,
		value: { bluetooth: { requestDevice } },
	});
	try {
		await run();
	} finally {
		if (original) Object.defineProperty(globalThis, 'navigator', original);
		else delete globalThis.navigator;
	}
}

function createMockDevice(writeChar = { properties: { writeWithoutResponse: true, write: true } }) {
	const service = {
		getCharacteristic: async (uuid) => {
			assert.equal(uuid, '0000ff02-0000-1000-8000-00805f9b34fb');
			return writeChar;
		},
	};
	const server = {
		getPrimaryService: async (uuid) => {
			assert.equal(uuid, EXPECTED_SERVICE_UUIDS[0]);
			return service;
		},
	};
	const device = {
		name: 'M200',
		addEventListener: () => {},
		gatt: {
			connected: false,
			connect: async () => {
				device.gatt.connected = true;
				return server;
			},
			disconnect: () => {
				device.gatt.connected = false;
			},
		},
	};
	return device;
}

test('BleTransport: requestDevice nutzt vollstaendige UUID-Strings', async () => {
	let request;
	const device = createMockDevice();
	await withMockBluetooth(async (options) => {
		request = options;
		return device;
	}, async () => {
		const transport = new BleTransport();
		await transport.connect();
		assert.equal(transport.isConnected(), true);
		assert.equal(transport.useWriteWithResponse, false);
	});

	assert.deepEqual(request, {
		filters: [{ namePrefix: 'M200' }, { namePrefix: 'M250' }, { namePrefix: 'Phomemo' }],
		optionalServices: EXPECTED_SERVICE_UUIDS,
	});
});

test('BleTransport: Bei fehlenden Properties wird writeValue als WebBLE-Fallback genutzt', async () => {
	let writeMethod = null;
	const writeChar = {
		writeValue: async () => {
			writeMethod = 'writeValue';
		},
		writeValueWithoutResponse: async () => {
			writeMethod = 'writeValueWithoutResponse';
		},
	};
	const device = createMockDevice(writeChar);
	await withMockBluetooth(async () => device, async () => {
		const transport = new BleTransport();
		await transport.connect({ showAllDevices: true });
		assert.equal(transport.useWriteWithResponse, true);
		await transport.send(new Uint8Array([0x01]));
		assert.equal(writeMethod, 'writeValue');
	});
});

test('BleTransport: Alle Geraete verwendet ebenfalls vollstaendige UUID-Strings', async () => {
	let request;
	const device = createMockDevice();
	await withMockBluetooth(async (options) => {
		request = options;
		return device;
	}, async () => {
		const transport = new BleTransport();
		await transport.connect({ showAllDevices: true });
		assert.equal(transport.isConnected(), true);
	});

	assert.deepEqual(request, {
		acceptAllDevices: true,
		optionalServices: EXPECTED_SERVICE_UUIDS,
	});
});

test('BleTransport: Namensfilter kommen aus dem ausgewählten Druckermodell', async () => {
	let request;
	const device = createMockDevice();
	await withMockBluetooth(async (options) => {
		request = options;
		return device;
	}, async () => {
		const transport = new BleTransport();
		await transport.connect({ namePrefixes: ['FuturePrinter'] });
	});
	assert.deepEqual(request.filters, [{ namePrefix: 'FuturePrinter' }]);
});

test('describeError: Bluetooth-Fehler ohne message bleiben lesbar', () => {
	const detail = 'requestDevice request payload could not be parsed';
	assert.equal(describeError({ error: detail }), detail);
	assert.equal(describeError('Verbindung abgelehnt'), 'Verbindung abgelehnt');
	assert.equal(describeError({ name: 'TypeError' }), 'TypeError');
	assert.equal(describeError(new Error('kaputt')), 'kaputt');
	assert.equal(describeError(null), 'Unbekannter Fehler');
});

test('isIOSPlatform: erkennt iPhone, iPad und iPadOS im Desktop-Modus', () => {
	assert.equal(isIOSPlatform({ platform: 'iPhone', userAgent: 'Bluefy', maxTouchPoints: 5 }), true);
	assert.equal(isIOSPlatform({ platform: 'iPad', userAgent: 'Safari', maxTouchPoints: 5 }), true);
	assert.equal(isIOSPlatform({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 5 }), true);
	assert.equal(isIOSPlatform({ platform: 'Linux x86_64', userAgent: 'Chrome', maxTouchPoints: 0 }), false);
	assert.equal(isIOSPlatform({ platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 0 }), false);
	assert.equal(isIOSPlatform(null), false);
});
