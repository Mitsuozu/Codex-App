const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;

// Firestore caps a document at 1 MiB, so the encoded data URL must stay well below it.
const MAX_STORED_CHARS = 700 * 1024;

const ENCODING_ATTEMPTS = [
  { maxDimension: 1280, quality: 0.82 },
  { maxDimension: 1080, quality: 0.75 },
  { maxDimension: 900, quality: 0.68 },
  { maxDimension: 720, quality: 0.6 },
];

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only JPG, PNG, or WebP images are allowed.';
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return 'Image must be 5 MB or smaller.';
  }
  return null;
}

export async function compressImageFile(file: File): Promise<string> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    for (const attempt of ENCODING_ATTEMPTS) {
      const dataUrl = drawToDataUrl(image, attempt.maxDimension, attempt.quality);
      if (dataUrl.length <= MAX_STORED_CHARS) {
        return dataUrl;
      }
    }
    throw new Error('Could not compress this image enough to store it. Try a smaller photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawToDataUrl(image: HTMLImageElement, maxDimension: number, quality: number): string {
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not process the image.');
  }

  // JPEG has no alpha channel; fill white so transparent PNGs do not turn black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', quality);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not read the selected image.'));
    image.src = src;
  });
}
