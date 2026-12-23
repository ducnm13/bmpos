import { Capacitor } from '@capacitor/core';

const SERVER_KEY = 'bm_pos_server_url';

function trimSlashes(value) {
	return String(value || '').replace(/\/+$/, '');
}

/**
 * Normalize a server address entered by the user.
 * Accepts "pos.baominh.vn", "https://pos.baominh.vn/", "https://pos.baominh.vn/api".
 * Returns "" when the address is not usable for the app.
 */
export function normalizeServerUrl(raw) {
	let text = String(raw || '').trim();
	if (!text) return '';
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
	let url;
	try {
		url = new URL(text);
	} catch (_error) {
		return '';
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
	const host = url.host.toLowerCase();
	const isLocal = /^(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(host);
	if (url.protocol === 'http:' && !isLocal) return '';
	let pathname = trimSlashes(url.pathname);
	if (/\/api$/i.test(pathname)) pathname = trimSlashes(pathname.slice(0, -4));
	if (pathname === '/') pathname = '';
	return `${url.protocol}//${url.host}${pathname}`;
}

export function isNativePlatform() {
	try {
		return Capacitor.isNativePlatform();
	} catch (_error) {
		return false;
	}
}

export function getPlatformLabel() {
	try {
		if (Capacitor.getPlatform() === 'android') return 'Android';
		return Capacitor.getPlatform();
	} catch (_error) {
		return 'web';
	}
}

/** Server compiled into the APK (optional), e.g. through VITE_DEFAULT_SERVER_URL. */
export function getDefaultServerUrl() {
	return normalizeServerUrl(import.meta.env.VITE_DEFAULT_SERVER_URL || '');
}

export function getStoredServerUrl() {
	try {
		return normalizeServerUrl(localStorage.getItem(SERVER_KEY) || '');
	} catch (_error) {
		return '';
	}
}

export function saveServerUrl(url) {
	const normalized = normalizeServerUrl(url);
	if (!normalized) return '';
	try {
		localStorage.setItem(SERVER_KEY, normalized);
	} catch (_error) {
		/* storage might be unavailable */
	}
	return normalized;
}

export function clearServerUrl() {
	try {
		localStorage.removeItem(SERVER_KEY);
	} catch (_error) {
		/* ignore */
	}
}

/** Server address currently used by the app (only meaningful on native). */
export function getServerUrl() {
	if (!isNativePlatform()) return '';
	return getStoredServerUrl() || getDefaultServerUrl();
}

/** API base URL: remote HTTPS server on Android, relative /api on the web. */
export function getApiBaseUrl() {
	const explicit = trimSlashes(import.meta.env.VITE_API_BASE || '');
	if (isNativePlatform()) {
		const server = getServerUrl();
		if (server) return `${server}/api`;
		if (explicit) return explicit;
		return '/api';
	}
	return explicit || '/api';
}

/**
 * Resolve a server asset path that already starts with `/api/...` (for example
 * `/api/customer-display/image/waiting/<id>`) to a usable URL on web or APK.
 */
export function resolveApiAssetUrl(assetPath) {
  const text = String(assetPath || '');
  if (!text) return '';
  if (/^https?:\/\//i.test(text) || text.startsWith('data:') || text.startsWith('blob:')) {
    return text;
  }
  const apiBase = getApiBaseUrl();
  const origin = /\/api$/i.test(apiBase) ? apiBase.slice(0, -4) : apiBase;
  return `${origin}${text.startsWith('/') ? '' : '/'}${text}`;
}

/** Quick connectivity check against the remote POS backend. Throws a Vietnamese error. */
export async function testServerConnection(rawUrl) {
	const server = normalizeServerUrl(rawUrl);
	if (!server) {
		throw new Error('Địa chỉ không hợp lệ. Nhập dạng https://pos.baominh.vn');
	}
	let controller;
	let timer;
	try {
		controller = new AbortController();
		timer = setTimeout(() => controller.abort(), 12000);
		const response = await fetch(`${server}/api/config`, {
			method: 'GET',
			headers: { Accept: 'application/json' },
			signal: controller.signal,
		});
		if (response.status === 404) {
			throw new Error('Không tìm thấy máy chủ POS tại địa chỉ này (thiếu /api/config).');
		}
		if (!response.ok) {
			throw new Error(`Máy chủ trả lỗi HTTP ${response.status}.`);
		}
		const data = await response.json();
		if (!data || typeof data !== 'object') {
			throw new Error('Máy chủ trả dữ liệu không hợp lệ.');
		}
		return { server, config: data };
	} catch (error) {
		if (error && error.name === 'AbortError') {
			throw new Error('Hết thời gian kết nối máy chủ (12 giây). Kiểm tra mạng và thử lại.');
		}
		if (error instanceof TypeError) {
			throw new Error(
				'Không kết nối được tới máy chủ. Kiểm tra địa chỉ, chứng chỉ HTTPS và mạng Wi-Fi / 4G.',
			);
		}
		throw error;
	} finally {
		if (timer) clearTimeout(timer);
	}
}
