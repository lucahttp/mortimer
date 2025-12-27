import {
    Tensor,
    AutoTokenizer,
    SpeechT5ForTextToSpeech,
    SpeechT5HifiGan,
} from "@huggingface/transformers";
import { encodeWAV } from "../audio-utils.js";

class MyTextToSpeechPipeline {
    static BASE_URL =
        "https://huggingface.co/datasets/Xenova/cmu-arctic-xvectors-extracted/resolve/main/";

    static model_id = "Xenova/speecht5_tts";
    static vocoder_id = "Xenova/speecht5_hifigan";

    static tokenizer_instance = null;
    static model_instance = null;
    static vocoder_instance = null;

    static async getInstance(progress_callback = null) {
        this.tokenizer_instance ??= AutoTokenizer.from_pretrained(this.model_id, {
            progress_callback,
        });

        this.model_instance ??= SpeechT5ForTextToSpeech.from_pretrained(
            this.model_id,
            {
                dtype: "fp32",
                progress_callback,
            },
        );

        this.vocoder_instance ??= SpeechT5HifiGan.from_pretrained(this.vocoder_id, {
            dtype: "fp32",
            progress_callback,
        });

        return new Promise(async (resolve, reject) => {
            const result = await Promise.all([
                this.tokenizer_instance,
                this.model_instance,
                this.vocoder_instance,
            ]);
            self.postMessage({
                status: "ready",
            });
            resolve(result);
        });
    }

    static async getSpeakerEmbeddings(speaker_id) {
        const speaker_embeddings_url = `${this.BASE_URL}${speaker_id}.bin`;
        const speaker_embeddings = new Tensor(
            "float32",
            new Float32Array(
                await (await fetch(speaker_embeddings_url)).arrayBuffer(),
            ),
            [1, 512],
        );
        return speaker_embeddings;
    }
}

const speaker_embeddings_cache = new Map();

self.addEventListener("message", async (event) => {
    const [tokenizer, model, vocoder] = await MyTextToSpeechPipeline.getInstance(
        (x) => {
            self.postMessage(x);
        },
    );

    if (!event.data.text) return; // Handle 'load' or empty messages
    const { input_ids } = tokenizer(event.data.text);
    const speaker_id = event.data.speaker_id || "cmu_us_slt_arctic-wav-arctic_a0001"; // Default speaker

    let speaker_embeddings = speaker_embeddings_cache.get(speaker_id);
    if (speaker_embeddings === undefined) {
        speaker_embeddings = await MyTextToSpeechPipeline.getSpeakerEmbeddings(
            speaker_id,
        );
        speaker_embeddings_cache.set(speaker_id, speaker_embeddings);
    }

    const { waveform } = await model.generate_speech(
        input_ids,
        speaker_embeddings,
        { vocoder },
    );

    const wav = encodeWAV(waveform.data);

    self.postMessage({
        status: "complete",
        output: new Blob([wav], { type: "audio/wav" }),
    });
});
