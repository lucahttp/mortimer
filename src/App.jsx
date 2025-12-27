import React, { useState, useEffect, useRef, useCallback } from 'react';
import { WakeWordService } from './services/wake-word';
import { LLMService } from './services/llm';
import { Visualizer } from './components/Visualizer';
import { PipelineStatus } from './components/PipelineStatus';

function App() {
    const [status, setStatus] = useState('idle'); // idle, listening-wake, recording, transcribing, thinking, speaking
    const [messages, setMessages] = useState([]);
    const [statusText, setStatusText] = useState("Initializing...");
    const [transcription, setTranscription] = useState("");
    const [processedData, setProcessedData] = useState(null);
    const [ollamaModels, setOllamaModels] = useState([]);

    // Settings
    const [nativeVoices, setNativeVoices] = useState([]);
    const [params, setParams] = useState({
        llmMode: localStorage.getItem("llm_mode") || "ollama",
        geminiKey: localStorage.getItem("gemini_key") || "",
        ollamaModel: localStorage.getItem("llm_model") || "llama3",
        ttsProvider: localStorage.getItem("tts_provider") || "local",
        nativeVoiceURI: localStorage.getItem("native_voice_uri") || ""
    });

    const wakeWordServiceRef = useRef(null);
    const sttWorkerRef = useRef(null);
    const ttsWorkerRef = useRef(null);
    const llmServiceRef = useRef(new LLMService());

    // Initialize Workers and Native Voices
    useEffect(() => {
        sttWorkerRef.current = new Worker(new URL('./workers/stt-worker.js', import.meta.url), { type: 'module' });
        ttsWorkerRef.current = new Worker(new URL('./workers/tts-worker.js', import.meta.url), { type: 'module' });

        // ... existing worker setup ...

        sttWorkerRef.current.onmessage = (e) => {
            // ... existing STT handler ...
            const { status, output } = e.data;
            if (status === 'loading') {
                setStatusText(output?.data || "Loading STT...");
            } else if (status === 'ready') {
                console.log("STT Ready");
                setStatusText("Waiting for 'Hey Buddy'...");
                setStatus('listening-wake');
            } else if (status === 'complete') {
                const text = output[0];
                console.log("STT Output:", text);
                if (text && text.trim().length > 0) {
                    setTranscription(text);
                    handleUserQuery(text);
                } else {
                    console.warn("STT returned empty text");
                    setStatus('listening-wake');
                    setStatusText("Waiting for 'Hey Buddy'...");
                    // Resume wake word if STT failed
                    if (wakeWordServiceRef.current) wakeWordServiceRef.current.resume();
                }
            }
        };

        ttsWorkerRef.current.onmessage = (e) => {
            const { status, output } = e.data;
            if (status === 'ready') {
                console.log("TTS Ready");
            } else if (status === 'complete') {
                playAudio(output);
            }
        };

        sttWorkerRef.current.postMessage({ type: 'load' });
        ttsWorkerRef.current.postMessage({ type: 'load' });

        // Load Native Voices
        const loadVoices = () => {
            const voices = window.speechSynthesis.getVoices();
            console.log("Loaded native voices:", voices.length);
            setNativeVoices(voices);
            // Default to first voice if preference not set/invalid
            if (voices.length > 0 && !params.nativeVoiceURI) {
                setParams(prev => ({ ...prev, nativeVoiceURI: voices[0].voiceURI }));
            }
        };

        loadVoices();
        window.speechSynthesis.onvoiceschanged = loadVoices;

        // Fetch models
        llmServiceRef.current.getModels().then(setOllamaModels);

        return () => {
            sttWorkerRef.current?.terminate();
            ttsWorkerRef.current?.terminate();
            window.speechSynthesis.onvoiceschanged = null;
        };
    }, []);

    // ... existing Verify selected model useEffect ...
    // Verify selected model exists in loaded list, otherwise default to first available
    useEffect(() => {
        if (ollamaModels.length > 0 && !ollamaModels.includes(params.ollamaModel)) {
            console.log(`Current model '${params.ollamaModel}' not found in list. Auto-switching to '${ollamaModels[0]}'`);
            setParams(prev => ({ ...prev, ollamaModel: ollamaModels[0] }));
        }
    }, [ollamaModels, params.ollamaModel]);

    // Update LLM Service settings when params change (expanded for local storage persistence of new params)
    useEffect(() => {
        llmServiceRef.current.setMode(params.llmMode);
        llmServiceRef.current.setGeminiKey(params.geminiKey);
        llmServiceRef.current.setModel(params.ollamaModel);

        localStorage.setItem("tts_provider", params.ttsProvider);
        localStorage.setItem("native_voice_uri", params.nativeVoiceURI);
    }, [params]);

    // ... startWakeWord and handleAudioCapture remain same ...
    const startWakeWord = async () => {
        if (!wakeWordServiceRef.current) {
            wakeWordServiceRef.current = new WakeWordService({
                modelPath: ["buddy", "hey buddy", "hi buddy", "sup buddy", "yo buddy", "okay buddy", "hello buddy"].map(w => `/models/${w.replace(' ', '-')}.onnx`)
            });

            wakeWordServiceRef.current.setCallbacks(
                (name) => {
                    console.log("Wake Word Detected:", name);
                    setStatus('recording');
                    setStatusText("Listening to you...");
                    // Note: We do NOT pause here. HeyBuddy needs to keep running to record the query.
                },
                (data) => {
                    setProcessedData(data);
                },
                (audioBuffer) => {
                    // This fires when HeyBuddy VAD detects speech end
                    console.log("Recording complete, sent to STT. Length:", audioBuffer.length);
                    handleAudioCapture(audioBuffer);
                }
            );
            await wakeWordServiceRef.current.initialize();
        } else {
            // Ensure successful resume
            wakeWordServiceRef.current.resume();
        }
        setStatus('listening-wake');
        setStatusText("Listening for 'Hey Buddy'...");
    };

    const handleAudioCapture = (audioBuffer) => {
        // Pause wake word detection while we process
        if (wakeWordServiceRef.current) {
            wakeWordServiceRef.current.pause();
        }

        setStatus('transcribing');
        setStatusText("Transcribing audio...");

        sttWorkerRef.current.postMessage({ type: 'generate', data: { audio: audioBuffer, language: 'en' } });
    };


    const handleUserQuery = async (text) => {
        setStatus('thinking');
        setStatusText(`Thinking (Mode: ${params.llmMode})...`);
        setMessages(prev => [...prev, { role: 'user', content: text }]);

        try {
            const response = await llmServiceRef.current.generate(text);
            setMessages(prev => [...prev, { role: 'assistant', content: response }]);

            setStatus('speaking');
            setStatusText("Speaking...");

            if (params.ttsProvider === 'native') {
                speakNative(response);
            } else {
                ttsWorkerRef.current.postMessage({ text: response, speaker_id: 'cmu_us_slt_arctic-wav-arctic_a0001' });
            }
        } catch (e) {
            console.error("LLM Error", e);
            setStatusText("LLM Error: " + e.message);
            // Go back to listening after a short error display
            setTimeout(() => {
                setStatus('listening-wake');
                setStatusText("Waiting for 'Hey Buddy'...");
                if (wakeWordServiceRef.current) wakeWordServiceRef.current.resume();
            }, 3000);
        }
    };

    const speakNative = (text) => {
        const utterance = new SpeechSynthesisUtterance(text);
        if (params.nativeVoiceURI) {
            const voice = nativeVoices.find(v => v.voiceURI === params.nativeVoiceURI);
            if (voice) utterance.voice = voice;
        }

        utterance.onend = () => {
            // Go back to wake word listening
            startWakeWord();
        };

        utterance.onerror = (e) => {
            console.error("TTS Error", e);
            // Resume anyway
            startWakeWord();
        };

        window.speechSynthesis.speak(utterance);
    };

    const playAudio = (blob) => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => {
            // Go back to wake word listening
            startWakeWord();
        };
        audio.play();
    };

    const handleStart = () => {
        startWakeWord();
    };

    return (
        <div className="min-h-screen bg-gray-900 text-white p-8 flex flex-col items-center">
            <h1 className="text-4xl font-bold mb-8 text-blue-400">Voice Assistant</h1>

            <PipelineStatus currentStatus={status} />

            <div className="w-full max-w-md bg-gray-800 rounded-xl p-6 shadow-lg mb-8">
                <div className="mb-4 text-center">
                    <div className={`text-xl font-semibold mb-2 ${status === 'listening-wake' ? 'text-green-400' : 'text-blue-300'}`}>
                        {statusText}
                    </div>
                </div>

                {(
                    <button onClick={handleStart} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded transition">
                        Start Assistant
                    </button>
                )}
            </div>

            <Visualizer processedData={processedData} />

            {/* Transcript Display */}
            {transcription && (
                <div className="w-full max-w-2xl mb-4 bg-gray-800 p-4 rounded-lg border border-gray-700">
                    <div className="text-xs text-gray-400 uppercase tracking-widest mb-1">Live Transcript</div>
                    <div className="text-lg text-white font-mono">"{transcription}"</div>
                </div>
            )}

            <div className="w-full max-w-2xl bg-gray-800 rounded-xl p-6 shadow-lg flex-grow overflow-auto mb-8 h-64">
                {messages.length === 0 && <div className="text-gray-500 text-center italic mt-10">Conversation history will appear here...</div>}
                {messages.map((msg, i) => (
                    <div key={i} className={`mb-4 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                        <div className={`inline-block p-3 rounded-lg max-w-xs sm:max-w-sm text-sm ${msg.role === 'user' ? 'bg-blue-600' : 'bg-gray-700'}`}>
                            {msg.content}
                        </div>
                    </div>
                ))}
            </div>

            <div className="w-full max-w-md bg-gray-800 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-gray-400 mb-2">Settings</h3>
                <div className="grid grid-cols-1 gap-2 text-sm">
                    {/* TTS Provider Selection */}
                    <div className="flex flex-col">
                        <label className="text-xs text-gray-500 mb-1">TTS Provider</label>
                        <select
                            value={params.ttsProvider}
                            onChange={e => setParams({ ...params, ttsProvider: e.target.value })}
                            className="bg-gray-700 text-white p-2 rounded"
                        >
                            <option value="local">Local (Transformers.js)</option>
                            <option value="native">Browser Native (Edge/Chrome)</option>
                        </select>
                    </div>

                    {/* Native Voice Selection (only if native is selected) */}
                    {params.ttsProvider === 'native' && (
                        <div className="flex flex-col">
                            <label className="text-xs text-gray-500 mb-1">Voice</label>
                            <select
                                value={params.nativeVoiceURI}
                                onChange={e => setParams({ ...params, nativeVoiceURI: e.target.value })}
                                className="bg-gray-700 text-white p-2 rounded truncate"
                            >
                                {nativeVoices.map(v => (
                                    <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex flex-col">
                        <label className="text-xs text-gray-500 mb-1">LLM Mode</label>
                        <select
                            value={params.llmMode}
                            onChange={e => setParams({ ...params, llmMode: e.target.value })}
                            className="bg-gray-700 text-white p-2 rounded"
                        >
                            <option value="ollama">Local (Ollama)</option>
                            <option value="gemini">Cloud (Gemini)</option>
                        </select>
                    </div>

                    {params.llmMode === 'ollama' && (
                        <div className="flex flex-col">
                            <label className="text-xs text-gray-500 mb-1">Model</label>
                            <select
                                value={params.ollamaModel}
                                onChange={e => setParams({ ...params, ollamaModel: e.target.value })}
                                className="bg-gray-700 text-white p-2 rounded"
                            >
                                {ollamaModels.map(m => (
                                    <option key={m} value={m}>{m}</option>
                                ))}
                                {ollamaModels.length === 0 && <option value="llama3">llama3 (Default)</option>}
                            </select>
                        </div>
                    )}

                    {params.llmMode === 'gemini' && (
                        <input
                            type="password"
                            placeholder="Gemini API Key"
                            value={params.geminiKey}
                            onChange={e => setParams({ ...params, geminiKey: e.target.value })}
                            className="bg-gray-700 text-white p-2 rounded"
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

export default App; // Ensure this is not duplicated or malformed in final output


