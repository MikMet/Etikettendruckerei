// Service Worker: vollständiger Offline-Betrieb nach dem ersten Laden.
// Es werden ausschliesslich eigene, lokale Dateien aus dem Cache ausgeliefert.

const CACHE = 'etikettendruckerei-v11';
const ASSETS = [
	'.',
	'index.html',
	'css/style.css',
	'js/app.js',
	'js/label.js',
	'js/label-catalog.js',
	'js/geometry.js',
	'js/render.js',
	'js/raster.js',
	'js/printer.js',
	'js/printers.js',
	'js/storage.js',
	'js/ui.js',
	'js/vendor/qrcode.js',
	'js/vendor/JsBarcode.all.min.js',
	'manifest.webmanifest',
	'icons/logo.png',
	'icons/icon.svg',
	'icons/brand-192.png',
	'icons/brand-512.png',
];

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
	);
	self.clients.claim();
});

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
	event.respondWith(
		caches.match(event.request, { ignoreSearch: true }).then((cached) => {
			if (cached) return cached;
			return fetch(event.request).then((response) => {
				const copy = response.clone();
				caches.open(CACHE).then((cache) => cache.put(event.request, copy));
				return response;
			});
		}),
	);
});
