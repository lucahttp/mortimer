import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        headers: {
            // Required for SharedArrayBuffer (used by ONNX Runtime / Transformers.js sometimes)
            "Cross-Origin-Opener-Policy": "same-origin",
            "Cross-Origin-Embedder-Policy": "require-corp",
        }
    },
    optimizeDeps: {
        exclude: ['@huggingface/transformers', 'onnxruntime-web']
    },
    assetsInclude: ['**/*.wasm']
})
