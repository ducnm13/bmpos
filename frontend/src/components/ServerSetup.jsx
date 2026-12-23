import { useState } from 'react';
import {
	getPlatformLabel,
	getServerUrl,
	saveServerUrl,
	testServerConnection,
} from '../utils/native.js';
import { IconCheck, IconLink, IconRefresh, IconWarning } from './Icons.jsx';

/**
 * First-run screen of the Android app: asks for the HTTPS address of the POS
 * server, verifies /api/config and stores it before the POS UI loads.
 */
export default function ServerSetup({ initialUrl = '', onDone }) {
	const [url, setUrl] = useState(() => initialUrl || getServerUrl() || '');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const handleSubmit = async event => {
		event.preventDefault();
		if (busy) return;
		setBusy(true);
		setError('');
		try {
			const { server } = await testServerConnection(url);
			saveServerUrl(server);
			onDone(server);
		} catch (err) {
			setError(err.message || 'Không kết nối được máy chủ.');
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="server-setup">
			<form className="server-setup-card" onSubmit={handleSubmit}>
				<div className="server-setup-logo">
					<img src="/logo-bm.png" alt="Bảo Minh" />
				</div>
				<span className="server-setup-eyebrow">BẢO MINH LEGACY · POS</span>
				<h1>Kết nối máy chủ POS</h1>
				<p className="server-setup-desc">
					Nhập địa chỉ website POS đã triển khai (HTTPS). Ứng dụng cần Internet để tải
					thực đơn, sơ đồ bàn và gửi hóa đơn.
				</p>

				<label className="server-setup-label" htmlFor="server-url">
					Địa chỉ máy chủ
				</label>
				<div className="server-setup-input">
					<IconLink size={18} />
					<input
						id="server-url"
						type="url"
						inputMode="url"
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						placeholder="https://pos.baominh.vn"
						value={url}
						onChange={event => setUrl(event.target.value)}
						disabled={busy}
						autoFocus
					/>
				</div>

				{error ? (
					<div className="server-setup-error" role="alert">
						<IconWarning size={16} />
						<span>{error}</span>
					</div>
				) : null}

				<button
					type="submit"
					className="btn btn-primary btn-block server-setup-btn"
					disabled={busy || !url.trim()}
				>
					{busy ? (
						<>
							<IconRefresh size={18} className="spin" /> Đang kiểm tra kết nối...
						</>
					) : (
						<>
							<IconCheck size={18} /> Kiểm tra &amp; vào POS
						</>
					)}
				</button>

				<p className="server-setup-hint">
					Ví dụ: https://pos.baominh.vn · Ứng dụng {getPlatformLabel()} · Kết nối mã hóa
					HTTPS
				</p>
			</form>
		</div>
	);
}
