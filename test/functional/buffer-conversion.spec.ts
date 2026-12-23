import { instanceToPlain, plainToInstance, Type } from '../../src/index';

class Upload {
  @Type(() => Buffer)
  data: unknown;

  @Type(() => Buffer)
  files: unknown[];
}

function dataOf(data: unknown): unknown {
  return plainToInstance(Upload, { data }).data;
}

// @Type(() => Buffer) converts the values that hold bytes and leaves any other value as it is, for the validation to
// reject: no value makes the transformation allocate more memory than the bytes it holds.
describe('@Type(() => Buffer)', () => {
  it('reads a string as UTF-8', () => {
    expect(dataOf('héllo')).toEqual(Buffer.from([0x68, 0xc3, 0xa9, 0x6c, 0x6c, 0x6f]));
  });

  it('copies the bytes of a Buffer, a typed array, a DataView and an ArrayBuffer', () => {
    const buffer = Buffer.from([1, 2]);
    const words = Uint16Array.from([0x0102]);
    // Six bytes, so that a view of bytes 1 and 2 ends far from the end of its buffer.
    const backing = Uint8Array.from([9, 8, 7, 6, 5, 4]).buffer;

    const copy = dataOf(buffer);
    expect(copy).toEqual(Buffer.from([1, 2]));
    expect(copy).not.toBe(buffer);
    expect(dataOf(Uint8Array.from([3, 4]))).toEqual(Buffer.from([3, 4]));
    expect(dataOf(words)).toEqual(Buffer.from(words.buffer));
    expect(dataOf(new DataView(backing, 1, 2))).toEqual(Buffer.from([8, 7]));
    expect(dataOf(backing)).toEqual(Buffer.from([9, 8, 7, 6, 5, 4]));

    buffer[0] = 100;
    expect((copy as Buffer)[0]).toBe(1);
  });

  it('makes one Buffer of an array of integers from 0 to 255', () => {
    expect(dataOf([0, 1, 255])).toEqual(Buffer.from([0, 1, 255]));
    expect(dataOf([])).toEqual(Buffer.alloc(0));
  });

  it('reads the JSON form of a Buffer, so that instanceToPlain and JSON.stringify make a round trip', () => {
    const upload = Object.assign(new Upload(), { data: Buffer.from('abc') });

    const json: unknown = JSON.parse(JSON.stringify(instanceToPlain(upload)));

    expect(json).toEqual({ data: { type: 'Buffer', data: [97, 98, 99] } });
    expect(plainToInstance(Upload, json as object).data).toEqual(Buffer.from('abc'));
  });

  it('leaves an object with a huge length as it is, without allocating it', () => {
    const arrayLike = { length: 2e8 };

    expect(dataOf(arrayLike)).toEqual({ length: 2e8 });
    expect(dataOf({ type: 'Buffer', data: { length: 2e8 } })).toEqual({ type: 'Buffer', data: { length: 2e8 } });
  });

  it.each([
    ['a number', 5],
    ['a negative number', -1],
    ['a boolean', true],
    ['an object', { a: 1 }],
    ['null', null],
    ['undefined', undefined],
  ])('leaves %s as it is', (_name, value) => {
    expect(dataOf(value)).toEqual(value);
  });

  it('converts the elements of any other array one by one, leaving the others as they are', () => {
    expect(dataOf([256, -1, 1.5])).toEqual([256, -1, 1.5]);
    // Buffer.from would wrap each of these bytes into the range: 256 into 0 and -1 into 255.
    expect(dataOf([256])).toEqual([256]);
    expect(dataOf([1, -1])).toEqual([1, -1]);
    expect(dataOf(['a', 2e9, { length: 2e9 }])).toEqual([Buffer.from('a'), 2e9, { length: 2e9 }]);
  });

  it('converts each element of a Set', () => {
    expect(dataOf(new Set(['a', [1]]))).toEqual([Buffer.from('a'), Buffer.from([1])]);
  });

  it('converts each element of a property that holds Buffers', () => {
    const upload = plainToInstance(Upload, { files: ['a', [1, 2], { type: 'Buffer', data: [3] }] });

    expect(upload.files).toEqual([Buffer.from('a'), Buffer.from([1, 2]), Buffer.from([3])]);
  });

  it('leaves an object with bytes as its data and another type as it is', () => {
    for (const data of [{ type: 'Blob', data: [1, 2] }, { data: [1, 2] }]) expect(dataOf(data)).toEqual(data);
  });

  it('converts the values of a Map, never the object that holds its entries', () => {
    class Folder {
      @Type(() => Buffer, { collection: Map })
      files: Map<string, Buffer>;
    }

    const { files } = plainToInstance(Folder, { files: { a: 'x', type: 'Buffer', data: [1, 2] } });

    expect(files).toEqual(
      new Map([
        ['a', Buffer.from('x')],
        ['type', Buffer.from('Buffer')],
        ['data', Buffer.from([1, 2])],
      ]),
    );
  });
});
