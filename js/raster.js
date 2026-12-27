// Reine Raster-Funktionen ohne Browser-Abhaengigkeiten (in Node testbar).
// Der M200 druckt mit 203 DPI = 8 Punkten pro mm, 1 Bit pro Punkt, 1 = schwarz.

export const DOTS_PER_MM = 8;

export function rgbaToGrayscale(rgba, width, height) {
	const gray = new Uint8Array(width * height);
	for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
		const r = rgba[p];
		const g = rgba[p + 1];
		const b = rgba[p + 2];
		const a = rgba[p + 3] / 255;
		// Transparenz als Papierweiss behandeln
		const lum = 0.299 * r + 0.587 * g + 0.114 * b;
		gray[i] = Math.round(255 - (255 - lum) * a);
	}
	return gray;
}

export function thresholdGray(gray, threshold = 128) {
	const bits = new Uint8Array(gray.length);
	for (let i = 0; i < gray.length; i++) {
		bits[i] = gray[i] < threshold ? 1 : 0;
	}
	return bits;
}

export function floydSteinbergGray(gray, width, height) {
	const work = new Float32Array(gray);
	const bits = new Uint8Array(width * height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			const old = work[i];
			const bit = old < 128 ? 1 : 0;
			bits[i] = bit;
			const err = old - (bit === 1 ? 0 : 255);
			if (x + 1 < width) work[i + 1] += (err * 7) / 16;
			if (y + 1 < height) {
				if (x > 0) work[i + width - 1] += (err * 3) / 16;
				work[i + width] += (err * 5) / 16;
				if (x + 1 < width) work[i + width + 1] += err / 16;
			}
		}
	}
	return bits;
}

// Packt 0/1-Bits zeilenweise, MSB zuerst, Zeilen auf Byte-Grenzen aufgefuellt.
export function packBits(bits, width, height) {
	const widthBytes = Math.ceil(width / 8);
	const data = new Uint8Array(widthBytes * height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (bits[y * width + x]) {
				data[y * widthBytes + (x >> 3)] |= 1 << (7 - (x & 7));
			}
		}
	}
	return { data, widthBytes, heightLines: height };
}

// Fuellt Zeilen links/rechts mit Nullen auf die Druckkopfbreite auf (Zentrierung).
export function alignRasterCenter(raster, targetWidthBytes) {
	const { data, widthBytes, heightLines } = raster;
	if (widthBytes >= targetWidthBytes) return raster;
	const left = Math.floor((targetWidthBytes - widthBytes) / 2);
	const out = new Uint8Array(targetWidthBytes * heightLines);
	for (let y = 0; y < heightLines; y++) {
		out.set(data.subarray(y * widthBytes, (y + 1) * widthBytes), y * targetWidthBytes + left);
	}
	return { data: out, widthBytes: targetWidthBytes, heightLines };
}
