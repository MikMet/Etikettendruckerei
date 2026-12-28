export class FakeEventTarget {
	constructor() {
		this.listeners = new Map();
	}

	addEventListener(type, listener) {
		const listeners = this.listeners.get(type) ?? [];
		listeners.push(listener);
		this.listeners.set(type, listeners);
	}

	dispatch(type, init = {}) {
		const event = {
			type,
			target: this,
			currentTarget: this,
			defaultPrevented: false,
			preventDefault() { this.defaultPrevented = true; },
			...init,
		};
		for (const listener of this.listeners.get(type) ?? []) listener(event);
		return event;
	}
}

export class FakeElement extends FakeEventTarget {
	constructor(tagName = 'div') {
		super();
		this.tagName = tagName.toUpperCase();
		this.children = [];
		this.parentNode = null;
		this.dataset = {};
		this.attributes = new Map();
		this.hidden = false;
		this.value = '';
		this.selectionStart = 0;
		this.selectionEnd = 0;
		this.checked = false;
		this.disabled = false;
		this.textContent = '';
		this.className = '';
		this.clientWidth = 0;
		this.focused = false;
		const classes = new Set();
		this.classList = {
			toggle: (name, force) => {
				if (force) classes.add(name);
				else classes.delete(name);
			},
			contains: (name) => classes.has(name),
		};
	}

	appendChild(child) {
		child.parentNode = this;
		this.children.push(child);
		return child;
	}

	append(...children) {
		for (const child of children) this.appendChild(child);
	}

	replaceChildren(...children) {
		for (const child of this.children) child.parentNode = null;
		this.children = [];
		this.append(...children);
	}

	setAttribute(name, value) {
		this.attributes.set(name, String(value));
	}

	getAttribute(name) {
		return this.attributes.get(name) ?? null;
	}

	removeAttribute(name) {
		this.attributes.delete(name);
	}

	matches(selector) {
		const dataMatch = selector.match(/^\[data-([a-z-]+)\]$/);
		if (dataMatch) {
			const key = dataMatch[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
			return Object.hasOwn(this.dataset, key);
		}
		return this.tagName === selector.toUpperCase();
	}

	querySelectorAll(selector) {
		const matches = [];
		for (const child of this.children) {
			if (child.matches(selector)) matches.push(child);
			matches.push(...child.querySelectorAll(selector));
		}
		return matches;
	}

	querySelector(selector) {
		return this.querySelectorAll(selector)[0] ?? null;
	}

	contains(target) {
		return target === this || this.children.some((child) => child.contains(target));
	}

	focus() {
		this.focused = true;
	}

	setSelectionRange(start, end) {
		this.selectionStart = start;
		this.selectionEnd = end;
	}

	scrollIntoView() {}

	getContext() {
		return this.context ?? null;
	}
}

export class FakeDocument extends FakeEventTarget {
	constructor() {
		super();
		this.elements = new Map();
		this.queries = new Map();
		this.queryAll = new Map();
		this.title = '';
	}

	register(id, element = new FakeElement()) {
		element.id = id;
		this.elements.set(id, element);
		return element;
	}

	getElementById(id) {
		return this.elements.get(id) ?? null;
	}

	createElement(tagName) {
		return new FakeElement(tagName);
	}

	setQuery(selector, value) {
		this.queries.set(selector, value);
	}

	setQueryAll(selector, value) {
		this.queryAll.set(selector, value);
	}

	resolve(value) {
		return typeof value === 'function' ? value() : value;
	}

	querySelector(selector) {
		return this.resolve(this.queries.get(selector)) ?? null;
	}

	querySelectorAll(selector) {
		return this.resolve(this.queryAll.get(selector)) ?? [];
	}
}

export class FakeWindow extends FakeEventTarget {
	constructor() {
		super();
		this.location = { hash: '' };
		this.history = {
			pushState: (state, title, hash) => { this.location.hash = hash; },
			replaceState: (state, title, hash) => { this.location.hash = hash; },
		};
	}

	scrollTo() {}

	dispatchEvent(event) {
		this.dispatch(event.type, event);
		return true;
	}
}

export function createLocalStorage(initial = {}) {
	const values = new Map(Object.entries(initial).map(([key, value]) => [
		key,
		typeof value === 'string' ? value : JSON.stringify(value),
	]));
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
		removeItem: (key) => values.delete(key),
		clear: () => values.clear(),
	};
}

export function installGlobals(values) {
	const originals = new Map(Object.keys(values).map((name) => [
		name,
		Object.getOwnPropertyDescriptor(globalThis, name),
	]));
	for (const [name, value] of Object.entries(values)) {
		Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
	}
	return () => {
		for (const [name, descriptor] of originals) {
			if (descriptor) Object.defineProperty(globalThis, name, descriptor);
			else delete globalThis[name];
		}
	};
}
