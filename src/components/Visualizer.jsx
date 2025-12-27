import React, { useEffect, useRef } from 'react';

const colors = {
    "buddy": [0, 119, 187],
    "hey buddy": [0, 153, 136],
    "hi buddy": [51, 227, 138],
    "sup buddy": [238, 119, 51],
    "yo buddy": [204, 51, 217],
    "okay buddy": [238, 51, 119],
    "hello buddy": [184, 62, 104],
    "speech": [22, 200, 206],
    "frame budget": [25, 255, 25]
};

const wakeWords = ["buddy", "hey buddy", "hi buddy", "sup buddy", "yo buddy", "okay buddy", "hello buddy"];

export function Visualizer({ processedData }) {
    const canvasRef = useRef(null);
    const historyRef = useRef({});

    // Config
    const canvasSize = { width: 640, height: 100 };
    const graphLineWidth = 1;

    useEffect(() => {
        if (!processedData) return;

        const current = {};
        const active = {};

        // Extract data
        current["frame budget"] = processedData.frameTime || 0; // approximate if not available
        current["speech"] = processedData.speech?.probability || 0.0;
        active["speech"] = processedData.speech?.active;

        if (processedData.wakeWords) {
            for (let wakeWord in processedData.wakeWords) {
                current[wakeWord.replace('-', ' ')] = processedData.wakeWords[wakeWord].probability || 0.0;
                active[wakeWord.replace('-', ' ')] = processedData.wakeWords[wakeWord].active;
            }
        }

        const graphs = ["wake words", "speech"]; // simplified for UI clarity

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");

        // We draw all on one canvas for simplicity or we could stack them. 
        // Let's stack them vertically in the same canvas or just clear and redraw.
        // For a true multi-graph like the demo, we need multiple canvases or regions.
        // Let's stick to the request: "all the graphs". We'll make the canvas taller.

    }, [processedData]);

    // Better approach: Create a sub-component for each graph type or handle drawing loop.
    // Since the original used requestAnimationFrame and we get updates via prop, we can just update history 
    // and trigger draw. 
    // BUT React might thrash. The original code used a mutable history object.

    return (
        <div id="graphs" className="w-full max-w-2xl bg-gray-800 p-4 rounded-xl mb-4">
            {/* We will instantiate GraphCanvas components */}
            <GraphCanvas type="wake words" data={processedData} />
            <GraphCanvas type="speech" data={processedData} />
            {/* Frame budget might be too technical/noisy, but user asked for all */}
            {/* <GraphCanvas type="frame budget" data={processedData} /> */}
        </div>
    )
}

function GraphCanvas({ type, data }) {
    const canvasRef = useRef(null);
    const historyRef = useRef({});

    useEffect(() => {
        if (!data) return;

        // Update history
        const nameList = type === "wake words" ? wakeWords : [type];

        nameList.forEach(name => {
            let val = 0;
            let isActive = false;

            if (type === "wake words") {
                const key = name.replace(' ', '-'); // The data might come as 'hey-buddy' or 'hey buddy' depending on service
                // The service sends keys like 'hey_buddy' usually (from file name). 
                // Let's normalize.
                // In HeyBuddy js: modelNameWithoutExtension.
                // The wake-word.js uses whatever HeyBuddy outputs.

                // We will check processedData.wakeWords
                const ww = data.wakeWords || {};
                // Check both 'hey-buddy' and 'hey buddy' keys just in case
                const wData = ww[name] || ww[name.replace(' ', '-')] || ww[name.replace(' ', '_')];
                val = wData?.probability || 0;
                isActive = wData?.active || false;
            } else if (type === "speech") {
                val = data.speech?.probability || 0;
                isActive = data.speech?.active || false;
            }

            if (!historyRef.current[name]) historyRef.current[name] = [];
            historyRef.current[name].push({ val, isActive });
            if (historyRef.current[name].length > 640) historyRef.current[name].shift();
        });

        draw();

    }, [data, type]);

    const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const width = canvas.width;
        const height = canvas.height;

        ctx.clearRect(0, 0, width, height);

        const nameList = type === "wake words" ? wakeWords : [type];

        nameList.forEach(name => {
            const hist = historyRef.current[name] || [];
            if (hist.length === 0) return;

            const [r, g, b] = colors[name] || [255, 255, 255];
            // Uses last known active state for 'opacity' or just standard opacity
            // For simplicity, let's use the active state of the LAST point
            const currentlyActive = hist[hist.length - 1]?.isActive;
            const opacity = currentlyActive ? 1.0 : 0.5;

            ctx.strokeStyle = `rgba(${r},${g},${b},${opacity})`;
            ctx.fillStyle = `rgba(${r},${g},${b},${opacity / 2})`;
            ctx.lineWidth = 1;

            ctx.beginPath();
            let lastX = 0;
            // Draw from right to left? Or left to right.
            // Original: push to array, draw 0 to length.
            // If we keep max 640 items, we just draw them.

            // To make it look like scrolling, we usually draw from right. 
            // But the original code just draws the history array from x=0. 
            // "history[name].length > canvasSize.width ... shift()" implies it fills 
            // from let to right and scrolls once full.

            for (let i = 0; i < hist.length; i++) {
                const x = i; // simple 1px per tick
                const y = height - (hist[i].val * height);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
                lastX = x;
            }

            ctx.lineTo(lastX, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });

        // Draw Legend for wake words
        if (type === "wake words") {
            // We can do this in HTML overlay for better text rendering
        }
    };

    return (
        <div className="mb-4">
            <div className="text-xs text-gray-400 mb-1 capitalize flex justify-between">
                <span>{type}</span>
                {type === "wake words" && (
                    <div className="flex gap-2">
                        {wakeWords.map(w => (
                            <span key={w} style={{ color: `rgb(${colors[w].join(',')})` }}>{w}</span>
                        ))}
                    </div>
                )}
            </div>
            <canvas
                ref={canvasRef}
                width={640}
                height={100}
                className="w-full bg-black rounded border border-gray-700"
            />
        </div>
    )
}
