<script lang="ts">
	import * as m from "@/paraglide/messages"
	import {
		appConfig,
		devStoreExts,
		extensions,
		extensionFilters,
		ExtensionStatusFilterEnum,
		ExtensionTypeFilterEnum,
		installedStoreExts,
		type ExtensionStatusFilter,
		type ExtensionTypeFilter
	} from "@/stores"
	import type { ExtPackageJsonExtra, KunkunExtManifest } from "@kksh/api/models"
	import * as extAPI from "@kksh/extension"
	import { Badge, Button, Input, Select, Switch, Table } from "@kksh/svelte5"
	import { PermissionInspector } from "@kksh/ui/extension"
	import { cn } from "@kksh/ui/utils"
	import { error as logError } from "@tauri-apps/plugin-log"
	import {
		AlertCircleIcon,
		CheckCircleIcon,
		Loader2Icon,
		PackageIcon,
		RefreshCwIcon,
		SearchIcon,
		TrashIcon,
		XIcon,
		XCircleIcon
	} from "lucide-svelte"
	import { onMount, tick } from "svelte"
	import { toast } from "svelte-sonner"
	import { derived, get, writable, type Writable } from "svelte/store"

	const IS_IN_TAURI =
		typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined

	function createMockExtension(
		id: string,
		name: string,
		version: string,
		isDev: boolean,
		enabled: boolean,
		hasPermissions: boolean = true
	): ExtPackageJsonExtra {
		const identifier = isDev ? `dev.${id}` : `com.kunkun.${id}`
		return {
			name: identifier,
			version,
			license: "MIT",
			kunkun: {
				name,
				shortDescription: `A ${isDev ? "development" : "store"} extension for Kunkun`,
				longDescription: `This is a ${isDev ? "development" : "store"} extension that provides various features.`,
				identifier,
				icon: {
					type: "emoji",
					value: isDev ? "🔧" : "📦"
				},
				permissions: hasPermissions
					? [
							{ name: "clipboard-all" },
							{ name: "fs-read", scope: { type: "user-downloads" } }
						]
					: [],
				demoImages: [],
				customUiCmds: [
					{
						main: "index.html",
						dist: "dist",
						devMain: "http://localhost:5173/",
						name: `${name} Main Command`,
						description: `Main command for ${name}`,
						cmds: [{ type: "text", value: id }]
					}
				]
			} as KunkunExtManifest,
			extPath: isDev ? `/home/user/dev/${id}` : `/home/user/.kunkun/extensions/${identifier}`,
			extFolderName: id,
			enabled
		} as ExtPackageJsonExtra
	}

	const mockExtensions: ExtPackageJsonExtra[] = [
		createMockExtension("clipboard-manager", "Clipboard Manager", "1.2.0", false, true),
		createMockExtension("color-picker", "Color Picker", "2.0.1", false, true),
		createMockExtension("file-converter", "File Converter", "1.5.0", false, false),
		createMockExtension("weather", "Weather Widget", "3.1.0", false, true),
		createMockExtension("my-plugin", "My Plugin", "0.1.0", true, true),
		createMockExtension("test-extension", "Test Extension", "0.0.1", true, false)
	]

	let mockExtensionsStore: Writable<ExtPackageJsonExtra[]> | null = null

	function getMockExtensionsStore() {
		if (!mockExtensionsStore) {
			mockExtensionsStore = writable(mockExtensions.map((e) => ({ ...e })))
		}
		return mockExtensionsStore
	}

	const mockInstalledStoreExts = derived(getMockExtensionsStore(), ($exts) =>
		$exts.filter((e) => !e.kunkun.identifier.startsWith("dev."))
	)

	const mockDevStoreExts = derived(getMockExtensionsStore(), ($exts) =>
		$exts.filter((e) => e.kunkun.identifier.startsWith("dev."))
	)

	const effectiveInstalledStoreExts = IS_IN_TAURI ? installedStoreExts : mockInstalledStoreExts
	const effectiveDevStoreExts = IS_IN_TAURI ? devStoreExts : mockDevStoreExts

	let uninstalling = $state<string | null>(null)
	let toggling = $state<string | null>(null)
	let loading = $state(true)
	let loadError = $state<string | null>(null)
	let selectedExt = $state<ExtPackageJsonExtra | null>(null)
	let filtersInitialized = $state(false)
	let lastAction = $state<{ type: string; extName: string } | null>(null)

	let searchInput = $state("")

	const statusFilterOptions = [
		{ value: ExtensionStatusFilterEnum.All, label: "All", icon: PackageIcon },
		{ value: ExtensionStatusFilterEnum.Enabled, label: "Enabled", icon: CheckCircleIcon },
		{ value: ExtensionStatusFilterEnum.Disabled, label: "Disabled", icon: XCircleIcon }
	]

	const typeFilterOptions = [
		{ value: ExtensionTypeFilterEnum.All, label: "All Types" },
		{ value: ExtensionTypeFilterEnum.Store, label: "Store Extensions" },
		{ value: ExtensionTypeFilterEnum.Dev, label: "Dev Extensions" }
	]

	onMount(async () => {
		try {
			await extensionFilters.init()
			filtersInitialized = true
			searchInput = $extensionFilters.searchTerm
			await tick()
			loading = false
		} catch (err) {
			loadError = err instanceof Error ? err.message : "Failed to initialize"
			loading = false
		}
	})

	$effect(() => {
		if (filtersInitialized) {
			extensionFilters.setSearchTerm(searchInput)
		}
	})

	const allExtensions = derived(
		[effectiveInstalledStoreExts, effectiveDevStoreExts],
		([$installed, $dev]) => {
			return [...$installed, ...$dev]
		}
	)

	const filteredExtensions = derived(
		[allExtensions, extensionFilters],
		([$exts, $filters]) => {
			let result = [...$exts]

			if ($filters.typeFilter === ExtensionTypeFilterEnum.Store) {
				result = result.filter((ext) => !ext.kunkun.identifier.startsWith("dev."))
			} else if ($filters.typeFilter === ExtensionTypeFilterEnum.Dev) {
				result = result.filter((ext) => ext.kunkun.identifier.startsWith("dev."))
			}

			if ($filters.statusFilter === ExtensionStatusFilterEnum.Enabled) {
				result = result.filter((ext) => ext.enabled ?? true)
			} else if ($filters.statusFilter === ExtensionStatusFilterEnum.Disabled) {
				result = result.filter((ext) => !(ext.enabled ?? true))
			}

			if ($filters.searchTerm) {
				const searchLower = $filters.searchTerm.toLowerCase()
				result = result.filter(
					(ext) =>
						ext.kunkun.name.toLowerCase().includes(searchLower) ||
						ext.kunkun.identifier.toLowerCase().includes(searchLower) ||
						ext.kunkun.shortDescription?.toLowerCase().includes(searchLower)
				)
			}

			return result
		}
	)

	function getExtType(ext: ExtPackageJsonExtra): "Dev Extension" | "Extension" {
		if (ext.kunkun.identifier.startsWith("dev.")) {
			return "Dev Extension"
		}
		return "Extension"
	}

	function getActiveFilterLabel() {
		const parts = []
		if ($extensionFilters.statusFilter !== ExtensionStatusFilterEnum.All) {
			parts.push(
				statusFilterOptions.find((o) => o.value === $extensionFilters.statusFilter)?.label ?? ""
			)
		}
		if ($extensionFilters.typeFilter !== ExtensionTypeFilterEnum.All) {
			parts.push(
				typeFilterOptions.find((o) => o.value === $extensionFilters.typeFilter)?.label ?? ""
			)
		}
		if ($extensionFilters.searchTerm) {
			parts.push(`"${$extensionFilters.searchTerm}"`)
		}
		return parts.join(", ") || "None"
	}

	async function onToggle(ext: ExtPackageJsonExtra) {
		const identifier = ext.kunkun.identifier
		toggling = identifier
		const wasEnabled = ext.enabled ?? true
		const extName = ext.kunkun.name

		try {
			if (IS_IN_TAURI) {
				await extensions.toggleExtension(identifier)
			} else {
				const store = getMockExtensionsStore()
				store.update((exts) =>
					exts.map((e) =>
						e.kunkun.identifier === identifier ? { ...e, enabled: !wasEnabled } : e
					)
				)
				if (selectedExt?.kunkun.identifier === identifier) {
					selectedExt = { ...selectedExt, enabled: !wasEnabled }
				}
			}
			lastAction = {
				type: wasEnabled ? "disabled" : "enabled",
				extName
			}

			const actionText = wasEnabled ? "disabled" : "enabled"
			const commandText = wasEnabled
				? "Its commands are now hidden from search."
				: "Its commands are now available in search."

			toast.success(`${extName} ${actionText}`, {
				description: commandText,
				duration: 4000
			})

			setTimeout(() => {
				lastAction = null
			}, 3000)
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unknown error"
			toast.error("Failed to toggle extension", { description: msg })
			if (IS_IN_TAURI) {
				logError(`Fail to toggle extension (${identifier}): ${err}`)
			}
		} finally {
			toggling = null
		}
	}

	async function onUninstall(ext: ExtPackageJsonExtra) {
		const identifier = ext.kunkun.identifier
		uninstalling = identifier
		const extName = ext.kunkun.name

		try {
			if (IS_IN_TAURI) {
				const extContainerPath = get(appConfig).extensionsInstallDir
				const isDev = extContainerPath && extAPI.isExtPathInDev(extContainerPath, ext.extPath)
				const uninstallFunc = isDev
					? extensions.uninstallDevExtensionByIdentifier
					: extensions.uninstallStoreExtensionByIdentifier
				await uninstallFunc(identifier)
			} else {
				const store = getMockExtensionsStore()
				store.update((exts) => exts.filter((e) => e.kunkun.identifier !== identifier))
			}

			toast.success(`${extName} Uninstalled`, {
				description: "Extension has been removed from your system."
			})
			if (selectedExt?.kunkun.identifier === identifier) {
				selectedExt = null
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unknown error"
			toast.error("Fail to uninstall extension", { description: msg })
			if (IS_IN_TAURI) {
				logError(`Fail to uninstall store extension (${identifier}): ${err}`)
			}
		} finally {
			uninstalling = null
		}
	}

	function clearSearch() {
		searchInput = ""
	}

	function clearAllFilters() {
		clearSearch()
		extensionFilters.reset()
		toast.info("Filters cleared", {
			description: "Showing all extensions"
		})
	}

	async function retryLoad() {
		loading = true
		loadError = null
		try {
			if (IS_IN_TAURI) {
				await extensions.init()
			} else {
				mockExtensionsStore = null
			}
			await extensionFilters.init()
			searchInput = $extensionFilters.searchTerm
		} catch (err) {
			loadError = err instanceof Error ? err.message : "Failed to reload"
		} finally {
			loading = false
		}
	}
</script>

<main class="container flex flex-col gap-4">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl font-bold">{m.settings_extensions_title()}</h1>
		<Button
			variant="ghost"
			size="sm"
			onclick={retryLoad}
			disabled={loading}
			class="gap-2"
		>
			<RefreshCwIcon class={cn("h-4 w-4", loading && "animate-spin")} />
			<span class="hidden sm:inline">Refresh</span>
		</Button>
	</div>

	{#if lastAction}
		<div
			class="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-400"
		>
			{#if lastAction.type === "enabled"}
				<CheckCircleIcon class="h-5 w-5 text-green-500" />
			{:else}
				<XCircleIcon class="h-5 w-5 text-orange-500" />
			{/if}
			<span>
				<strong>{lastAction.extName}</strong>
				{lastAction.type === "enabled"
					? " is now enabled - its commands will appear in search results."
					: " is now disabled - its commands are hidden from search results."}
			</span>
		</div>
	{/if}

	<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
		<div class="relative flex-1">
			<SearchIcon class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				bind:value={searchInput}
				placeholder="Search extensions by name, identifier, or description..."
				class="pl-10 pr-10"
			/>
			{#if searchInput}
				<button
					onclick={clearSearch}
					class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
				>
					<XIcon class="h-4 w-4" />
				</button>
			{/if}
		</div>

		<Select.Root
			type="single"
			value={$extensionFilters.statusFilter}
			onValueChange={(v) => {
				extensionFilters.setStatusFilter(v as ExtensionStatusFilter)
			}}
		>
			<Select.Trigger class="w-full sm:w-36">
				{#each statusFilterOptions as option}
					{#if option.value === $extensionFilters.statusFilter}
						<div class="flex items-center gap-2">
							<option.icon class="h-4 w-4" />
							<span>{option.label}</span>
						</div>
					{/if}
				{/each}
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each statusFilterOptions as option}
						<Select.Item value={option.value} label={option.value}>
							<div class="flex items-center gap-2">
								<option.icon class="h-4 w-4" />
								<span>{option.label}</span>
							</div>
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>

		<Select.Root
			type="single"
			value={$extensionFilters.typeFilter}
			onValueChange={(v) => {
				extensionFilters.setTypeFilter(v as ExtensionTypeFilter)
			}}
		>
			<Select.Trigger class="w-full sm:w-44">
				{typeFilterOptions.find((o) => o.value === $extensionFilters.typeFilter)?.label ?? "Type"}
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each typeFilterOptions as option}
						<Select.Item value={option.value} label={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</div>

	{#if ($extensionFilters.statusFilter !== ExtensionStatusFilterEnum.All ||
		$extensionFilters.typeFilter !== ExtensionTypeFilterEnum.All ||
		$extensionFilters.searchTerm) &&
		!loading &&
		!loadError}
		<div class="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-2 text-sm">
			<div class="flex items-center gap-2">
				<span class="text-muted-foreground">Active filters:</span>
				<span class="font-medium">{getActiveFilterLabel()}</span>
			</div>
			<Button
				variant="ghost"
				size="sm"
				onclick={clearAllFilters}
				class="h-7 px-2 text-xs"
			>
				Clear all
			</Button>
		</div>
	{/if}

	{#if loading}
		<div class="flex h-80 flex-col items-center justify-center gap-4">
			<div class="relative">
				<Loader2Icon class="h-12 w-12 animate-spin text-primary" />
			</div>
			<div class="text-lg font-medium">Loading extensions...</div>
			<div class="text-sm text-muted-foreground">
				Please wait while we fetch your installed extensions
			</div>
		</div>
	{:else if loadError}
		<div class="flex h-80 flex-col items-center justify-center gap-6 rounded-lg border border-destructive/50 bg-destructive/5 p-6">
			<div class="rounded-full bg-destructive/10 p-4">
				<AlertCircleIcon class="h-10 w-10 text-destructive" />
			</div>
			<div class="flex flex-col items-center gap-2">
				<div class="text-xl font-semibold text-destructive">Failed to load extensions</div>
				<div class="max-w-md text-center text-sm text-muted-foreground">{loadError}</div>
			</div>
			<Button variant="destructive" onclick={retryLoad} class="gap-2">
				<RefreshCwIcon class="h-4 w-4" />
				Try Again
			</Button>
		</div>
	{:else if $filteredExtensions.length === 0}
		<div class="flex h-80 flex-col items-center justify-center gap-6 rounded-lg border-2 border-dashed p-8">
			{#if searchInput ||
				$extensionFilters.statusFilter !== ExtensionStatusFilterEnum.All ||
				$extensionFilters.typeFilter !== ExtensionTypeFilterEnum.All}
				<div class="rounded-full bg-muted p-4">
					<SearchIcon class="h-10 w-10 text-muted-foreground" />
				</div>
				<div class="flex flex-col items-center gap-2">
					<div class="text-xl font-semibold">No matches found</div>
					<div class="max-w-md text-center text-sm text-muted-foreground">
						No extensions match your search or filter criteria. Try adjusting your filters or search term.
					</div>
				</div>
				<Button variant="outline" onclick={clearAllFilters} class="gap-2">
					<XIcon class="h-4 w-4" />
					Clear Filters
				</Button>
			{:else}
				<div class="rounded-full bg-muted p-4">
					<PackageIcon class="h-10 w-10 text-muted-foreground" />
				</div>
				<div class="flex flex-col items-center gap-2">
					<div class="text-xl font-semibold">No extensions installed</div>
					<div class="max-w-md text-center text-sm text-muted-foreground">
						You haven't installed any extensions yet. Visit the extension store to discover and install extensions.
					</div>
				</div>
			{/if}
		</div>
	{:else}
		<div class="flex flex-col gap-4 lg:flex-row">
			<div class="flex-1">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-64">
								<div class="flex items-center gap-2">
									<span>{m.settings_extensions_table_col_name()}</span>
									<span class="text-xs text-muted-foreground">({$filteredExtensions.length})</span>
								</div>
							</Table.Head>
							<Table.Head class="hidden sm:table-cell">
								{m.settings_extensions_table_col_identifier()}
							</Table.Head>
							<Table.Head class="hidden md:table-cell">{m.settings_extensions_table_col_type()}</Table.Head>
							<Table.Head class="hidden lg:table-cell">{m.settings_extensions_table_col_version()}</Table.Head>
							<Table.Head class="w-20 text-center">Status</Table.Head>
							<Table.Head class="w-20 text-center">
								{m.settings_extensions_table_col_uninstall()}
							</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each $filteredExtensions as ext (ext.kunkun.identifier + ext.extPath)}
							<Table.Row
								class={cn(
									"cursor-pointer transition-all",
									{
										"bg-muted": selectedExt?.kunkun.identifier === ext.kunkun.identifier,
										"opacity-60": !(ext.enabled ?? true)
									}
								)}
								onclick={() =>
									(selectedExt =
										selectedExt?.kunkun.identifier === ext.kunkun.identifier ? null : ext)}
							>
								<Table.Cell class="font-medium">
									<div class="flex flex-col gap-1">
										<div class="flex items-center gap-2">
											<span class={cn("font-medium", { "line-through": !(ext.enabled ?? true) })}>
												{ext.kunkun.name}
											</span>
											{#if getExtType(ext) === "Dev Extension"}
												<Badge
													variant="outline"
													class="border-dashed bg-muted/50 text-xs"
												>
													Dev
												</Badge>
											{/if}
											{#if !(ext.enabled ?? true)}
												<Badge variant="secondary" class="text-xs">Disabled</Badge>
											{/if}
										</div>
										{#if ext.kunkun.shortDescription}
											<small class="text-muted-foreground line-clamp-1">
												{ext.kunkun.shortDescription}
											</small>
										{/if}
										<div class="sm:hidden">
											<small class="text-muted-foreground font-mono text-xs"
												>{ext.kunkun.identifier}</small
											>
										</div>
									</div>
								</Table.Cell>
								<Table.Cell class="hidden sm:table-cell">
									<span class="text-muted-foreground font-mono text-sm">{ext.kunkun.identifier}</span>
								</Table.Cell>
								<Table.Cell class="hidden md:table-cell">
									<Badge variant={getExtType(ext) === "Dev Extension" ? "outline" : "secondary"}>
										{getExtType(ext)}
									</Badge>
								</Table.Cell>
								<Table.Cell class="hidden lg:table-cell">
									<span class="text-muted-foreground font-mono text-sm">{ext.version}</span>
								</Table.Cell>
								<Table.Cell class="text-center">
									<div class="flex justify-center">
										<Switch
											checked={ext.enabled ?? true}
											disabled={toggling === ext.kunkun.identifier}
											onCheckedChange={() => onToggle(ext)}
											class={cn(toggling === ext.kunkun.identifier && "opacity-50")}
										/>
									</div>
								</Table.Cell>
								<Table.Cell class="text-center">
									<div class="flex justify-center">
										<Button
											variant="destructive"
											size="icon"
											disabled={uninstalling === ext.kunkun.identifier}
											onclick={(e) => {
												e.stopPropagation()
												onUninstall(ext)
											}}
											class={cn(uninstalling === ext.kunkun.identifier && "opacity-50")}
										>
											{#if uninstalling === ext.kunkun.identifier}
												<Loader2Icon class="h-4 w-4 animate-spin" />
											{:else}
												<TrashIcon class="h-4 w-4" />
											{/if}
										</Button>
									</div>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>

			{#if selectedExt}
				<div class="w-full lg:w-80">
					<div class="sticky top-4 flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm">
						<div class="flex items-start justify-between">
							<h3 class="text-lg font-semibold">{selectedExt.kunkun.name}</h3>
							<Button
								variant="ghost"
								size="icon"
								class="h-8 w-8"
								onclick={() => (selectedExt = null)}
							>
								<XIcon class="h-4 w-4" />
							</Button>
						</div>

						<div class="flex flex-wrap gap-2">
							<Badge variant={selectedExt.enabled ?? true ? "default" : "secondary"}>
								{selectedExt.enabled ?? true ? "✓ Enabled" : "✗ Disabled"}
							</Badge>
							<Badge variant="outline">v{selectedExt.version}</Badge>
							{#if getExtType(selectedExt) === "Dev Extension"}
								<Badge variant="outline" class="border-dashed">Dev</Badge>
							{/if}
						</div>

						{#if selectedExt.kunkun.shortDescription}
							<p class="text-sm text-muted-foreground">
								{selectedExt.kunkun.shortDescription}
							</p>
						{/if}

						<div class="flex flex-col gap-1 text-xs text-muted-foreground">
							<div class="flex items-center gap-2">
								<span class="font-medium">ID:</span>
								<span class="font-mono">{selectedExt.kunkun.identifier}</span>
							</div>
						</div>

						<div class="mt-2">
							<h4 class="mb-2 flex items-center gap-2 text-sm font-medium">
								<span>Permissions</span>
								{#if selectedExt.kunkun.permissions && selectedExt.kunkun.permissions.length > 0}
									<Badge variant="secondary" class="text-xs">
										{selectedExt.kunkun.permissions.length}
									</Badge>
								{/if}
							</h4>
							{#if selectedExt.kunkun.permissions && selectedExt.kunkun.permissions.length > 0}
								<div class="max-h-64 overflow-y-auto rounded-md border bg-muted/30 p-3">
									<PermissionInspector permissions={selectedExt.kunkun.permissions} />
								</div>
							{:else}
								<div class="rounded-md border border-dashed p-3 text-center text-sm text-muted-foreground">
									No permissions requested
								</div>
							{/if}
						</div>

						{#if !(selectedExt.enabled ?? true)}
							<div class="mt-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-900 dark:bg-orange-950/30 dark:text-orange-400">
								<div class="flex items-center gap-2">
									<AlertCircleIcon class="h-4 w-4" />
									<span class="font-medium">This extension is disabled</span>
								</div>
								<p class="mt-1 text-xs text-orange-700 dark:text-orange-300">
									Its commands are hidden from search results. Toggle the switch to enable it.
								</p>
							</div>
						{/if}

						<Button
							variant={selectedExt.enabled ?? true ? "secondary" : "default"}
							class="mt-2 w-full gap-2"
							onclick={() => onToggle(selectedExt)}
							disabled={toggling === selectedExt.kunkun.identifier}
						>
							{#if toggling === selectedExt.kunkun.identifier}
								<Loader2Icon class="h-4 w-4 animate-spin" />
								<span>Processing...</span>
							{:else if selectedExt.enabled ?? true}
								<XCircleIcon class="h-4 w-4" />
								<span>Disable Extension</span>
							{:else}
								<CheckCircleIcon class="h-4 w-4" />
								<span>Enable Extension</span>
							{/if}
						</Button>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</main>
