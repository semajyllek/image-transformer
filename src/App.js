import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import './index.css';

import { normalizeAngle } from './utils/transformationFunctions';
import {
  ALGORITHMS,
  algorithmLabel,
  applyStep,
  runPipeline,
  imageToImageData,
  describeParams
} from './utils/pipeline';
import { GlitchOverlay, CrtOverlay } from './components/Effects';

// Which parameters each algorithm uses (everything else is ignored when saving a step)
const PARAM_KEYS = {
  threshold: ['thresholdValue'],
  canny: ['cannyLow', 'cannyHigh'],
  segmentation: ['segmentTolerance', 'segmentMinSize', 'colorScheme'],
  contrast: ['contrastValue'],
  brightness: ['brightnessValue'],
  sharpen: ['sharpnessValue'],
  transparency: ['selectedColor', 'toleranceValue'],
  rotation: ['rotationAngle']
};

const COLOR_SCHEMES = [
  { value: 'rainbow', label: 'Rainbow' },
  { value: 'pastel', label: 'Pastel' },
  { value: 'grayscale', label: 'Grayscale' },
  { value: 'highContrast', label: 'High Contrast' }
];

const PREVIEW_DEBOUNCE_MS = 150;
// Too slow on large photos to re-run on every slider change: previewed on demand instead
const MANUAL_PREVIEW = new Set(['segmentation']);
const EFFECTS_STORAGE_KEY = 'image-transformer:effects';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const initialEffectsEnabled = () => {
  try {
    const stored = window.localStorage.getItem(EFFECTS_STORAGE_KEY);
    if (stored === 'on') return true;
    if (stored === 'off') return false;
  } catch (e) {
    // localStorage unavailable (private mode etc.) - fall through to default
  }
  return !prefersReducedMotion();
};

/** Draws an ImageData into a visible canvas. Optional onPick reports the clicked pixel colour. */
const ImageCanvas = ({ imageData, className, style, onPick }) => {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !imageData) return;
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.putImageData(imageData, 0, 0);
  }, [imageData]);

  const handleClick = (e) => {
    if (!onPick || !imageData) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(imageData.width - 1, Math.floor((e.clientX - rect.left) * (imageData.width / rect.width)));
    const y = Math.min(imageData.height - 1, Math.floor((e.clientY - rect.top) * (imageData.height / rect.height)));
    const i = (y * imageData.width + x) * 4;
    onPick({ r: imageData.data[i], g: imageData.data[i + 1], b: imageData.data[i + 2] });
  };

  return <canvas ref={ref} className={className} style={style} onClick={onPick ? handleClick : undefined} />;
};

const Slider = ({ label, value, min, max, onChange }) => (
  <div className="mb-3">
    <div className="flex justify-between text-xs mb-1">
      <span>{label}: {value}</span>
      <span>[{min}:{max}]</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(parseInt(e.target.value, 10))}
      className="w-full h-2 bg-gray-700 rounded-full appearance-none cursor-pointer"
    />
  </div>
);

const smallButton = 'px-2 py-1 text-xs bg-black hover:bg-gray-800 text-green-400 border border-green-500';

