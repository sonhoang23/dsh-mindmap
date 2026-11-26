import Schema from "@deepseek-ai/schemastery";
// src/index.ts
/** Native-first plugin; no custom host filesystem I/O. */
const Config = Schema.object({});
const name = "dsh-mindmap";
const inject = [];
function apply(_ctx, _config) {}
export { Config, apply, inject, name };
