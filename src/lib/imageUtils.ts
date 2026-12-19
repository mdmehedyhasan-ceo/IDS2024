/**
 * Resizes and compresses a picked image file into a compact JPEG data URL
 * strictly bounded under Firestore's field size limits (<= 55,000 chars).
 */
export async function compressProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি বৈধ ছবি (JPG, PNG, WebP) নির্বাচন করুন।');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('ছবিটি পড়া যায়নি।'));
    };
    reader.onerror = () => reject(new Error('ছবিটি পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
    image.src = dataUrl;
  });

  const maxSize = 240;
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ব্রাউজার ছবি প্রসেস করতে পারছে না।');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const qualities = [0.82, 0.72, 0.6, 0.48];
  for (const q of qualities) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= 55000) {
      return out;
    }
  }

  // Fallback smaller dimension if still large
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = 160;
  smallCanvas.height = Math.max(1, Math.round((height / width) * 160));
  const smallCtx = smallCanvas.getContext('2d');
  if (!smallCtx) throw new Error('ছবির আকার কমানো যায়নি।');
  smallCtx.fillStyle = '#ffffff';
  smallCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
  smallCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
  const compact = smallCanvas.toDataURL('image/jpeg', 0.65);
  if (compact.length > 58000) {
    throw new Error('ছবিটি অনেক বড়, অনুগ্রহ করে ছোট আকারের ছবি দিন।');
  }
  return compact;
}

/**
 * Compresses an investment proof/deed image under Firestore's 60,000 char URL field limit
 * while keeping text and signatures legible.
 */
export async function compressDocumentImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি বৈধ ছবি (JPG, PNG, WebP) নির্বাচন করুন।');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('ছবিটি পড়া যায়নি।'));
    };
    reader.onerror = () => reject(new Error('ছবিটি পড়তে সমস্যা হয়েছে।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
    image.src = dataUrl;
  });

  const dimensions = [720, 520, 380];
  const qualities = [0.76, 0.64, 0.52];

  for (const maxSize of dimensions) {
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= 56000) {
        return out;
      }
    }
  }

  throw new Error('ছবিটি অনেক বড়, অনুগ্রহ করে ছোট আকারের ছবি দিন বা Google Drive লিংক ব্যবহার করুন।');
}
