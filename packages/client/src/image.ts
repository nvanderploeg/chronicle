import { readFile } from 'node:fs/promises';

export const THUMB_PX = 384;
export const FULL_PX = 1280;
export const THUMB_MAX_BYTES = 96 * 1024;
export const FULL_MAX_BYTES = 512 * 1024;
const QUALITIES = [60, 45, 30];

export type Encoded = { ok: true; thumb: string; full?: string } | { ok: false; warning: string };

type Sharp = typeof import('sharp').default;

async function loadSharp(): Promise<Sharp | null> {
	try {
		return (await import('sharp')).default;
	} catch {
		return null;
	}
}

async function shrink(
	sharp: Sharp,
	input: Buffer,
	px: number,
	maxBytes: number
): Promise<Buffer | null> {
	for (const quality of QUALITIES) {
		const out = await new sharp(input)
			.rotate()
			.resize(px, px, { fit: 'inside', withoutEnlargement: true })
			.flatten({ background: '#ffffff' })
			.jpeg({ quality, mozjpeg: true })
			.toBuffer();
		if (out.length <= maxBytes) return out;
	}
	return null;
}

export async function encodeImage(file: string, review: boolean): Promise<Encoded> {
	const sharp = await loadSharp();
	if (!sharp) {
		return {
			ok: false,
			warning: 'chronicle failed: image support unavailable (sharp did not load)'
		};
	}
	let input: Buffer;
	try {
		input = await readFile(file);
		await new sharp(input).metadata();
	} catch {
		return { ok: false, warning: `chronicle failed: cannot read image ${file}` };
	}
	const tooBig = {
		ok: false as const,
		warning: `chronicle failed: ${file} does not compress under the image limit`
	};
	const thumb = await shrink(sharp, input, THUMB_PX, THUMB_MAX_BYTES);
	if (!thumb) return tooBig;
	if (!review) return { ok: true, thumb: thumb.toString('base64') };
	const full = await shrink(sharp, input, FULL_PX, FULL_MAX_BYTES);
	if (!full) return tooBig;
	return { ok: true, thumb: thumb.toString('base64'), full: full.toString('base64') };
}
