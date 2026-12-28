export const CUSTOM_LABEL_MANUFACTURER_ID = 'custom';
export const DEFAULT_LABEL_MANUFACTURER_ID = 'phomemo';
export const DEFAULT_LABEL_FORMAT_ID = 'phomemo-40x30';

export const LABEL_MANUFACTURERS = [
	{
		id: 'phomemo',
		name: 'Phomemo',
		sourceUrl: 'https://phomemo.com/collections/labels-for-m200-m220-m221',
		bundleSourceUrl: 'https://phomemo.com/products/m200-thermal-label-printer-bundle',
		formats: [
			{ id: 'phomemo-20x20-round', widthMm: 20, heightMm: 20, shape: 'round', gapMm: 2 },
			{ id: 'phomemo-40x30', widthMm: 40, heightMm: 30, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-40x40-round', widthMm: 40, heightMm: 40, shape: 'round', gapMm: 2 },
			{ id: 'phomemo-40x60', widthMm: 40, heightMm: 60, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-50x30', widthMm: 50, heightMm: 30, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-50x50-round', widthMm: 50, heightMm: 50, shape: 'round', gapMm: 2 },
			{ id: 'phomemo-50x80', widthMm: 50, heightMm: 80, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-60x40', widthMm: 60, heightMm: 40, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-60x80', widthMm: 60, heightMm: 80, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-70x40', widthMm: 70, heightMm: 40, shape: 'rectangle', gapMm: 2 },
			{ id: 'phomemo-70x80', widthMm: 70, heightMm: 80, shape: 'rectangle', gapMm: 2 },
		],
	},
];

export function getLabelManufacturer(manufacturerId) {
	return LABEL_MANUFACTURERS.find((manufacturer) => manufacturer.id === manufacturerId) ?? null;
}

export function findLabelFormat(formatId) {
	for (const manufacturer of LABEL_MANUFACTURERS) {
		const format = manufacturer.formats.find((item) => item.id === formatId);
		if (format) return { ...format, manufacturerId: manufacturer.id };
	}
	return null;
}

export function labelShapeName(shape) {
	return shape === 'round' ? 'Rund' : 'Rechteck';
}
