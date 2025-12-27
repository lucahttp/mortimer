import React from 'react';

const steps = [
    { id: 'idle', label: 'Idle' },
    { id: 'listening-wake', label: 'Listening (Wake Word)' },
    { id: 'recording', label: 'Listening (User)' },
    { id: 'transcribing', label: 'Transcribing' },
    { id: 'thinking', label: 'Thinking (LLM)' },
    { id: 'speaking', label: 'Speaking (TTS)' },
];

export function PipelineStatus({ currentStatus }) {
    // Map internal status to the step index
    const getCurrentStepIndex = () => {
        switch (currentStatus) {
            case 'idle': return 0;
            case 'listening-wake': return 1;
            case 'recording': return 2;
            case 'transcribing': return 3; // New state I need to add to App.jsx
            case 'thinking': return 4;
            case 'speaking': return 5;
            default: return -1;
        }
    };

    const activeIndex = getCurrentStepIndex();

    return (
        <div className="w-full max-w-4xl mb-8">
            <div className="flex justify-between items-center relative">
                {/* Progress Bar Background */}
                <div className="absolute top-1/2 left-0 w-full h-1 bg-gray-700 -z-0"></div>

                {/* Progress Bar Fill */}
                <div
                    className="absolute top-1/2 left-0 h-1 bg-blue-500 transition-all duration-300 -z-0"
                    style={{ width: `${(Math.max(0, activeIndex) / (steps.length - 1)) * 100}%` }}
                ></div>

                {steps.map((step, index) => {
                    const isActive = index === activeIndex;
                    const isCompleted = index < activeIndex;

                    return (
                        <div key={step.id} className="flex flex-col items-center relative z-10">
                            <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 
                        ${isActive ? 'bg-blue-600 border-blue-400 scale-125' :
                                        isCompleted ? 'bg-blue-900 border-blue-600' : 'bg-gray-800 border-gray-600'}`}
                            >
                                {isCompleted ? (
                                    <span className="text-white text-xs">✓</span>
                                ) : (
                                    <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-white animate-pulse' : 'bg-transparent'}`}></div>
                                )}
                            </div>
                            <span className={`mt-2 text-xs font-mono transition-colors duration-300 ${isActive ? 'text-blue-300 font-bold' : 'text-gray-500'}`}>
                                {step.label}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
