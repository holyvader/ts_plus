export interface Position {
  line: number;
  column: number;
}

/** Converts a 0-based offset into a 1-based line/column position. */
export function positionAt(source: string, offset: number): Position {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10 /* \n */) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: offset - lineStart + 1 };
}

export class TsPlusError extends Error {
  readonly line: number;
  readonly column: number;
  readonly filename: string | undefined;

  constructor(message: string, source: string, offset: number, filename?: string) {
    const { line, column } = positionAt(source, offset);
    super(`${filename ?? "<input>"}:${line}:${column}: ${message}`);
    this.name = "TsPlusError";
    this.line = line;
    this.column = column;
    this.filename = filename;
  }
}
