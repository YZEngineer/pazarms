/** Makes a photo smaller on the seller's own device, before it is sent: less waiting on a phone, less space on the server. Already small ones stay as they are, and a PNG up to 1 MB too, because a logo may be transparent. A file it can't read is returned as it is, and the server decides. */
export async function shrink(file: File, side = 1600): Promise<File> {
  if (file.size < (file.type === 'image/png' ? 1_000_000 : 200_000)) return file;
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); // JPEG has no transparency
    c.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
