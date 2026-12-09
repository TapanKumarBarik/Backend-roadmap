// The one file the QuickJS bundle is made from (see webapp/public/runner/README.txt): the loader of QuickJS compiled to WebAssembly, with an option to give it the
// bytes of emscripten-module.wasm directly (Node, which cannot fetch a file: address) instead of finding the file beside this one (a browser).
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-wasmfile-release-sync';

export const loadQuickJS = (options = {}) => newQuickJSWASMModuleFromVariant(options.wasmBinary ? newVariant(variant, { wasmBinary: options.wasmBinary }) : variant);
