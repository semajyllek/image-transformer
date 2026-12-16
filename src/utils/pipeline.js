import {
  applyGrayscale,
  applyThreshold,
  applyInvert,
  applyContrast,
  applyBrightness,
  applySharpen,
  applyColorTransparency,
  applySobelEdgeDetection,
  applyCannyEdgeDetection,
  applySegmentation,
  applyRotation
} from './transformationFunctions';

export const ALGORITHMS = [
  { value: 'grayscale', label: 'Grayscale' },
  { value: 'threshold', label: 'Threshold' },
  { value: 'edges', label: 'Edge Detection' },
  { value: 'canny', label: 'Canny Edge' },
  { value: 'segmentation', label: 'Segmentation' },
  { value: 'contrast', label: 'Contrast' },
  { value: 'brightness', label: 'Brightness' },
  { value: 'sharpen', label: 'Sharpen' },
  { value: 'invert', label: 'Invert Colors' },
  { value: 'transparency', label: 'Color Transparency' },
  { value: 'rotation', label: 'Rotate Image' }
];

export const algorithmLabel = (type) =>
  (ALGORITHMS.find(a => a.value === type) || { label: type }).label;

/**
 * Applies a single transform step. Pure: never mutates the input.
 * Returns the input unchanged if the step can't run (e.g. no colour picked).
 */
export const applyStep = (imageData, type, params = {}) => {
  switch (type) {
    case 'grayscale':
      return applyGrayscale(imageData);
    case 'threshold':
      return applyThreshold(imageData, params.thresholdValue);
    case 'edges':
      return applySobelEdgeDetection(imageData);
    case 'canny':
      return applyCannyEdgeDetection(imageData, params.cannyLow, params.cannyHigh);
    case 'segmentation':
      return applySegmentation(imageData, params.segmentTolerance, params.segmentMinSize, params.colorScheme);
    case 'contrast':
      return applyContrast(imageData, params.contrastValue);
    case 'brightness':
      return applyBrightness(imageData, params.brightnessValue);
    case 'sharpen':
      return applySharpen(imageData, params.sharpnessValue);
    case 'invert':
      return applyInvert(imageData);
    case 'transparency':
      return params.selectedColor
        ? applyColorTransparency(imageData, params.selectedColor, params.toleranceValue)
        : imageData;
    case 'rotation':
      return applyRotation(imageData, params.rotationAngle);
    default:
      return imageData;
  }
};

/** Runs a list of { type, params } steps in order. */
export const runPipeline = (imageData, steps) =>
  steps.reduce((data, step) => applyStep(data, step.type, step.params), imageData);

/** Draws an HTMLImageElement to an offscreen canvas and returns its pixels. */
export const imageToImageData = (img) => {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

/** Short human-readable summary of a step's settings, for the step list. */
export const describeParams = (type, p) => {
  switch (type) {
    case 'threshold': return `${p.thresholdValue}`;
    case 'canny': return `${p.cannyLow}/${p.cannyHigh}`;
    case 'segmentation': return `tol ${p.segmentTolerance}, min ${p.segmentMinSize}, ${p.colorScheme}`;
    case 'contrast': return `${p.contrastValue}`;
    case 'brightness': return `${p.brightnessValue}`;
    case 'sharpen': return `${p.sharpnessValue}`;
    case 'transparency':
      return p.selectedColor
        ? `rgb(${p.selectedColor.r},${p.selectedColor.g},${p.selectedColor.b}) ±${p.toleranceValue}`
        : '';
    case 'rotation': return `${p.rotationAngle}°`;
    default: return '';
  }
};
