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
	import { ExtPackageJsonExtra } from "@kksh/api/models"
	import * as extAPI from "@kksh/extension"
	import { Badge, Button, Input, Select, Switch, Table } from "@kksh/svelte5"
	import { PermissionInspector } from "@kksh/ui/extension"
	import { cn } from "@kksh/ui/utils"
	import { error as logError } from "@tauri-apps/plugin-log"
	import { SearchIcon, TrashIcon, XIcon } from "lucide-svelte"
	import { onMount } from "svelte"
	import { toast } from "svelte-sonner"
	import { derived, get } from "svelte/store"

	let uninstalling = $state<string | null>(null)
	let toggling = $state<string | null>(null)
	let loading = $state(true)
	let loadError = $state<string | null>(null)
	let selectedExt = $state<ExtPackageJsonExtra | null>(null)

	let searchInput = $state("")

	onMount(async () => {
		try {
			await extensionFilters.init()
			searchInput = $extensionFilters.searchTerm
			loading = false
		} catch (err) {
			loadError = err instanceof Error ? err.message : "Failed to initialize"
			loading = false
		}
	})

	$effect(() => {
		extensionFilters.setSearchTerm(searchInput)
	})

	const statusFilterOptions = [
		{ value: ExtensionStatusFilterEnum.All, label: "All" },
		{ value: ExtensionStatusFilterEnum.Enabled, label: "Enabled" },
		{ value: ExtensionStatusFilterEnum.Disabled, label: "Disabled" }
	]

	const typeFilterOptions = [
		{ value: ExtensionTypeFilterEnum.All, label: "All Types" },
		{ value: ExtensionTypeFilterEnum.Store, label: "Store Extensions" },
		{ value: ExtensionTypeFilterEnum.Dev, label: "Dev Extensions" }
	]

	const allExtensions = derived(
		[installedStoreExts, devStoreExts],
		([$installed, $dev]) => {
			return [...$installed, ...$dev]
		}
	)

	const filteredExtensions = derived(
		[allExtensions, extensionFilters],
		([$exts, $filters]) => {
			let result = [...$exts]

			if ($filters.typeFilter === ExtensionTypeFilterEnum.Store) {
				const extContainerPath = get(appConfig).extensionsInstallDir
				if (extContainerPath) {
					result = result.filter((ext) => !extAPI.isExtPathInDev(extContainerPath, ext.extPath))
				}
			} else if ($filters.typeFilter === ExtensionTypeFilterEnum.Dev) {
				const extContainerPath = get(appConfig).extensionsInstallDir
				if (extContainerPath) {
					result = result.filter((ext) => extAPI.isExtPathInDev(extContainerPath, ext.extPath))
				}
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
		const extContainerPath = get(appConfig).extensionsInstallDir
		if (extContainerPath && extAPI.isExtPathInDev(extContainerPath, ext.extPath)) {
			return "Dev Extension"
		}
		return "Extension"
	}

	async function onToggle(ext: ExtPackageJsonExtra) {
		const identifier = ext.kunkun.identifier
		toggling = identifier
		try {
			await extensions.toggleExtension(identifier)
			toast.success(
				`${ext.kunkun.name} ${(ext.enabled ?? true) ? "disabled" : "enabled"}`
			)
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unknown error"
			toast.error("Failed to toggle extension", { description: msg })
			logError(`Fail to toggle extension (${identifier}): ${err}`)
		} finally {
			toggling = null
		}
	}

	async function onUninstall(ext: ExtPackageJsonExtra) {
		const identifier = ext.kunkun.identifier
		uninstalling = identifier
		const extContainerPath = get(appConfig).extensionsInstallDir
		const isDev = extContainerPath && extAPI.isExtPathInDev(extContainerPath, ext.extPath)

		const uninstallFunc = isDev
			? extensions.uninstallDevExtensionByIdentifier
			: extensions.uninstallStoreExtensionByIdentifier

		return uninstallFunc(identifier)
			.then((uninstalledExt) => {
				toast.success(`${uninstalledExt.name} Uninstalled`)
				if (selectedExt?.kunkun.identifier === identifier) {
					selectedExt = null
				}
			})
			.catch((err) => {
				const msg = err instanceof Error ? err.message : "Unknown error"
				toast.error("Fail to uninstall extension", { description: msg })
				logError(`Fail to uninstall store extension (${identifier}): ${err}`)
			})
			.finally(() => {
				uninstalling = null
			})
	}

	function clearSearch() {
		searchInput = ""
	}
</script>

<main class="container flex flex-col gap-4">
	<h1 class="text-2xl font-bold">{m.settings_extensions_title()}</h1>

	<div class="flex flex-col gap-4 sm:flex-row sm:items-center">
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
				{statusFilterOptions.find((o) => o.value === $extensionFilters.statusFilter)?.label ??
					"Status"}
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each statusFilterOptions as option}
						<Select.Item value={option.value} label={option.value}>{option.label}</Select.Item>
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
				{typeFilterOptions.find((o) => o.value === $extensionFilters.typeFilter)?.label ??
					"Type"}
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

	{#if loading}
		<div class="flex h-64 items-center justify-center">
			<div class="text-muted-foreground">Loading extensions...</div>
		</div>
	{:else if loadError}
		<div class="flex h-64 flex-col items-center justify-center gap-4">
			<div class="text-destructive">Failed to load extensions</div>
			<div class="text-muted-foreground text-sm">{loadError}</div>
			<Button
				variant="outline"
				onclick={async () => {
					loading = true
					loadError = null
					try {
						await extensions.init()
					} catch (err) {
						loadError = err instanceof Error ? err.message : "Failed to reload"
					} finally {
						loading = false
					}
				}}
			>
				Retry
			</Button>
		</div>
	{:else if $filteredExtensions.length === 0}
		<div class="flex h-64 flex-col items-center justify-center gap-4">
			<div class="text-muted-foreground">
				{#if searchInput || $extensionFilters.statusFilter !== ExtensionStatusFilterEnum.All || $extensionFilters.typeFilter !== ExtensionTypeFilterEnum.All}
					No extensions match your search or filter criteria.
				{:else}
					No extensions installed yet.
				{/if}
			</div>
			{#if searchInput || $extensionFilters.statusFilter !== ExtensionStatusFilterEnum.All || $extensionFilters.typeFilter !== ExtensionTypeFilterEnum.All}
				<Button
					variant="outline"
					onclick={() => {
						clearSearch()
						extensionFilters.reset()
					}}
				>
					Clear Filters
				</Button>
			{/if}
		</div>
	{:else}
		<div class="flex flex-col gap-4 lg:flex-row">
			<div class="flex-1">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head>{m.settings_extensions_table_col_name()}</Table.Head>
							<Table.Head class="hidden sm:table-cell">{m.settings_extensions_table_col_identifier()}</Table.Head>
							<Table.Head class="hidden md:table-cell">{m.settings_extensions_table_col_type()}</Table.Head>
							<Table.Head class="hidden lg:table-cell">{m.settings_extensions_table_col_version()}</Table.Head>
							<Table.Head class="text-center">Status</Table.Head>
							<Table.Head class="text-center">{m.settings_extensions_table_col_uninstall()}</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each $filteredExtensions as ext (ext.kunkun.identifier + ext.extPath)}
							<Table.Row
								class={cn("cursor-pointer transition-colors", {
									"bg-muted": selectedExt?.kunkun.identifier === ext.kunkun.identifier
								})}
								onclick={() => (selectedExt = selectedExt?.kunkun.identifier === ext.kunkun.identifier ? null : ext)}
							>
								<Table.Cell class="font-medium">
									<div class="flex items-center gap-2">
										<span class={cn("font-medium", { "opacity-50": !(ext.enabled ?? true) })}>
											{ext.kunkun.name}
										</span>
										{#if getExtType(ext) === "Dev Extension"}
											<Badge variant="outline" class="text-xs">Dev</Badge>
										{/if}
									</div>
									<div class="sm:hidden">
										<small class="text-muted-foreground font-mono text-xs"
											>{ext.kunkun.identifier}</small
										>
									</div>
								</Table.Cell>
								<Table.Cell class="hidden sm:table-cell">
									<span class="text-muted-foreground font-mono text-sm">{ext.kunkun.identifier}</span>
								</Table.Cell>
								<Table.Cell class="hidden md:table-cell">
									{getExtType(ext)}
								</Table.Cell>
								<Table.Cell class="hidden lg:table-cell">
									<span class="text-muted-foreground font-mono text-sm">{ext.version}</span>
								</Table.Cell>
								<Table.Cell class="text-center">
									<Switch
										checked={ext.enabled ?? true}
										disabled={toggling === ext.kunkun.identifier}
										onCheckedChange={() => onToggle(ext)}
									/>
								</Table.Cell>
								<Table.Cell class="text-center">
									<Button
										variant="destructive"
										size="icon"
										disabled={uninstalling === ext.kunkun.identifier}
										onclick={(e) => {
											e.stopPropagation()
											onUninstall(ext)
										}}
									>
										<TrashIcon class="h-4 w-4" />
									</Button>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>

			{#if selectedExt}
				<div class="w-full lg:w-80">
					<div class="sticky top-4 rounded-lg border bg-card p-4">
						<h3 class="mb-3 text-lg font-semibold">{selectedExt.kunkun.name}</h3>
						<div class="mb-4 flex flex-wrap gap-2">
							<Badge variant={selectedExt.enabled ?? true ? "default" : "secondary"}>
								{selectedExt.enabled ?? true ? "Enabled" : "Disabled"}
							</Badge>
							<Badge variant="outline">v{selectedExt.version}</Badge>
							{#if getExtType(selectedExt) === "Dev Extension"}
								<Badge variant="outline">Dev</Badge>
							{/if}
						</div>
						{#if selectedExt.kunkun.shortDescription}
							<p class="mb-4 text-sm text-muted-foreground">
								{selectedExt.kunkun.shortDescription}
							</p>
						{/if}
						{#if selectedExt.kunkun.permissions && selectedExt.kunkun.permissions.length > 0}
							<div class="mt-4">
								<h4 class="mb-2 text-sm font-medium">Permissions</h4>
								<div class="max-h-48 overflow-y-auto rounded-md border bg-muted/50 p-2">
									<PermissionInspector permissions={selectedExt.kunkun.permissions} />
								</div>
							</div>
						{:else}
							<div class="mt-4">
								<h4 class="mb-2 text-sm font-medium">Permissions</h4>
								<p class="text-sm text-muted-foreground">No permissions requested.</p>
							</div>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	{/if}
</main>