const App = () => {
  // Source image
  const [originalImage, setOriginalImage] = useState(null);
  const [fileName, setFileName] = useState('image');
  const [activeTransforms, setActiveTransforms] = useState([]);

  // Visual effects
  const [effectsEnabled, setEffectsEnabled] = useState(initialEffectsEnabled);
  const [glitchEffect, setGlitchEffect] = useState(false);
  const [glitchIntensity, setGlitchIntensity] = useState(0);

  // Viewer
  const [livePreview, setLivePreview] = useState(true);
  const [zoomMode, setZoomMode] = useState('fit'); // 'fit' | 'actual'
  const [showingOriginal, setShowingOriginal] = useState(false);
  const [manualPreviewKey, setManualPreviewKey] = useState(null);
  const [busy, setBusy] = useState(false);

  // Algorithm and parameters ('' = nothing selected, so loading an image doesn't preview anything)
  const [currentAlgorithm, setCurrentAlgorithm] = useState('');
  const [thresholdValue, setThresholdValue] = useState(128);
  const [cannyLow, setCannyLow] = useState(50);
  const [cannyHigh, setCannyHigh] = useState(150);
  const [segmentTolerance, setSegmentTolerance] = useState(20);
  const [segmentMinSize, setSegmentMinSize] = useState(100);
  const [colorScheme, setColorScheme] = useState('rainbow');
  const [contrastValue, setContrastValue] = useState(100);
  const [brightnessValue, setBrightnessValue] = useState(100);
  const [sharpnessValue, setSharpnessValue] = useState(5);
  const [toleranceValue, setToleranceValue] = useState(30);
  const [selectedColor, setSelectedColor] = useState(null);
  const [rotationAngle, setRotationAngle] = useState(0);
  const [showColorPicker, setShowColorPicker] = useState(false);

  const [consoleLog, setConsoleLog] = useState([
    'SYSTEM INITIALIZED',
    'CYBERGRID IMAGE MATRIX v3.1.4',
    'QUANTUM RENDERER ONLINE',
    'NEURAL FILTERS READY',
    'AWAITING INPUT...'
  ]);
  const consoleRef = useRef(null);

  const addLog = (message) => setConsoleLog(prev => [...prev, message]);

  useEffect(() => {
    if (consoleRef.current) consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }, [consoleLog]);

  // ---- Effects ----------------------------------------------------------

  useEffect(() => {
    try {
      window.localStorage.setItem(EFFECTS_STORAGE_KEY, effectsEnabled ? 'on' : 'off');
    } catch (e) {
      // ignore
    }
    if (!effectsEnabled) {
      setGlitchEffect(false);
      return undefined;
    }
    const glitchInterval = setInterval(() => {
      if (Math.random() > 0.75) {
        setGlitchEffect(true);
        setGlitchIntensity(Math.random() * 0.8 + 0.2);
        setTimeout(() => setGlitchEffect(false), 150 + Math.random() * 350);
      }
    }, 4000);
    return () => clearInterval(glitchInterval);
  }, [effectsEnabled]);

  const triggerGlitch = () => {
    if (!effectsEnabled) return;
    setGlitchEffect(true);
    setGlitchIntensity(Math.random() * 0.6 + 0.4);
    setTimeout(() => setGlitchEffect(false), 300);
  };

  // ---- Pipeline ---------------------------------------------------------

  // Pixels of the uploaded image
  const sourceData = useMemo(
    () => (originalImage ? imageToImageData(originalImage) : null),
    [originalImage]
  );

  // Result of all applied steps (recomputed from scratch whenever the step list changes)
  const committedData = useMemo(
    () => (sourceData ? runPipeline(sourceData, activeTransforms) : null),
    [sourceData, activeTransforms]
  );

  const allParams = useMemo(() => ({
    thresholdValue, cannyLow, cannyHigh, segmentTolerance, segmentMinSize, colorScheme,
    contrastValue, brightnessValue, sharpnessValue, toleranceValue, selectedColor, rotationAngle
  }), [thresholdValue, cannyLow, cannyHigh, segmentTolerance, segmentMinSize, colorScheme,
    contrastValue, brightnessValue, sharpnessValue, toleranceValue, selectedColor, rotationAngle]);

  // The step currently being configured (not yet applied)
  const draft = useMemo(() => {
    const params = {};
    (PARAM_KEYS[currentAlgorithm] || []).forEach(k => { params[k] = allParams[k]; });
    return { type: currentAlgorithm, params };
  }, [currentAlgorithm, allParams]);

  // Debounce so dragging a slider doesn't recompute on every tick
  const [debouncedDraft, setDebouncedDraft] = useState(draft);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedDraft(draft), PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [draft]);

  const draftRunnable = currentAlgorithm !== '' &&
    !(currentAlgorithm === 'transparency' && !selectedColor);

  const draftKey = JSON.stringify(draft);
  const isManualPreview = MANUAL_PREVIEW.has(currentAlgorithm);

  const previewData = useMemo(() => {
    if (!committedData || !draftRunnable) return null;
    if (MANUAL_PREVIEW.has(draft.type)) {
      // Only show a preview the user asked for, and only while its settings are unchanged
      return manualPreviewKey === draftKey ? applyStep(committedData, draft.type, draft.params) : null;
    }
    if (!livePreview) return null;
    // Ignore a stale debounced draft from a different algorithm (e.g. right after applying)
    if (debouncedDraft.type !== currentAlgorithm) return null;
    return applyStep(committedData, debouncedDraft.type, debouncedDraft.params);
  }, [livePreview, committedData, draftRunnable, debouncedDraft, currentAlgorithm, draft, draftKey, manualPreviewKey]);

  // Heavy recomputes block the main thread: flag busy, let the label paint, then do the work.
  // Busy clears once the resulting image has been computed.
  const runBusy = (fn) => {
    setBusy(true);
    setTimeout(fn, 30);
  };
  useEffect(() => { setBusy(false); }, [committedData, previewData]);

  const isPreviewing = previewData !== null;
  const outputData = showingOriginal ? sourceData : (previewData || committedData);

  // ---- Handlers ---------------------------------------------------------

  const loadFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setConsoleLog(prev => [...prev, `FILE_ACQUIRED: ${file.name}`]);
    setFileName(file.name.replace(/\.[^.]+$/, '') || 'image');
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setOriginalImage(img);
        setActiveTransforms([]);
        setCurrentAlgorithm('');
        setConsoleLog(prev => [...prev, `DIMENSIONS: ${img.width}x${img.height}px`, 'IMAGE ACQUISITION COMPLETE']);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }, []);

  const handleImageUpload = (e) => {
    loadFile(e.target.files[0]);
    e.target.value = ''; // allow re-selecting the same file
  };

  const handlePickColor = (color) => {
    setSelectedColor({ ...color });
    setShowColorPicker(false);
    addLog(`Selected color: RGB(${color.r}, ${color.g}, ${color.b})`);
  };

  const applyTransform = () => {
    if (!originalImage || !draftRunnable || busy) return;
    const step = { type: draft.type, label: algorithmLabel(draft.type), params: draft.params };
    addLog(`EXECUTING: ${step.type.toUpperCase()}_TRANSFORM`);
    runBusy(() => {
      setActiveTransforms(prev => [...prev, step]);
      setCurrentAlgorithm('');
      setManualPreviewKey(null);
      triggerGlitch();
    });
  };

  const removeTransform = (index) => {
    if (busy) return;
    addLog(`REMOVING: ${activeTransforms[index].type.toUpperCase()}_TRANSFORM`);
    runBusy(() => {
      setActiveTransforms(prev => prev.filter((_, i) => i !== index));
      triggerGlitch();
    });
  };

  const requestPreview = () => {
    if (busy || manualPreviewKey === draftKey) return;
    runBusy(() => setManualPreviewKey(draftKey));
  };

  const saveImage = () => {
    if (!committedData) return;
    addLog('EXPORTING PROCESSED IMAGE...');
    const canvas = document.createElement('canvas');
    canvas.width = committedData.width;
    canvas.height = committedData.height;
    canvas.getContext('2d').putImageData(committedData, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileName}-transformed.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setConsoleLog(prev => [...prev, 'FILE SAVED SUCCESSFULLY']);
    }, 'image/png');
  };

  const resetAll = () => {
    setActiveTransforms([]);
    setCurrentAlgorithm('');
    setThresholdValue(128);
    setCannyLow(50);
    setCannyHigh(150);
    setSegmentTolerance(20);
    setSegmentMinSize(100);
    setColorScheme('rainbow');
    setContrastValue(100);
    setBrightnessValue(100);
    setSharpnessValue(5);
    setToleranceValue(30);
    setSelectedColor(null);
    setRotationAngle(0);
    addLog('SYSTEM RESET COMPLETE');
  };

  // Close the colour picker with Escape
  useEffect(() => {
    if (!showColorPicker) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setShowColorPicker(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showColorPicker]);

  // ---- Rendering --------------------------------------------------------

  const renderParameterControls = () => {
    switch (currentAlgorithm) {
      case '':
        return <div className="text-green-500 text-xs py-2">Select an algorithm to configure it</div>;

      case 'threshold':
        return <Slider label="Threshold Value" value={thresholdValue} min={0} max={255} onChange={setThresholdValue} />;

      case 'rotation':
        return (
          <div>
            <Slider label="Rotation Angle (°, clockwise)" value={rotationAngle} min={-180} max={180} onChange={setRotationAngle} />
            <div className="flex justify-between">
              <button onClick={() => setRotationAngle(normalizeAngle(rotationAngle - 90))} className={smallButton}>-90°</button>
              <button onClick={() => setRotationAngle(0)} className={smallButton}>Reset</button>
              <button onClick={() => setRotationAngle(normalizeAngle(rotationAngle + 90))} className={smallButton}>+90°</button>
            </div>
          </div>
        );

      case 'canny':
        return (
          <>
            <Slider label="Low Threshold" value={cannyLow} min={0} max={255} onChange={setCannyLow} />
            <Slider label="High Threshold" value={cannyHigh} min={0} max={255} onChange={setCannyHigh} />
          </>
        );

      case 'segmentation':
        return (
          <>
            <Slider label="Segment Tolerance" value={segmentTolerance} min={5} max={50} onChange={setSegmentTolerance} />
            <Slider label="Minimum Segment Size" value={segmentMinSize} min={10} max={500} onChange={setSegmentMinSize} />
            <div className="mb-2">
              <div className="text-xs mb-1">Color Scheme:</div>
              <div className="relative">
                <select
                  value={colorScheme}
                  onChange={(e) => setColorScheme(e.target.value)}
                  className="w-full bg-black text-green-400 border border-green-500 py-1 px-2 text-xs appearance-none"
                >
                  {COLOR_SCHEMES.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <div className="absolute right-2 top-1/2 transform -translate-y-1/2 text-green-500 text-xs">▼</div>
              </div>
            </div>
          </>
        );

      case 'contrast':
        return <Slider label="Contrast" value={contrastValue} min={0} max={200} onChange={setContrastValue} />;

      case 'brightness':
        return <Slider label="Brightness" value={brightnessValue} min={0} max={200} onChange={setBrightnessValue} />;

      case 'sharpen':
        return <Slider label="Sharpness" value={sharpnessValue} min={0} max={10} onChange={setSharpnessValue} />;

      case 'transparency':
        return (
          <>
            <Slider label="Tolerance" value={toleranceValue} min={0} max={100} onChange={setToleranceValue} />
            <div>
              <div className="text-xs mb-1">Selected Color:</div>
              {selectedColor ? (
                <div className="flex items-center">
                  <div
                    className="w-6 h-6 border border-gray-600 mr-2"
                    style={{ backgroundColor: `rgb(${selectedColor.r}, ${selectedColor.g}, ${selectedColor.b})` }}
                  />
                  <span className="text-xs">RGB({selectedColor.r}, {selectedColor.g}, {selectedColor.b})</span>
                </div>
              ) : (
                <div className="text-xs text-red-400">No color selected</div>
              )}
            </div>
            <button onClick={() => setShowColorPicker(true)} className={`mt-2 ${smallButton}`}>
              Pick Color from Image
            </button>
          </>
        );

      default:
        return <div className="text-green-500 text-xs py-2">No parameters required for this transform</div>;
    }
  };

  const outputStatus = busy
    ? 'PROCESSING...'
    : showingOriginal
    ? 'SHOWING ORIGINAL'
    : isPreviewing
      ? `PREVIEW: ${algorithmLabel(currentAlgorithm)} (not applied)`
      : activeTransforms.length > 0
        ? `${activeTransforms.length} STEP${activeTransforms.length > 1 ? 'S' : ''} APPLIED`
        : 'NO TRANSFORMS APPLIED';

  const compareHandlers = {
    onPointerDown: () => setShowingOriginal(true),
    onPointerUp: () => setShowingOriginal(false),
    onPointerLeave: () => setShowingOriginal(false),
    onKeyDown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setShowingOriginal(true); } },
    onKeyUp: () => setShowingOriginal(false),
    onBlur: () => setShowingOriginal(false)
  };

  return (
    <div
      className="min-h-screen bg-black text-green-400 font-mono relative overflow-hidden"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); }}
    >
      {/* Header */}
      <header className="border-b border-green-500 p-4 mb-0">
        <div className="flex justify-between items-center">
          <div className="w-32" />
          <h1 className="text-2xl font-bold tracking-wider text-center uppercase flex-1">
            Image Transformer
          </h1>
          <div className="w-32 flex justify-end">
            <button
              onClick={() => setEffectsEnabled(v => !v)}
              aria-pressed={effectsEnabled}
              title="Toggle flicker, glitch and scanline effects"
              className="text-xs border border-green-500 px-2 py-1 hover:bg-gray-800"
            >
              FX: {effectsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-col md:flex-row">
        {/* Left panel - controls */}
        <div className="w-full md:w-2/5 bg-gray-900 border-r border-green-500">
          <div className="border-b border-green-500 relative">
            <div className="bg-green-500 text-black px-2 flex justify-between">
              <span>COMMAND_INTERFACE</span>
              <span>█</span>
            </div>
            <div className="p-4">
              <div ref={consoleRef} className="bg-black border border-green-500 p-2 h-32 overflow-auto text-xs mb-4">
                {consoleLog.map((log, index) => (
                  <div key={index} className="text-green-400">
                    <span className="text-green-600">{'>'}</span> {log}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* File Acquisition */}
          <div className="border-b border-green-500">
            <div className="bg-gray-800 text-green-400 px-2 py-1">{'> FILE_ACQUISITION'}</div>
            <div className="p-2">
              <label className="flex flex-col items-center px-4 py-2 bg-black hover:bg-gray-800 text-green-400 border border-green-500 cursor-pointer">
                <span className="text-xs">[ SELECT TARGET IMAGE ]</span>
                <span className="text-xs text-green-700">or drop an image anywhere</span>
                <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
              </label>
              <div className="text-xs text-green-700 mt-2 text-center">
                Images are processed locally in your browser and never uploaded.
              </div>
            </div>
          </div>

          {originalImage && (
            <>
              {/* Algorithm Selection */}
              <div className="border-b border-green-500">
                <div className="bg-gray-800 text-green-400 px-2 py-1">{'> SELECT_ALGORITHM'}</div>
                <div className="p-2">
                  <div className="relative">
                    <select
                      value={currentAlgorithm}
                      onChange={(e) => setCurrentAlgorithm(e.target.value)}
                      aria-label="Algorithm"
                      className="w-full bg-black text-green-400 border border-green-500 p-2 appearance-none"
                    >
                      <option value="">-- choose a transform --</option>
                      {ALGORITHMS.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    <div className="absolute right-2 top-1/2 transform -translate-y-1/2 text-green-500">▼</div>
                  </div>
                  <label className="flex items-center gap-2 text-xs mt-2 cursor-pointer">
                    <input type="checkbox" checked={livePreview} onChange={(e) => setLivePreview(e.target.checked)} />
                    Live preview
                  </label>
                </div>
              </div>

              {/* Algorithm Parameters */}
              <div className="border-b border-green-500">
                <div className="bg-gray-800 text-green-400 px-2 py-1">{'> ALGORITHM_PARAMETERS'}</div>
                <div className="p-4 bg-gray-900">
                  {renderParameterControls()}
                  {isManualPreview && (
                    <div className="text-xs text-green-700 mt-2">Slow on large images: press PREVIEW to see the result.</div>
                  )}
                </div>
              </div>

              {/* Execute */}
              <div className="border-b border-green-500">
                {isManualPreview && draftRunnable && (
                  <button
                    onClick={requestPreview}
                    disabled={busy || manualPreviewKey === draftKey}
                    className="w-full py-2 bg-black text-yellow-400 hover:bg-gray-800 border-b border-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="This algorithm is slow on large images, so it previews on demand"
                  >
                    [ PREVIEW ]
                  </button>
                )}
                <button
                  onClick={applyTransform}
                  disabled={!draftRunnable || busy}
                  className="w-full py-2 bg-black text-green-400 hover:bg-gray-800 border-none disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  [ APPLY_TRANSFORM ]
                </button>
              </div>
            </>
          )}

          {/* Active Transforms */}
          {activeTransforms.length > 0 && (
            <div>
              <div className="bg-gray-800 text-green-400 px-2 py-1">{'> ACTIVE_TRANSFORMS'}</div>
              <div className="p-2">
                {activeTransforms.map((transform, index) => (
                  <div key={index} className="flex justify-between items-center bg-black border border-green-500 p-2 mb-2">
                    <span className="text-xs">
                      {index + 1} :: {transform.label}
                      {describeParams(transform.type, transform.params) && (
                        <span className="text-green-700"> ({describeParams(transform.type, transform.params)})</span>
                      )}
                    </span>
                    <button
                      onClick={() => removeTransform(index)}
                      aria-label={`Remove step ${index + 1}`}
                      className="text-red-500 border border-red-500 px-1 text-xs"
                    >
                      [X]
                    </button>
                  </div>
                ))}
                <button
                  onClick={resetAll}
                  className="w-full mt-2 py-2 bg-black text-red-400 hover:bg-red-900 border border-red-500"
                >
                  [ RESET_SYSTEM ]
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right panel - images */}
        <div className="w-full md:w-3/5">
          {/* Original (thumbnail) */}
          <div className="border-b border-blue-500 relative">
            <div className="bg-blue-500 text-black px-2 flex justify-between">
              <span>SOURCE_MATRIX</span>
              <span>{originalImage ? `${originalImage.width}×${originalImage.height}` : '▣'}</span>
            </div>
            <div className="flex items-center justify-center bg-gray-900 p-4" style={{ minHeight: '120px' }}>
              {originalImage ? (
                <div className="inline-block border border-blue-500 p-1">
                  <img src={originalImage.src} alt="Original" className="max-w-full h-auto mx-auto" style={{ maxHeight: '160px' }} />
                </div>
              ) : (
                <div className="border border-dashed border-blue-500 p-8 text-center">
                  <div className="text-blue-400">NO_INPUT_DETECTED</div>
                  <div className="text-xs text-blue-300 mt-2">SELECT OR DROP A TARGET IMAGE</div>
                </div>
              )}
            </div>
          </div>

          {/* Output viewer */}
          <div className="border-b border-green-500 relative">
            <div className="bg-green-500 text-black px-2 flex justify-between">
              <span>PROCESSED_OUTPUT</span>
              <span>{outputData ? `${outputData.width}×${outputData.height}` : '▣'}</span>
            </div>

            {outputData && (
              <div className="flex flex-wrap items-center gap-2 px-2 py-1 bg-gray-800 text-xs">
                <span className={busy || (isPreviewing && !showingOriginal) ? 'text-yellow-400' : 'text-green-400'}>
                  {outputStatus}
                </span>
                <div className="flex-1" />
                <button {...compareHandlers} className={`${smallButton} select-none`} title="Hold to see the original image">
                  HOLD TO COMPARE
                </button>
                <button onClick={() => setZoomMode(m => (m === 'fit' ? 'actual' : 'fit'))} className={smallButton}>
                  {zoomMode === 'fit' ? 'ZOOM: FIT' : 'ZOOM: 100%'}
                </button>
                <button
                  onClick={saveImage}
                  disabled={activeTransforms.length === 0}
                  title={isPreviewing ? 'Exports applied steps only; apply the preview to include it' : 'Download as PNG'}
                  className={`${smallButton} disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  EXPORT PNG
                </button>
              </div>
            )}

            <div className="bg-gray-900 p-4">
              {outputData ? (
                <div
                  className={zoomMode === 'fit' ? 'flex justify-center' : 'overflow-auto'}
                  style={zoomMode === 'actual' ? { maxHeight: '75vh' } : undefined}
                >
                  <ImageCanvas
                    imageData={outputData}
                    className="checkerboard border border-green-500 block"
                    style={zoomMode === 'fit'
                      ? { maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }
                      : { maxWidth: 'none' }}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center" style={{ minHeight: '250px' }}>
                  <div className="border border-dashed border-green-500 p-8 text-center">
                    <div className="text-green-400">NO_TRANSFORMS_APPLIED</div>
                    <div className="text-xs text-green-300 mt-2">LOAD AN IMAGE TO BEGIN</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="border-t border-green-500 p-2 text-xs flex justify-between">
        <div>SYS.STATUS: OPERATIONAL</div>
        <div className={effectsEnabled ? 'animate-pulse' : ''}>[SYSTEM ACTIVE]</div>
      </footer>

      {effectsEnabled && glitchEffect && <GlitchOverlay glitchIntensity={glitchIntensity} />}
      {effectsEnabled && <CrtOverlay />}

      {/* Color Picker Modal - picks from the image the transparency step would be applied to */}
      {showColorPicker && committedData && (
        <div className="fixed inset-0 bg-black bg-opacity-75 z-50 flex items-center justify-center" role="dialog" aria-label="Pick a color">
          <div className="bg-gray-900 border border-green-500 p-4 max-w-3xl max-h-full overflow-auto">
            <div className="flex justify-between mb-4">
              <h3 className="text-green-400">Pick a color from the image</h3>
              <button onClick={() => setShowColorPicker(false)} className="text-red-500 border border-red-500 px-2">[X]</button>
            </div>
            <ImageCanvas
              imageData={committedData}
              onPick={handlePickColor}
              className="checkerboard cursor-crosshair border border-gray-600 block"
              style={{ maxWidth: '100%', maxHeight: '70vh' }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
