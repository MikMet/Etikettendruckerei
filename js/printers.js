export const PRINTER_MODELS = [
	{
		id: 'phomemo-m200',
		name: 'Phomemo M200',
		jobType: 'm200',
		maxWidthMm: 75,
		widthBytes: 76,
		dotsPerMm: 8,
		minDensity: 1,
		maxDensity: 8,
		defaultDensity: 6,
		bluetoothNamePrefixes: ['M200', 'M250', 'Phomemo'],
		defaultSettings: {
			density: 6,
			feedEnabled: true,
			feedMm: 5,
			copies: 1,
			showAllDevices: false,
		},
	},
];

export const DEFAULT_PRINTER_ID = PRINTER_MODELS[0].id;

export function findPrinterModel(id) {
	return PRINTER_MODELS.find((model) => model.id === id) ?? null;
}

export function getPrinterModel(id) {
	return findPrinterModel(id) ?? PRINTER_MODELS[0];
}
