import type { SearchPath } from "@kksh/api/models"
import { updateTheme, type ThemeConfig } from "@kksh/svelte5"
import { LoadingAnimation, type AppConfigState } from "@kksh/types"
import { toast } from "svelte-sonner"
import { get, writable, type Writable } from "svelte/store"

const IS_IN_TAURI =
	typeof window !== "undefined" && (window as any).__TAURI_INTERNALS__ !== undefined

export const defaultAppConfig: AppConfigState = {
	isInitialized: false,
	platform: "macos",
	language: "en",
	theme: {
		theme: "zinc",
		radius: 0.5,
		lightMode: "auto"
	},
	triggerHotkey: null,
	showInTray: true,
	devExtensionPath: null,
	extensionsInstallDir: undefined,
	hmr: false,
	hideOnBlur: true,
	extensionAutoUpgrade: true,
	joinBetaProgram: false,
	onBoarded: false,
	developerMode: false,
	appSearchPaths: [],
	loadingAnimation: "kunkun-dancing"
}

export const appConfigLoaded = writable(false)

interface AppConfigAPI {
	init: () => Promise<void>
	get: () => AppConfigState
	setTheme: (theme: ThemeConfig) => void
	setDevExtensionPath: (devExtensionPath: string | null) => void
	setTriggerHotkey: (triggerHotkey: string[]) => void
	setOnBoarded: (onBoarded: boolean) => void
	setLanguage: (language: string) => void
	addAppSearchPath: (appSearchPath: SearchPath) => void
	removeAppSearchPath: (appSearchPath: SearchPath) => void
	subscribe: Writable<AppConfigState>["subscribe"]
}

class MockAppConfigStore implements AppConfigAPI {
	private store: Writable<AppConfigState>

	constructor() {
		this.store = writable({ ...defaultAppConfig })
	}

	async init() {
		this.store.update((config) => ({
			...config,
			isInitialized: true,
			platform: "windows"
		}))
		appConfigLoaded.set(true)
	}

	subscribe(
		run: (value: AppConfigState) => void,
		invalidate?: (value?: AppConfigState) => void
	) {
		return this.store.subscribe(run, invalidate)
	}

	get() {
		return get(this.store)
	}

	setTheme(theme: ThemeConfig) {
		this.store.update((config) => ({ ...config, theme }))
	}

	setDevExtensionPath(devExtensionPath: string | null) {
		this.store.update((config) => ({ ...config, devExtensionPath }))
	}

	setTriggerHotkey(triggerHotkey: string[]) {
		this.store.update((config) => ({ ...config, triggerHotkey }))
	}

	setOnBoarded(onBoarded: boolean) {
		this.store.update((config) => ({ ...config, onBoarded }))
	}

	setLanguage(language: string) {
		this.store.update((config) => ({ ...config, language }))
	}

	addAppSearchPath(appSearchPath: SearchPath) {
		this.store.update((config) => ({
			...config,
			appSearchPaths: [...config.appSearchPaths, appSearchPath]
		}))
	}

	removeAppSearchPath(appSearchPath: SearchPath) {
		this.store.update((config) => ({
			...config,
			appSearchPaths: config.appSearchPaths.filter((path) => path.path !== appSearchPath.path)
		}))
	}
}

async function createRealAppConfigStore(): Promise<AppConfigAPI> {
	const { getExtensionsFolder } = await import("@/constants")
	const { debug, error, info } = await import("@tauri-apps/plugin-log")
	const os = await import("@tauri-apps/plugin-os")
	const { Store } = await import("@tauri-store/svelte")

	class RealAppConfigStore extends Store<AppConfigState> implements AppConfigAPI {
		constructor() {
			super("app-config", defaultAppConfig, {
				saveOnChange: true
			})
			this.start().catch((err) => {
				error("Failed to start app config store", err)
				toast.error("Failed to start app config store", { description: err.message })
			})
		}
		async init() {
			debug("Initializing app config")
			const extensionsInstallDir = await getExtensionsFolder()
			this.update((config) => ({
				...config,
				isInitialized: true,
				platform: os.platform(),
				extensionsInstallDir
			}))
			appConfigLoaded.set(true)
		}

		get() {
			return get(this)
		}
		setTheme(theme: ThemeConfig) {
			this.update((config) => ({ ...config, theme }))
		}
		setDevExtensionPath(devExtensionPath: string | null) {
			info(`setDevExtensionPath ${devExtensionPath}`)
			this.update((config) => ({ ...config, devExtensionPath }))
		}
		setTriggerHotkey(triggerHotkey: string[]) {
			this.update((config) => ({ ...config, triggerHotkey }))
		}
		setOnBoarded(onBoarded: boolean) {
			this.update((config) => ({ ...config, onBoarded }))
		}
		setLanguage(language: string) {
			this.update((config) => ({ ...config, language }))
		}
		addAppSearchPath(appSearchPath: SearchPath) {
			this.update((config) => ({
				...config,
				appSearchPaths: [...config.appSearchPaths, appSearchPath]
			}))
		}
		removeAppSearchPath(appSearchPath: SearchPath) {
			this.update((config) => ({
				...config,
				appSearchPaths: config.appSearchPaths.filter((path) => path.path !== appSearchPath.path)
			}))
		}
		setLoadingAnimation(loadingAnimation: LoadingAnimation) {
			this.update((config) => ({ ...config, loadingAnimation }))
		}
	}

	return new RealAppConfigStore()
}

let appConfigInstance: AppConfigAPI | null = null

function getAppConfig(): AppConfigAPI {
	if (!appConfigInstance) {
		if (IS_IN_TAURI) {
			createRealAppConfigStore().then((store) => {
				appConfigInstance = store
			})
		} else {
			appConfigInstance = new MockAppConfigStore()
		}
	}
	return appConfigInstance!
}

export const appConfig = {
	get init() {
		return getAppConfig().init
	},
	get get() {
		return getAppConfig().get
	},
	get setTheme() {
		return getAppConfig().setTheme
	},
	get setDevExtensionPath() {
		return getAppConfig().setDevExtensionPath
	},
	get setTriggerHotkey() {
		return getAppConfig().setTriggerHotkey
	},
	get setOnBoarded() {
		return getAppConfig().setOnBoarded
	},
	get setLanguage() {
		return getAppConfig().setLanguage
	},
	get addAppSearchPath() {
		return getAppConfig().addAppSearchPath
	},
	get removeAppSearchPath() {
		return getAppConfig().removeAppSearchPath
	},
	get subscribe() {
		return getAppConfig().subscribe
	}
} as AppConfigAPI
