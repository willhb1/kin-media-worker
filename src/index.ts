export interface Env {
	MEDIA_BUCKET: R2Bucket;
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		// Strip leading "/" to get the R2 key
		const key = url.pathname.replace(/^\/+/, '');
		if (!key) {
			return new Response('Missing key', { status: 400 });
		}

		// Basic size params: w, h
		const widthParam = url.searchParams.get('w');
		const heightParam = url.searchParams.get('h');

		const object = await env.MEDIA_BUCKET.get(key);
		if (!object) {
			return new Response('Not found', { status: 404 });
		}

		const headers = new Headers();

		// Preserve content type from R2 metadata if present
		if (object.httpMetadata?.contentType) {
			headers.set('Content-Type', object.httpMetadata.contentType);
		} else {
			headers.set('Content-Type', 'image/jpeg');
		}

		// If no resize requested, just return original with long cache
		if (!widthParam && !heightParam) {
			headers.set('Cache-Control', 'public, max-age=31536000, immutable');
			return new Response(object.body, { headers });
		}

		// Build Cloudflare Image Resizing options
		const cfImage: any = {};

		if (widthParam) cfImage.width = Number(widthParam);
		if (heightParam) cfImage.height = Number(heightParam);

		// Some sensible defaults
		cfImage.fit = 'cover';
		cfImage.quality = 80;
		cfImage.format = 'auto'; // serve WebP/AVIF when possible

		headers.set('Cache-Control', 'public, max-age=31536000, immutable');

		return new Response(object.body, {
			headers,
			cf: {
				image: cfImage,
			},
		});
	},
};
