declare module 'jsdom' {
  export class JSDOM {
    constructor(markup?: string);
    window: Window & typeof globalThis & { close: () => void };
  }
}
