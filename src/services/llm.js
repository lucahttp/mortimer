import { GoogleGenerativeAI } from "@google/generative-ai";

export class LLMService {
    constructor() {
        this.ollamaUrl = "http://localhost:11434";
        this.geminiKey = localStorage.getItem("gemini_key") || "";
        this.mode = localStorage.getItem("llm_mode") || "ollama"; // 'ollama' or 'gemini'
        this.model = localStorage.getItem("llm_model") || "llama3"; // default for ollama
    }

    setGeminiKey(key) {
        this.geminiKey = key;
        localStorage.setItem("gemini_key", key);
    }

    setMode(mode) {
        this.mode = mode;
        localStorage.setItem("llm_mode", mode);
    }

    setModel(model) {
        console.log("LLMService: Setting model to", model);
        this.model = model;
        localStorage.setItem("llm_model", model);
    }

    async getModels() {
        try {
            const response = await fetch(`${this.ollamaUrl}/api/tags`);
            if (!response.ok) throw new Error("Failed");
            const data = await response.json();
            return data.models.map(m => m.name);
        } catch (error) {
            console.error("Failed to fetch Ollama models", error);
            // Return some defaults if offline or failing
            return [];
        }
    }

    async generate(prompt) {
        if (this.mode === 'gemini') {
            return this.generateGemini(prompt);
        } else {
            return this.generateOllama(prompt);
        }
    }

    async generateOllama(prompt) {
        try {
            const response = await fetch(`${this.ollamaUrl}/api/generate`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    model: this.model,
                    prompt: prompt,
                    stream: false
                }),
            });
            const data = await response.json();
            return data.response;
        } catch (error) {
            console.error("Ollama error:", error);
            throw new Error("Failed to connect to Ollama. Make sure it's running with OLLAMA_ORIGINS=\"*\" or similar CORS settings.");
        }
    }

    async generateGemini(prompt) {
        if (!this.geminiKey) {
            throw new Error("Gemini API key is missing.");
        }
        const genAI = new GoogleGenerativeAI(this.geminiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(prompt);
        return result.response.text();
    }
}
