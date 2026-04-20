import type { LayoutLoad } from "./$types"

const IS_IN_TAURI =
	typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined

export const load: LayoutLoad = async () => {
	if (IS_IN_TAURI) {
		const { getExtensionsFolder, IS_IN_TAURI: _ } = await import("@/constants")
		const path = await import("@tauri-apps/api/path")
		const { setStoreCollectionPath } = await import("@tauri-store/svelte")
		const appDataPath = await path.appDataDir()
		await setStoreCollectionPath(await path.join(appDataPath, "kk-config"))
		return { extsInstallDir: await getExtensionsFolder(), appDataPath }
	}
	return { extsInstallDir: "", appDataPath: "" }
}
