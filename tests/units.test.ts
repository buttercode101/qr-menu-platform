import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMenuText } from '../src/lib/menu-import';
import { validateImage, ImageValidationError, MAX_IMAGE_DIMENSION } from '../src/lib/image-validation';
import { signupSchema, passwordSchema } from '../src/lib/validation';

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
}

function makePng(width: number, height: number): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function makeJpeg(width: number, height: number): Buffer {
  // Segment layout: length(2), precision(1), height(2), width(2), components...
  const sof = Buffer.alloc(10);
  sof.writeUInt16BE(10, 0);
  sof[2] = 8;
  sof.writeUInt16BE(height, 3);
  sof.writeUInt16BE(width, 5);

  const sos = Buffer.alloc(8);
  sos.writeUInt16BE(8, 0);

  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xc0]),
    sof,
    Buffer.from([0xff, 0xda]),
    sos,
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

function makeWebp(width: number, height: number): Buffer {
  const data = Buffer.alloc(10);
  data.writeUIntLE(width - 1, 4, 3);
  data.writeUIntLE(height - 1, 7, 3);
  const chunk = Buffer.concat([
    Buffer.from('VP8X', 'ascii'),
    Buffer.from([10, 0, 0, 0]),
    data,
  ]);
  const riffSize = 4 + chunk.length;
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(riffSize, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, chunk]);
}

test('parseMenuText handles categories, prices and descriptions', () => {
  const parsed = parseMenuText(`Starters
Crispy Calamari 11.50
Golden squid, lemon aioli.

Margherita Pizza ... 12,50
Wood fired with basil.

Mains
Truffle Burger\t17.99
Double patty, aged cheddar.

Fries Rs. 250
Crispy and salted.
`);
  assert.equal(parsed.categories.length, 2);
  assert.equal(parsed.categories[0].name, 'Starters');
  const cal = parsed.categories[0].items.find(i => i.name.includes('Calamari'));
  assert.ok(cal, 'calamari parsed');
  assert.equal(cal!.price, 11.5);
  assert.match(cal!.description || '', /lemon aioli/i);
  const pizza = parsed.categories[0].items.find(i => i.name.includes('Margherita'));
  assert.ok(pizza, 'pizza parsed');
  assert.equal(pizza!.price, 12.5);
  const burger = parsed.categories[1].items.find(i => i.name.includes('Burger'));
  assert.ok(burger, 'burger parsed with tab column');
  assert.equal(burger!.price, 17.99);
  const fries = parsed.categories[1].items.find(i => i.name.includes('Fries'));
  assert.ok(fries, 'fries parsed with Rs. prefix');
  assert.equal(fries!.price, 250);
  // Description lines must not become dishes.
  assert.equal(parsed.categories[0].items.length, 2);
  assert.equal(parsed.categories[1].items.length, 2);
});

test('parseMenuText does not treat category headers or prose as dishes', () => {
  const parsed = parseMenuText(`Desserts
Chocolate Cake $6
Rich and moist.
Serves 2 people.
`);
  assert.equal(parsed.categories.length, 1);
  assert.equal(parsed.categories[0].name, 'Desserts');
  assert.equal(parsed.categories[0].items.length, 1);
  assert.equal(parsed.categories[0].items[0].name, 'Chocolate Cake');
  assert.equal(parsed.categories[0].items[0].price, 6);
});

test('validateImage accepts well-formed PNG, JPEG and WebP and reports dimensions', () => {
  assert.deepEqual(validateImage(makePng(640, 480)), { mime: 'image/png', width: 640, height: 480 });
  assert.deepEqual(validateImage(makeJpeg(320, 240)), { mime: 'image/jpeg', width: 320, height: 240 });
  assert.deepEqual(validateImage(makeWebp(800, 600)), { mime: 'image/webp', width: 800, height: 600 });
});

test('validateImage rejects disguised, truncated and oversized images', () => {
  assert.throws(() => validateImage(Buffer.from('this is not an image at all')), ImageValidationError);
  assert.throws(() => validateImage(makePng(640, 480).subarray(0, 40)), ImageValidationError);
  assert.throws(() => validateImage(makePng(MAX_IMAGE_DIMENSION + 1, 10)), ImageValidationError);
  assert.throws(() => validateImage(makeJpeg(9000, 9000)), ImageValidationError);
  assert.throws(() => validateImage(makePng(6000, 6000)), ImageValidationError); // 36MP > 25MP
  const wrongExt = Buffer.concat([makePng(10, 10), Buffer.from([0, 0, 0, 0])]);
  assert.throws(() => validateImage(wrongExt), ImageValidationError);
});

test('password policy requires 8+ chars with a letter and a number', () => {
  assert.equal(passwordSchema.safeParse('short1').success, false);
  assert.equal(passwordSchema.safeParse('allletters').success, false);
  assert.equal(passwordSchema.safeParse('12345678').success, false);
  assert.equal(passwordSchema.safeParse('StrongPass123!').success, true);
  assert.equal(signupSchema.safeParse({ email: 'USER@Example.com', password: 'StrongPass123!' }).success, true);
  const parsed = signupSchema.parse({ email: '  USER@Example.com ', password: 'StrongPass123!' });
  assert.equal(parsed.email, 'user@example.com');
});
