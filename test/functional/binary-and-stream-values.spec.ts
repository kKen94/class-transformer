import { Readable } from 'node:stream';
import { instanceToInstance, instanceToPlain, plainToInstance } from '../../src/index';

class Attachment {
  name?: string;
  bytes?: Uint8Array;
  floats?: Float64Array;
  view?: DataView;
  raw?: ArrayBuffer;
  shared?: SharedArrayBuffer;
  content?: unknown;
}

describe('binary data and streams', () => {
  it.each([
    ['instanceToPlain', (value: unknown): unknown => instanceToPlain(value)],
    ['instanceToInstance', (value: unknown): unknown => instanceToInstance(value)],
  ])('%s copies typed arrays, DataView and ArrayBuffer and keeps their class', (_name, transform) => {
    const bytes = Uint8Array.from([1, 2, 3]);
    const floats = Float64Array.from([0.5, 1.5]);
    // Six bytes, so that a view of bytes 1 and 2 ends far from the end of its buffer.
    const backing = Uint8Array.from([9, 8, 7, 6, 5, 4]).buffer;
    const view = new DataView(backing, 1, 2);
    const raw = Uint8Array.from([4, 5]).buffer;

    const result = transform(Object.assign(new Attachment(), { bytes, floats, view, raw })) as Attachment;

    expect(result.bytes).toBeInstanceOf(Uint8Array);
    expect(result.bytes).not.toBe(bytes);
    expect([...(result.bytes ?? [])]).toEqual([1, 2, 3]);
    expect(result.floats).toBeInstanceOf(Float64Array);
    expect([...(result.floats ?? [])]).toEqual([0.5, 1.5]);
    expect(result.view).toBeInstanceOf(DataView);
    expect(result.view?.buffer).not.toBe(backing);
    expect(result.view?.byteLength).toBe(2);
    expect([result.view?.getUint8(0), result.view?.getUint8(1)]).toEqual([8, 7]);
    expect(result.raw).toBeInstanceOf(ArrayBuffer);
    expect(result.raw).not.toBe(raw);
    expect([...new Uint8Array(result.raw ?? new ArrayBuffer(0))]).toEqual([4, 5]);

    bytes[0] = 100;
    expect(result.bytes?.[0]).toBe(1);
  });

  it('plainToInstance keeps typed arrays as copies of their class', () => {
    const plain = { name: 'a', bytes: Uint8Array.from([1, 2]) };

    const attachment = plainToInstance(Attachment, plain);

    expect(attachment.bytes).toBeInstanceOf(Uint8Array);
    expect(attachment.bytes).not.toBe(plain.bytes);
    expect([...(attachment.bytes ?? [])]).toEqual([1, 2]);
  });

  it('keeps a SharedArrayBuffer as it is, since it exists to be shared', () => {
    const shared = new SharedArrayBuffer(4);

    expect((instanceToPlain(Object.assign(new Attachment(), { shared })) as Attachment).shared).toBe(shared);
  });

  it('needs no SharedArrayBuffer, which a page has only when it is isolated from the other origins', () => {
    class File {
      name = 'a.txt';
    }
    const original = globalThis.SharedArrayBuffer;
    Reflect.deleteProperty(globalThis, 'SharedArrayBuffer');
    try {
      expect(instanceToPlain({ file: new File() })).toEqual({ file: { name: 'a.txt' } });
    } finally {
      globalThis.SharedArrayBuffer = original;
    }
  });

  it('keeps a Node.js stream as it is, and the stream still works', async () => {
    const content = Readable.from(['hello']);

    const result = instanceToPlain(Object.assign(new Attachment(), { name: 'a', content })) as Attachment;

    expect(result).toEqual({ name: 'a', content });
    expect(result.content).toBe(content);
    const chunks: string[] = [];
    for await (const chunk of content) chunks.push(String(chunk));
    expect(chunks).toEqual(['hello']);
  });

  it.each([
    ['ReadableStream', () => new ReadableStream()],
    ['WritableStream', () => new WritableStream()],
    ['TransformStream', () => new TransformStream()],
  ])('keeps a web %s as it is', (_name, create) => {
    const content = create();

    expect((instanceToInstance(Object.assign(new Attachment(), { content })) as Attachment).content).toBe(content);
    expect((instanceToPlain(Object.assign(new Attachment(), { content })) as Attachment).content).toBe(content);
  });
});
