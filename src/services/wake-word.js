import * as ort from 'onnxruntime-web';
import { HeyBuddy } from '../lib/hey-buddy/hey-buddy.js';

// Initialize ONNX Runtime
// Point to node_modules for Vite dev server (dynamic imports work there)
ort.env.wasm.wasmPaths = "/node_modules/onnxruntime-web/dist/";

export class WakeWordService {
    constructor(options = {}) {
        this.options = {
            modelPath: "/models/hey-buddy.onnx", // Default model
            // Use local paths for the supporting models
            vadModelPath: "/models/silero-vad.onnx",
            embeddingModelPath: "/models/speech-embedding.onnx",
            spectrogramModelPath: "/models/mel-spectrogram.onnx",
            ...options
        };
        this.heyBuddy = null;
        this.onDetectedCallback = null;
        this.onProcessedCallback = null;
        this.onRecordingCallback = null;
    }

    async initialize() {
        this.heyBuddy = new HeyBuddy(this.options);

        this.heyBuddy.onDetected((name) => {
            if (this.onDetectedCallback) {
                this.onDetectedCallback(name);
            }
        });

        this.heyBuddy.onProcessed((data) => {
            if (this.onProcessedCallback) {
                this.onProcessedCallback(data);
            }
        });

        this.heyBuddy.onRecording((buffer) => {
            if (this.onRecordingCallback) {
                this.onRecordingCallback(buffer);
            }
        });
    }

    setCallbacks(onDetected, onProcessed, onRecording) {
        this.onDetectedCallback = onDetected;
        this.onProcessedCallback = onProcessed;
        this.onRecordingCallback = onRecording;
    }

    start() {
        if (this.heyBuddy && this.heyBuddy.batcher) {
            this.heyBuddy.batcher.start();
        }
    }

    pause() {
        if (this.heyBuddy && this.heyBuddy.batcher) {
            this.heyBuddy.batcher.stop();
        }
    }

    resume() {
        if (this.heyBuddy && this.heyBuddy.batcher) {
            this.heyBuddy.batcher.start();
        }
    }
}
