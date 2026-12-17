import { instanceToInstance, instanceToPlain, plainToInstance, Type } from '../../src/index';

// A discriminator reads the name of the subtype from the value and writes it on the result: the values given to the
// transformation stay as they are (typestack/class-transformer#239, typestack/class-transformer#944).
describe('a discriminator and the values given to the transformation', () => {
  abstract class Shape {
    label: string;
  }

  class Circle extends Shape {
    radius: number;
  }

  class Square extends Shape {
    side: number;
  }

  const discriminator = {
    property: 'kind',
    subTypes: [
      { value: Circle, name: 'circle' },
      { value: Square, name: 'square' },
    ],
  };

  class Drawing {
    @Type(() => Shape, { discriminator })
    main: Shape;

    @Type(() => Shape, { discriminator })
    shapes: Shape[];
  }

  class KeptDrawing {
    @Type(() => Shape, { discriminator, keepDiscriminatorProperty: true })
    main: Shape;

    @Type(() => Shape, { discriminator, keepDiscriminatorProperty: true })
    shapes: Shape[];
  }

  function plainDrawing() {
    return {
      main: { kind: 'circle', label: 'sun', radius: 2 },
      shapes: [
        { kind: 'square', label: 'box', side: 3 },
        { kind: 'circle', label: 'dot', radius: 1 },
      ],
    };
  }

  function drawing(): Drawing {
    return Object.assign(new Drawing(), {
      main: Object.assign(new Circle(), { label: 'sun', radius: 2 }),
      shapes: [Object.assign(new Square(), { label: 'box', side: 3 })],
    });
  }

  it('plainToInstance leaves the plain object unchanged', () => {
    const plain = plainDrawing();

    const result = plainToInstance(Drawing, plain);

    expect(plain).toEqual(plainDrawing());
    expect(result.main).toBeInstanceOf(Circle);
    expect(result.main).not.toHaveProperty('kind');
    expect(result.shapes[0]).toBeInstanceOf(Square);
    expect(result.shapes[0]).not.toHaveProperty('kind');
  });

  it('plainToInstance gives the same result when it transforms the same plain object again', () => {
    const plain = plainDrawing();

    const first = plainToInstance(Drawing, plain);
    const second = plainToInstance(Drawing, plain);

    expect(second).toEqual(first);
    expect(second.main).toBeInstanceOf(Circle);
    expect(second.shapes.map(shape => shape.constructor)).toEqual([Square, Circle]);
  });

  it('plainToInstance transforms frozen plain objects and arrays', () => {
    const plain = plainDrawing();
    Object.freeze(plain.main);
    plain.shapes.forEach(shape => Object.freeze(shape));
    Object.freeze(plain.shapes);
    Object.freeze(plain);

    const result = plainToInstance(Drawing, plain);

    expect(result.main).toBeInstanceOf(Circle);
    expect(result.main).not.toHaveProperty('kind');
    expect(result.shapes[1]).toBeInstanceOf(Circle);
  });

  it('plainToInstance with keepDiscriminatorProperty copies the property to the instance', () => {
    const plain = plainDrawing();

    const result = plainToInstance(KeptDrawing, plain);

    expect(plain).toEqual(plainDrawing());
    expect(result.main).toEqual(Object.assign(new Circle(), { kind: 'circle', label: 'sun', radius: 2 }));
    expect(result.shapes[0]).toHaveProperty('kind', 'square');
  });

  it('instanceToPlain writes the name of the subtype on the plain object, not on the instance', () => {
    const value = drawing();

    const plain = instanceToPlain(value);

    expect(plain).toEqual({
      main: { kind: 'circle', label: 'sun', radius: 2 },
      shapes: [{ kind: 'square', label: 'box', side: 3 }],
    });
    expect(value.main).not.toHaveProperty('kind');
    expect(value.shapes[0]).not.toHaveProperty('kind');
  });

  it('instanceToPlain transforms frozen instances and arrays', () => {
    const value = drawing();
    Object.freeze(value.main);
    Object.freeze(value.shapes[0]);
    Object.freeze(value.shapes);

    expect(instanceToPlain(value)).toEqual({
      main: { kind: 'circle', label: 'sun', radius: 2 },
      shapes: [{ kind: 'square', label: 'box', side: 3 }],
    });
  });

  it('instanceToInstance leaves the instance unchanged', () => {
    const value = drawing();

    const copy = instanceToInstance(value);

    expect(copy.main).toBeInstanceOf(Circle);
    expect(copy.main).not.toBe(value.main);
    expect(copy.main).not.toHaveProperty('kind');
    expect(value.main).not.toHaveProperty('kind');
  });

  it('asks the type function for the elements that are objects only, and leaves the others as they are', () => {
    const asked: unknown[] = [];
    class Board {
      @Type(
        options => {
          asked.push(options.object);
          return Shape;
        },
        { discriminator },
      )
      shapes: unknown[];
    }
    const square = { kind: 'square', label: 'box', side: 3 };

    const plain = { shapes: [square, 'circle', 7, null] };

    const board = plainToInstance(Board, plain);

    // Once for the property, with the object that holds it, then once for each element that is an object.
    expect(asked).toEqual([plain, square]);
    expect(board.shapes[0]).toBeInstanceOf(Square);
    expect(board.shapes.slice(1)).toEqual(['circle', 7, null]);
  });
});
