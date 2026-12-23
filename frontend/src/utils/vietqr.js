const VIETQR_IMAGE_BASE = 'https://img.vietqr.io/image';

export function vietQrReady(bank) {
  return Boolean(bank && bank.enabled && bank.bankId && bank.accountNo);
}

export function buildVietQrUrl(bank, amount, addInfo) {
  if (!vietQrReady(bank)) return '';
  const template = bank.template || 'compact2';
  const base = `${VIETQR_IMAGE_BASE}/${encodeURIComponent(bank.bankId)}-${encodeURIComponent(
    bank.accountNo
  )}-${template}.png`;
  const params = new URLSearchParams();
  params.set('amount', String(Math.max(0, Math.round(Number(amount) || 0))));
  params.set('addInfo', String(addInfo || '').slice(0, 120));
  if (bank.accountName) params.set('accountName', bank.accountName);
  return `${base}?${params.toString()}`;
}

export function buildTransferContent(bank, code) {
  const prefix = (bank && bank.addInfoPrefix) || 'BML';
  return `${prefix} ${code || ''}`.trim();
}
