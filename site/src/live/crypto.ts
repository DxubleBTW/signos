/** Stands in for the one function the app's controller takes from node:crypto. vite.config.ts points to it. */
export const randomUUID = (): string => crypto.randomUUID()
