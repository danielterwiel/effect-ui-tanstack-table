declare module "jsdom" {
  export interface JsdomError extends Error {
    readonly type?: string
    readonly cause?: unknown
  }

  export class VirtualConsole {
    on(event: "jsdomError", listener: (error: JsdomError) => void): this
  }

  export class JSDOM {
    constructor(
      html: string,
      options?: { readonly url?: string; readonly pretendToBeVisual?: boolean; readonly virtualConsole?: VirtualConsole }
    )
    readonly window: Window & typeof globalThis
  }
}
