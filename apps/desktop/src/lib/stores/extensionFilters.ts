import { Store } from "@tauri-store/svelte"
import { get, writable } from "svelte/store"
import * as v from "valibot"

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

const ExtensionFiltersSchema = v.object({
	searchTerm: v.optional(v.string(), ""),
	statusFilter: v.optional(
		v.picklist(Object.values(ExtensionStatusFilterEnum)),
		ExtensionStatusFilterEnum.All
	),
	typeFilter: v.optional(
		v.picklist(Object.values(ExtensionTypeFilterEnum)),
		ExtensionTypeFilterEnum.All
	)
})

export type ExtensionFiltersState = v.InferOutput<typeof ExtensionFiltersSchema>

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
}

class ExtensionFiltersStore extends Store<ExtensionFiltersState> implements ExtensionFiltersAPI {
	constructor() {
		super("extension-filters", defaultExtensionFilters, {
			saveOnChange: true
		})
	}

	async init() {
		await this.start()
	}

	get() {
		return get(this)
	}

	setSearchTerm(searchTerm: string) {
		this.update((filters) => ({ ...filters, searchTerm }))
	}

	setStatusFilter(statusFilter: ExtensionStatusFilter) {
		this.update((filters) => ({ ...filters, statusFilter }))
	}

	setTypeFilter(typeFilter: ExtensionTypeFilter) {
		this.update((filters) => ({ ...filters, typeFilter }))
	}

	reset() {
		this.set(defaultExtensionFilters)
	}
}

export const extensionFilters = new ExtensionFiltersStore()
