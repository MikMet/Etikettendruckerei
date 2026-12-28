import { getPrinterModel } from './printers.js';

// Druckansteuerung Phomemo M200 (M200-Familie) ueber Web Bluetooth.
//
// Protokoll-Referenzen (reverse engineered, siehe THIRD_PARTY_LICENSES.txt):
// - phomymo (MIT), src/core/printers/protocols.ts: createMSeriesDriver
// - vivier/phomemo-tools, DatePip (FF00/FF02, 128-Byte-Chunks, 20 ms)
//
// Druckjob M200 (BLE):
//   ESC @                      Initialisieren
//   ESC N 0x04 n               Dichte (M110-Familie, n = round(5 + d*1.25))
//   ESC 7 7 heat 2             Heizzeiten
//   GS | d                     Dichte (1..8)
//   GS v 0 ...                 Rasterbild (1 Bit/Punkt, 1 = schwarz)
//   optional ESC J n           Vorschub in Punkten

export const M200 = getPrinterModel('phomemo-m200');

const HEAT_TIMES = [40, 60, 80, 100, 120, 140, 160, 200];

export function clampDensity(density) {
	return Math.max(M200.minDensity, Math.min(M200.maxDensity, Math.round(density)));
}

export function densityToEscN(density) {
	return Math.round(5 + clampDensity(density) * 1.25);
}

export function densityToHeatTime(density) {
	return HEAT_TIMES[clampDensity(density) - 1];
}

export function chunkBytes(data, size) {
	const chunks = [];
	for (let i = 0; i < data.length; i += size) {
		chunks.push(data.slice(i, Math.min(i + size, data.length)));
	}
	return chunks;
}

