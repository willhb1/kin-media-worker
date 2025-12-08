export interface Env {
	ORIGIN_BASE_URL: string;
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		// Strip leading "/" to get the object key
		const key = url.pathname.replace(/^\/+/, '');
		if (!key) {
			return new Response('Missing key', { status: 400 });
		}

		const widthParam = url.searchParams.get('w');
		const heightParam = url.searchParams.get('h');

		// Build CF image options if any size is requested
		const cfImage: Record<string, unknown> = {};
		if (widthParam) cfImage.width = Number(widthParam);
		if (heightParam) cfImage.height = Number(heightParam);

		const hasResize = Object.keys(cfImage).length > 0;

		if (hasResize) {
			cfImage.fit = 'cover';
			cfImage.quality = 80;
			cfImage.format = 'auto';
		}

		// Build origin URL to the public R2 bucket
		const base = env.ORIGIN_BASE_URL.endsWith('/') ? env.ORIGIN_BASE_URL : env.ORIGIN_BASE_URL + '/';

		const originUrl = new URL(key, base);

		// Options for the origin fetch
		const fetchOptions: RequestInit & { cf?: { image?: Record<string, unknown> } } = {};

		if (hasResize) {
			fetchOptions.cf = { image: cfImage };
		}

		// Let Cloudflare fetch from R2 and (optionally) resize at the edge
		const originRes = await fetch(originUrl.toString(), fetchOptions);

		if (!originRes.ok) {
			// Pass through 404/500 etc. from origin
			return new Response(originRes.body, {
				status: originRes.status,
				statusText: originRes.statusText,
			});
		}

		// Copy headers but override cache-control and add a debug header
		const headers = new Headers(originRes.headers);
		headers.set('Cache-Control', 'public, max-age=31536000, immutable');
		headers.set('X-Debug-Width', widthParam || 'none');

		return new Response(originRes.body, {
			status: originRes.status,
			headers,
		});
	},
};
