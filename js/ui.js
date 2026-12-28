const VIEW_IDS = new Set(['editor', 'print', 'templates']);
const VIEW_TITLES = {
	editor: 'Gestalten',
	print: 'Drucken',
	templates: 'Vorlagen',
};

let currentView = null;

export function isViewId(value) {
	return VIEW_IDS.has(value);
}

function viewFromHash() {
	const value = window.location.hash.slice(1);
	return isViewId(value) ? value : 'editor';
}

export function showView(view, { updateHistory = true } = {}) {
	const nextView = isViewId(view) ? view : 'editor';
	const changed = currentView !== nextView;

	document.querySelectorAll('[data-view]').forEach((section) => {
		section.hidden = section.dataset.view !== nextView;
	});
	document.querySelectorAll('[data-view-target]').forEach((button) => {
		const active = button.dataset.viewTarget === nextView;
		button.classList.toggle('is-active', active);
		if (active) button.setAttribute('aria-current', 'page');
		else button.removeAttribute('aria-current');
	});

	currentView = nextView;
	document.title = nextView === 'editor'
		? 'Etikettendruckerei'
		: `${VIEW_TITLES[nextView]} · Etikettendruckerei`;

	if (updateHistory && window.location.hash !== `#${nextView}`) {
		try {
			window.history.pushState(null, '', `#${nextView}`);
		} catch {
			window.location.hash = nextView;
		}
	}

	if (changed) {
		window.scrollTo(0, 0);
		window.dispatchEvent(new CustomEvent('app:viewchange', { detail: { view: nextView } }));
	}
	return nextView;
}

export function initUI() {
	document.querySelectorAll('[data-view-target]').forEach((button) => {
		button.addEventListener('click', () => {
			showView(button.dataset.viewTarget);
			document.getElementById('mainContent')?.focus({ preventScroll: true });
		});
	});

	const syncFromLocation = () => showView(viewFromHash(), { updateHistory: false });
	window.addEventListener('popstate', syncFromLocation);
	window.addEventListener('hashchange', syncFromLocation);

	if (!window.location.hash) {
		try {
			window.history.replaceState(null, '', '#editor');
		} catch {
			// Die Navigation funktioniert auch ohne History-API.
		}
	}
	showView(viewFromHash(), { updateHistory: false });
}