// Erzeugt die Byte-Segmente eines Druckjobs. Jedes Segment:
// { data, delayBeforeMs, delayAfterMs, progress? }
export function buildM200Job(raster, options = {}) {
	const density = clampDensity(options.density ?? M200.defaultDensity);
	const feedDots = Math.max(0, Math.min(255, Math.round(options.feedDots ?? 0)));
	const { data, widthBytes, heightLines } = raster;

	const segments = [
		{ data: new Uint8Array([0x1b, 0x40]), delayAfterMs: 100 },
		{ data: new Uint8Array([0x1b, 0x4e, 0x04, densityToEscN(density)]), delayAfterMs: 30 },
		{ data: new Uint8Array([0x1b, 0x37, 0x07, densityToHeatTime(density), 0x02]), delayAfterMs: 30 },
		{ data: new Uint8Array([0x1d, 0x7c, density]), delayAfterMs: 50 },
		{
			data: new Uint8Array([
				0x1d, 0x76, 0x30, 0x00,
				widthBytes & 0xff, (widthBytes >> 8) & 0xff,
				heightLines & 0xff, (heightLines >> 8) & 0xff,
			]),
		},
	];

	for (const chunk of chunkBytes(data, 128)) {
		segments.push({ data: chunk, delayAfterMs: 20, progress: true });
	}

	if (feedDots > 0) {
		segments.push({ data: new Uint8Array(), delayBeforeMs: 300 });
		segments.push({ data: new Uint8Array([0x1b, 0x4a, feedDots]), delayAfterMs: 500 });
	}
	return segments;
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// sendJob erwartet ein Transport-Objekt mit send(Uint8Array) -> Promise.
export async function sendJob(transport, segments, onProgress, sleep = defaultSleep) {
	const total = segments.filter((s) => s.progress).length;
	let done = 0;
	for (const segment of segments) {
		if (segment.delayBeforeMs) await sleep(segment.delayBeforeMs);
		if (segment.data.length > 0) await transport.send(segment.data);
		if (segment.delayAfterMs) await sleep(segment.delayAfterMs);
		if (segment.progress) {
			done++;
			onProgress?.(Math.round((done / total) * 100));
		}
	}
}

export function isIOSPlatform(navigatorObject = globalThis.navigator) {
	if (!navigatorObject) return false;
	const platform = navigatorObject.platform ?? '';
	const userAgent = navigatorObject.userAgent ?? '';
	return /iPhone|iPad|iPod/.test(platform)
		|| /iPhone|iPad|iPod/.test(userAgent)
		|| (platform === 'MacIntel' && (navigatorObject.maxTouchPoints ?? 0) > 1);
}

export function describeError(error) {
	if (error == null) return 'Unbekannter Fehler';
	if (typeof error === 'string') return error;

	const name = typeof error.name === 'string' ? error.name : '';
	const message = typeof error.message === 'string' ? error.message : '';
	if (message) return name && name !== 'Error' ? `${name}: ${message}` : message;
	if (typeof error.error === 'string' && error.error) return error.error;
	if (name) return name;

	try {
		const serialized = JSON.stringify(error);
		if (serialized && serialized !== '{}') return serialized;
	} catch {
		// Manche Browser-Fehlerobjekte lassen sich nicht serialisieren.
	}
	return String(error);
}

// Bluefy/WebBLE auf iOS akzeptiert in requestDevice keine numerischen
// 16-Bit-UUIDs. Die vollstaendige String-Form funktioniert auch in Chrome.
const SERVICE_UUIDS = [
	'0000ff00-0000-1000-8000-00805f9b34fb',
	'0000ffe0-0000-1000-8000-00805f9b34fb',
	'0000ae30-0000-1000-8000-00805f9b34fb',
	'49535343-fe7d-4ae5-8fa9-9fafd205e455',
];
const WRITE_CHAR_UUID = '0000ff02-0000-1000-8000-00805f9b34fb';

export class BleTransport {
	constructor() {
		this.device = null;
		this.writeChar = null;
		this.useWriteWithResponse = false;
		this.onDisconnect = null;
	}

	static isAvailable() {
		return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
	}

	isConnected() {
		return Boolean(this.device?.gatt?.connected && this.writeChar);
	}

	getDeviceName() {
		return this.device?.name ?? '';
	}

	async connect({ showAllDevices = false, namePrefixes = ['M200', 'M250', 'Phomemo'] } = {}) {
		if (!BleTransport.isAvailable()) {
			throw new Error('Web Bluetooth wird von diesem Browser nicht unterstützt. Bitte Chrome oder Edge verwenden.');
		}
		if (this.isConnected()) return;

		const options = showAllDevices
			? { acceptAllDevices: true, optionalServices: SERVICE_UUIDS }
			: {
					filters: namePrefixes.map((namePrefix) => ({ namePrefix })),
					optionalServices: SERVICE_UUIDS,
				};
		this.device = await navigator.bluetooth.requestDevice(options);
		this.device.addEventListener('gattserverdisconnected', () => {
			this.writeChar = null;
			this.onDisconnect?.();
		});

		const server = await this.device.gatt.connect();
		let service = null;
		let lastError = null;
		for (const uuid of SERVICE_UUIDS) {
			try {
				service = await server.getPrimaryService(uuid);
				break;
			} catch (error) {
				lastError = error;
			}
		}
		if (!service) {
			const detail = lastError ? `: ${describeError(lastError)}` : '';
			throw new Error(`Kein passender Bluetooth-Druckdienst gefunden${detail}`);
		}
		this.writeChar = await service.getCharacteristic(WRITE_CHAR_UUID);
		const properties = this.writeChar.properties;
		this.useWriteWithResponse = properties
			? Boolean(!properties.writeWithoutResponse && properties.write)
			: true;
	}

	async send(data) {
		if (!this.isConnected()) throw new Error('Drucker ist nicht verbunden');
		const buffer = new Uint8Array(data).buffer;
		if (this.useWriteWithResponse) {
			await this.writeChar.writeValue(buffer);
			return;
		}
		try {
			await this.writeChar.writeValueWithoutResponse(buffer);
		} catch {
			this.useWriteWithResponse = true;
			await this.writeChar.writeValue(buffer);
		}
	}

	disconnect() {
		if (this.device?.gatt?.connected) this.device.gatt.disconnect();
		this.device = null;
		this.writeChar = null;
	}
}
