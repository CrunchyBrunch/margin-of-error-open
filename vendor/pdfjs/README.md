pdf.js 6.5.438 (Mozilla, Apache-2.0). From the npm package `pdfjs-dist`: `build/pdf.min.mjs` → `pdf.js`,
`build/pdf.worker.min.mjs` → `pdf.worker.js`. Loaded only when you import a PDF. It reads text on this computer and sends nothing.

Changed by `tools/pdfjs.js`, and only in form: each module is wrapped as a plain script, and `import.meta.url` is an empty text.
Browsers refuse modules from a double-clicked file, so before this the game could not read a PDF there.
