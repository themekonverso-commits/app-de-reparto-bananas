/**
 * Lector mínimo de archivos .osm.pbf (formato binario de OpenStreetMap) para los scripts de construcción.
 * Formato: https://wiki.openstreetmap.org/wiki/PBF_Format
 */

import { inflateSync } from "node:zlib";
import { PbfReader } from "pbf";

export class Vec<T extends Float64Array | Uint32Array | Int8Array | Uint8Array | Float32Array> {
  data: T;
  length = 0;
  make: (n: number) => T;
  constructor(make: (n: number) => T) {
    this.make = make;
    this.data = make(1 << 16);
  }
  push(v: number) {
    if (this.length === this.data.length) {
      const next = this.make(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = v;
  }
  trimmed(): T {
    return this.data.subarray(0, this.length) as T;
  }
}

export function* osmDataBlocks(file: Buffer): Generator<Uint8Array> {
  let pos = 0;
  while (pos < file.length) {
    const headerLen = file.readUInt32BE(pos);
    pos += 4;
    const header = new PbfReader(file.subarray(pos, pos + headerLen)).readFields(
      (tag, h: { type: string; size: number }, pbf) => {
        if (tag === 1) h.type = pbf.readString();
        else if (tag === 3) h.size = pbf.readVarint();
      },
      { type: "", size: 0 },
    );
    pos += headerLen;
    const blobBytes = file.subarray(pos, pos + header.size);
    pos += header.size;
    if (header.type !== "OSMData") continue;
    const blob = new PbfReader(blobBytes).readFields(
      (tag, b: { raw?: Uint8Array; zlib?: Uint8Array }, pbf) => {
        if (tag === 1) b.raw = pbf.readBytes();
        else if (tag === 3) b.zlib = pbf.readBytes();
        else if (tag !== 2) throw new Error(`Compresión de bloque no soportada (campo ${tag})`);
      },
      {},
    );
    yield blob.zlib ? inflateSync(blob.zlib) : blob.raw!;
  }
}

export interface Block {
  strings: string[];
  groups: [number, number][];
  granularity: number;
  latOffset: number;
  lonOffset: number;
  pbf: PbfReader;
}

export function readBlock(data: Uint8Array): Block {
  const pbf = new PbfReader(data);
  const block: Block = { strings: [], groups: [], granularity: 100, latOffset: 0, lonOffset: 0, pbf };
  pbf.readFields((tag, b: Block, p) => {
    if (tag === 1) {
      p.readMessage((t, strings: string[], q) => {
        if (t === 1) strings.push(q.readString());
      }, b.strings);
    } else if (tag === 2) {
      const len = p.readVarint();
      b.groups.push([p.pos, p.pos + len]);
      p.pos += len;
    } else if (tag === 17) b.granularity = p.readVarint();
    else if (tag === 19) b.latOffset = p.readVarint(true);
    else if (tag === 20) b.lonOffset = p.readVarint(true);
  }, block);
  return block;
}

/** Recorre los grupos de un bloque y llama a `onField` para cada mensaje del tipo pedido. */
export function forEachGroupItem(block: Block, wantedTag: number, onItem: (end: number) => void) {
  const { pbf } = block;
  for (const [start, end] of block.groups) {
    pbf.pos = start;
    while (pbf.pos < end) {
      const key = pbf.readVarint();
      const tag = key >> 3;
      if (tag === wantedTag) {
        const len = pbf.readVarint();
        const itemEnd = pbf.pos + len;
        onItem(itemEnd);
        pbf.pos = itemEnd;
      } else {
        pbf.skip(key & 7);
      }
    }
  }
}

/** Tags de un elemento a partir de los índices de claves y valores en la tabla de textos del bloque. */
export function tagsOf(strings: string[], keys: number[], vals: number[]): Map<string, string> {
  const tags = new Map<string, string>();
  for (let i = 0; i < keys.length; i++) tags.set(strings[keys[i]], strings[vals[i]]);
  return tags;
}
