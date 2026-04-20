import { browser } from "$app/environment"

const IS_IN_TAURI =
	typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined

// Tauri doesn't have a Node.js server to do proper SSR
// so we will use adapter-static to prerender the app (SSG)
// See: https://v2.tauri.app/start/frontend/sveltekit/ for more info
export const prerender = true
export const ssr = false

export const load = async () => {
	if (browser) {
		if (IS_IN_TAURI) {
			const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow")
			const win = getCurrentWebviewWindow()
			return { win }
		}
		return { win: null }
	}
}
