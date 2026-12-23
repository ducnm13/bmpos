import { Capacitor, registerPlugin } from '@capacitor/core';

// Plugin native (Android) hiển thị trang /customer trên màn hình phụ (Presentation).
const CustomerDisplay = registerPlugin('CustomerDisplay');

export function isNativeCustomerDisplayAvailable() {
	try {
		return Capacitor.isNativePlatform();
	} catch (_error) {
		return false;
	}
}

export async function getCustomerDisplayStatus() {
	if (!isNativeCustomerDisplayAvailable()) {
		return { available: false, presenting: false, displayId: -1 };
	}
	try {
		return await CustomerDisplay.status();
	} catch (_error) {
		return { available: false, presenting: false, displayId: -1 };
	}
}

export async function showCustomerDisplay(url) {
	if (!isNativeCustomerDisplayAvailable()) {
		return { shown: false, available: false, presenting: false };
	}
	try {
		return await CustomerDisplay.show({ url });
	} catch (error) {
		return {
			shown: false,
			available: false,
			presenting: false,
			error: (error && error.message) || '',
		};
	}
}

export async function hideCustomerDisplay() {
	if (!isNativeCustomerDisplayAvailable()) return { shown: false };
	try {
		return await CustomerDisplay.hide();
	} catch (_error) {
		return { shown: false };
	}
}
