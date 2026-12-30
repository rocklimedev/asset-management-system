import { BinaryBitmap, ChecksumException, Code128Reader, DecodeHintType, FormatException, HybridBinarizer, NotFoundException, QRCodeReader, ReaderException, RGBLuminanceSource } from '@zxing/library';

const hard = new Map([[DecodeHintType.TRY_HARDER, true]]);
const bitmap = (pixels: Uint8ClampedArray, width: number, height: number) => new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, width, height)));

/** Search horizontal bars first, then QR codes and harder/rotated barcodes.
 * Work on real grayscale pixels so a missing code is not dependent on the
 * browser wrapper's canvas rotation implementation. */
export function createCameraDecoder() {
  const barcode = new Code128Reader(), qr = new QRCodeReader();
  const read = (reader: Code128Reader | QRCodeReader, image: BinaryBitmap, hints?: Map<DecodeHintType, boolean>) => {
    try { return reader.decode(image, hints).getText(); }
    catch (e) { if (e instanceof ReaderException || e instanceof NotFoundException || e instanceof ChecksumException || e instanceof FormatException) return null; throw e; }
  };
  return (rgba: Uint8ClampedArray, width: number, height: number): string | null => {
    if (width < 32 || height < 32 || rgba.length !== width * height * 4) return null;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = rgba[j + 3] === 0 ? 255 : (306 * rgba[j] + 601 * rgba[j + 1] + 117 * rgba[j + 2] + 512) >> 10;
    const image = bitmap(gray, width, height);
    const result = read(barcode, image) ?? read(qr, image) ?? read(barcode, image, hard);
    if (result) return result;
    // RGBLuminanceSource cannot rotate itself. Try the other orientation using
    // a real rotated pixel buffer, including when the phone is held vertically.
    const rotated = new Uint8ClampedArray(gray.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rotated[x * height + height - 1 - y] = gray[y * width + x];
    return read(barcode, bitmap(rotated, height, width), hard);
  };
}
