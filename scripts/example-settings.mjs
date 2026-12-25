// What the TypeScript examples of the documents need to compile: the names that they share, and the compiler settings.
// check-examples.mjs type-checks them against the build in dist/, and create-consumer.mjs writes them into a project
// that installs the packed package, for CI to type-check them with each supported version of TypeScript.

/**
 * The names the examples use without declaring them: the plain objects and the instances that an application would
 * have, and the classes that other examples declare. Each example is a module of its own, in which what it declares
 * hides these. The packages that an example imports and this repository does not install are declared here too, with
 * only the members that the examples use.
 */
export const PRELUDE = `declare class User {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}
declare class Photo {
  id: number;
  filename: string;
}
declare class Album {
  id: number;
  name: string;
  photos: Photo[];
}
declare const user: User;
declare const photo: Photo;
declare const userJson: object;
declare const usersJson: object[];
declare const albumJson: object;
declare const fromPlainUser: object;
declare const order: object;
declare const orders: import('mongodb').Collection;
declare const UserModel: { findOne(filter: object): Promise<{ toJSON(): object } | null> };
declare module '@angular/common/http' {
  export function httpResource<T>(
    url: () => string,
    options: { parse: (body: unknown) => T },
  ): { value(): T | undefined; error(): Error | undefined };
}
declare module '@angular/core' {
  export function signal<T>(value: T): () => T;
}
declare module 'mongodb' {
  export class ObjectId {
    constructor(text?: string);
    static isValid(text: string): boolean;
  }
  export interface Collection {
    insertOne(document: Record<string, unknown>): Promise<unknown>;
  }
}
declare module '@kken94/class-validator' {
  export function IsInstance(type: abstract new (...args: any[]) => unknown): (target: any, context: any) => void;
  export function IsString(): (target: any, context: any) => void;
  export function validate(object: object, options?: object): Promise<object[]>;
}
declare module '@kken94/class-validator/mapped-types' {
  export function PartialType<T>(type: abstract new (...args: any[]) => T): new () => Partial<T>;
}
declare module '@nestjs/common' {
  export interface INestApplication {
    get<T>(type: abstract new (...args: any[]) => T): T;
    useGlobalInterceptors(...interceptors: object[]): this;
    useGlobalPipes(...pipes: object[]): this;
  }
  interface TransformerPackage {
    plainToInstance<T>(cls: new (...args: any[]) => T, plain: unknown, options?: object): T | T[];
    classToPlain(object: unknown, options?: object): Record<string, any> | Record<string, any>[];
  }
  export class ClassSerializerInterceptor {
    constructor(reflector: import('@nestjs/core').Reflector, options?: { transformerPackage?: TransformerPackage });
  }
  export class ValidationPipe {
    constructor(options?: { transform?: boolean; transformerPackage?: TransformerPackage; validatorPackage?: object });
  }
}
declare module '@nestjs/core' {
  export class Reflector {
    get(key: string, target: object): unknown;
  }
}
`;

/** The settings of the two compilations, as in a tsconfig.json: standard decorators, and experimentalDecorators. */
export const COMPILER_OPTIONS = {
  standard: {
    target: 'es2022',
    lib: ['es2022', 'dom'],
    module: 'nodenext',
    moduleResolution: 'nodenext',
    types: [],
    strict: true,
    skipLibCheck: false,
    noEmit: true,
  },
  experimental: {
    target: 'es2022',
    lib: ['es2022', 'dom'],
    module: 'nodenext',
    moduleResolution: 'nodenext',
    types: [],
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
  },
};
