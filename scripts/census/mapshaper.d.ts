declare module "mapshaper" {
  export function applyCommands(
    commands: string,
    input?: Record<string, Buffer | string>,
  ): Promise<Record<string, Buffer>>;
}
