---
name: local-models
description: Why two libraries run local models, where the catalog comes from, and the rules for fit, consent and failure
keywords: [webgpu, webllm, transformers, qwen, gemma, 9b, catalog, vram, buffer, fit, crash, consent, download]
source: Product spec "user chooses the local model", 2026-12
updated: 2026-12-29
---

### Rule / Fact
- The user picks the model, per device (localStorage, not Evolu). A device limit is an advice. Only a missing WebGPU or a single buffer above `maxBufferSize` blocks a model.
- Transformers.js runs all models except Qwen3.5 9B, which runs with WebLLM (`webllm-worker.ts`).
- The catalog is the live Hugging Face list for `transformers.js`. The list without a search shows only `curated-models.ts`.
- A failure in the stage `load` or `gpu` marks a model as failed. A bad answer or a lost connection does not.
- The default model rule (`defaultModelId`) and the cache names `local-model-v2-<id>` must stay, or users lose their downloads.

### Why
- No ONNX build of Qwen3.5 9B loads in Transformers.js (checked 2026-12: the onnx-community one is for onnxruntime-genai). WebLLM has it, but has no Gemma 4 E4B and no vision for these models, so one library is not enough.
- WebGPU never tells the memory of the card. Chrome reports at most 2 GiB for `maxBufferSize`, also on a 16 GB card, so the budgets in `model-fit.ts` only rank devices.
- Measured on an RTX 4080 SUPER: a long prompt takes about twice the size of the files, and three times for 0.8B (Gemma 4 E4B: 5.2 GB of files, 8.7 GB of buffers).

### How to apply
- Before a model goes in the curated list, run it with a real graphics card: a job, a long prompt, and an image when it has vision. Write the measured memory.
- Processors of Transformers.js differ in the order of text, images and options. `vision-input.ts` holds the difference; the fake worker in e2e cannot find such a fault.
- The WebLLM library file comes from GitHub with a hash in `webllm-files.ts`. Update the hash together with the package.
- Code that holds the lock `vibe-local-model` calls `recoverWithLock` before it runs a model. Without it, a resumed job starts the model that crashed the tab.

Related: [[model-download]], [[binding-cost-label]], [[browser-checks]]
