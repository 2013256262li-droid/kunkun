import { browser } from "$app/environment"
import { get, writable, type Writable } from "svelte/store"

const IS_IN_TAURI =
	typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined

export const ExtensionStatusFilterEnum = {
	All: "all",
	Enabled: "enabled",
	Disabled: "disabled"
} as const

export type ExtensionStatusFilter = (typeof ExtensionStatusFilterEnum)[keyof typeof ExtensionStatusFilterEnum]

export const ExtensionTypeFilterEnum = {
	All: "all",
	Store: "store",
	Dev: "dev"
} as const

export type ExtensionTypeFilter = (typeof ExtensionTypeFilterEnum)[keyof typeof ExtensionTypeFilterEnum]

export type ExtensionFiltersState = {
	searchTerm: string
	statusFilter: ExtensionStatusFilter
	typeFilter: ExtensionTypeFilter
}

export const defaultExtensionFilters: ExtensionFiltersState = {
	searchTerm: "",
	statusFilter: ExtensionStatusFilterEnum.All,
	typeFilter: ExtensionTypeFilterEnum.All
}

interface ExtensionFiltersAPI {
	init: () => Promise<void>
	get: () => ExtensionFiltersState
	setSearchTerm: (searchTerm: string) => void
	setStatusFilter: (statusFilter: ExtensionStatusFilter) => void
	setTypeFilter: (typeFilter: ExtensionTypeFilter) => void
	reset: () => void
	subscribe: Writable<ExtensionFiltersState>["subscribe"]
}

const STORAGE_KEY = "extension-filters"

function saveToLocalStorage(state: ExtensionFiltersState) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
	} catch (e) {
		console.warn("Failed to save filters to localStorage:", e)
	}
}

function loadFromLocalStorage(): ExtensionFiltersState {
	try {
		const saved = localStorage.getItem(STORAGE_KEY)
		if (saved) {
			const parsed = JSON.parse(saved)
			return { ...defaultExtensionFilters, ...parsed }
		}
	} catch (e) {
		console.warn("Failed to load filters from localStorage:", e)
	}
	return { ...defaultExtensionFilters }
}

class MockExtensionFiltersStore implements ExtensionFiltersAPI {
	private store: Writable<ExtensionFiltersState>

	constructor() {
		const initial = browser ? loadFromLocalStorage() : { ...defaultExtensionFilters }
		this.store = writable(initial)
	}

	async init() {
		if (browser) {
			const saved = loadFromLocalStorage()
			this.store.set(saved)
		}
	}

	subscribe(run: (value: ExtensionFiltersState) => void, invalidate?: (value?: ExtensionFiltersState) => void) {
		return this.store.subscribe(run, invalidate)
	}

	get() {
		return get(this.store)
	}

	setSearchTerm(searchTerm: string) {
		this.store.update((filters) => {
			const updated = { ...filters, searchTerm }
			saveToLocalStorage(updated)
			return updated
		})
	}

	setStatusFilter(statusFilter: ExtensionStatusFilter) {
		this.store.update((filters) => {
			const updated = { ...filters, statusFilter }
			saveToLocalStorage(updated)
			return updated
		})
	}

	setTypeFilter(typeFilter: ExtensionTypeFilter) {
		this.store.update((filters) => {
			const updated = { ...filters, typeFilter }
			saveToLocalStorage(updated)
			return updated
		})
	}

	reset() {
		this.store.set({ ...defaultExtensionFilters })
		saveToLocalStorage({ ...defaultExtensionFilters })
	}
}

class RealExtensionFiltersStore implements ExtensionFiltersAPI {
	private store: any

	constructor() {
		this.store = null
	}

	private async ensureStore() {
		if (!this.store) {
			const { Store } = await import("@tauri-store/svelte")
			this.store = new Store(STORAGE_KEY, defaultExtensionFilters, {
				saveOnChange: true
			})
		}
		return this.store
	}

	async init() {
		const store = await this.ensureStore()
		await store.start()
	}

	subscribe(run: (value: ExtensionFiltersState) => void, invalidate?: (value?: ExtensionFiltersState) => void) {
		if (!this.store) {
			const unsubscribe = writable(defaultExtensionFilters).subscribe(run, invalidate)
			this.ensureStore().then((s) => {
				unsubscribe()
				s.subscribe(run, invalidate)
			})
			return unsubscribe
		}
		return this.store.subscribe(run, invalidate)
	}

	get() {
		if (!this.store) return { ...defaultExtensionFilters }
		return get(this.store)
	}

	async setSearchTerm(searchTerm: string) {
		const store = await this.ensureStore()
		store.update((filters: ExtensionFiltersState) => ({ ...filters, searchTerm }))
	}

	async setStatusFilter(statusFilter: ExtensionStatusFilter) {
		const store = await this.ensureStore()
		store.update((filters: ExtensionFiltersState) => ({ ...filters, statusFilter }))
	}

	async setTypeFilter(typeFilter: ExtensionTypeFilter) {
		const store = await this.ensureStore()
		store.update((filters: ExtensionFiltersState) => ({ ...filters, typeFilter }))
	}

	async reset() {
		const store = await this.ensureStore()
		store.set({ ...defaultExtensionFilters })
	}
}

function createExtensionFiltersStore(): ExtensionFiltersAPI {
	if (IS_IN_TAURI) {
		return new RealExtensionFiltersStore()
	}
	return new MockExtensionFiltersStore()
}

export const extensionFilters = createExtensionFiltersStore()
