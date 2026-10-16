declare global {
  interface Window {
    __ROUTE_PATH__: string;
  }
}

declare module "*.svg" {
  const content: string;
  export default content;
}

export {};
