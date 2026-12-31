declare module 'qrcode' {
  const QRCode: {
    toDataURL(text: string, options?: { width?: number; margin?: number; color?: { dark?: string; light?: string } }): Promise<string>;
    toString(text: string, options?: Record<string, unknown>): Promise<string>;
    toCanvas(canvas: HTMLCanvasElement, text: string, options?: Record<string, unknown>): void;
  };
  export = QRCode;
}
