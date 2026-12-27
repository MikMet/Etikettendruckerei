export function normalizeDegrees(degrees) {
	if (!Number.isFinite(degrees)) return 0;
	return ((degrees % 360) + 360) % 360;
}

export function rotatePoint(x, y, centerX, centerY, degrees) {
	const radians = (degrees * Math.PI) / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	const dx = x - centerX;
	const dy = y - centerY;
	return {
		x: centerX + dx * cos - dy * sin,
		y: centerY + dx * sin + dy * cos,
	};
}

export function elementCenter(element) {
	return {
		x: element.x + element.w / 2,
		y: element.y + element.h / 2,
	};
}

export function elementCorners(element, scale = 1) {
	const centerX = (element.x + element.w / 2) * scale;
	const centerY = (element.y + element.h / 2) * scale;
	const rotation = element.rotation ?? 0;
	return {
		nw: rotatePoint(element.x * scale, element.y * scale, centerX, centerY, rotation),
		ne: rotatePoint((element.x + element.w) * scale, element.y * scale, centerX, centerY, rotation),
		se: rotatePoint((element.x + element.w) * scale, (element.y + element.h) * scale, centerX, centerY, rotation),
		sw: rotatePoint(element.x * scale, (element.y + element.h) * scale, centerX, centerY, rotation),
	};
}

export function handlePositions(element, scale = 1, { rotationOffset = 24, bounds = null, margin = 12 } = {}) {
	const corners = elementCorners(element, scale);
	const centerX = (element.x + element.w / 2) * scale;
	const centerY = (element.y + element.h / 2) * scale;
	const rotation = element.rotation ?? 0;
	const topMid = rotatePoint((element.x + element.w / 2) * scale, element.y * scale, centerX, centerY, rotation);
	const radians = (rotation * Math.PI) / 180;
	const rotate = {
		x: topMid.x + Math.sin(radians) * rotationOffset,
		y: topMid.y - Math.cos(radians) * rotationOffset,
	};
	if (bounds) {
		rotate.x = Math.max(margin, Math.min(rotate.x, bounds.width - margin));
		rotate.y = Math.max(margin, Math.min(rotate.y, bounds.height - margin));
	}
	return { ...corners, topMid, rotate };
}

export function handleAt(element, point, scale = 1, radius = 14, options = {}) {
	const positions = handlePositions(element, scale, options);
	for (const name of ['rotate', 'nw', 'ne', 'se', 'sw']) {
		if (Math.hypot(point.x - positions[name].x, point.y - positions[name].y) <= radius) return name;
	}
	return null;
}

export function hitTestElement(element, point) {
	const center = elementCenter(element);
	const local = rotatePoint(point.x, point.y, center.x, center.y, -(element.rotation ?? 0));
	return local.x >= element.x && local.x <= element.x + element.w && local.y >= element.y && local.y <= element.y + element.h;
}
