# BẢO MINH LEGACY — Web POS & Remote Admin

Hệ thống thu ngân và quản trị giám sát từ xa cho quán cà phê / F&B.

- **Backend:** Node.js + Express + **MySQL** (`mysql2`), tự tạo database/bảng; lưu hóa đơn, bàn/thẻ, mã khuyến mãi, cấu hình quán/KiotViet, tài khoản đăng nhập và metadata ảnh màn hình khách trong MySQL. **Không còn ghi dữ liệu nghiệp vụ ra file JSON** (chỉ giữ file ảnh màn hình khách và nhật ký `admin-audit.log`).
- **Frontend:** React + Vite + React Router, giao diện thu ngân tối ưu thao tác chạm/chuột, chọn bàn/thẻ, thanh toán có khuyến mãi, in nhiệt khổ K80 (**3 liên**: khách · quầy · bếp).
- **Android APK:** ứng dụng Capacitor 8 đóng gói sẵn giao diện web, kết nối backend HTTPS online, in nhiệt K80 trực tiếp bằng lệnh ESC/POS qua **Bluetooth SPP / BLE / USB OTG / TCP/IP** — không dùng hộp thoại in của trình duyệt. Icon ứng dụng và màn hình khởi động (splash) dùng **logo Bảo Minh**.
- **KiotViet:** KiotViet **FNB** Public API (OAuth2 `client_credentials`, scope `PublicApi.Access.FNB`), tự cache token, tự tải danh mục/chi nhánh, chọn chi nhánh áp dụng, tạo đơn theo **giá gốc** và lưu đầy đủ phần chênh lệch đối tác.
- **Thanh toán:** chỉ dùng **Tiền mặt** và **Chuyển khoản VietQR** (mã QR đúng tổng bill + nội dung CK); đã bỏ Thẻ &amp; Ví điện tử. Có thể sửa phương thức thanh toán sau khi giao dịch hoàn tất (có lưu vết người sửa/thời gian/lý do).
- **Màn hình phụ (màn hình khách):** quản trị viên quản lý tối đa **9 ảnh chờ** (hiện toàn màn hình khi quầy rảnh / sau thanh toán) và **9 ảnh đơn hàng** (hiện cạnh bảng món khi nhận order / thanh toán); ảnh tự luân phiên, giữ nguyên khi đang thanh toán. Thẻ **VietQR thanh toán** hiển thị lớn, rõ để khách quét (bản 2.0).
- **Báo cáo cuối ngày:** đối soát két theo ngày (doanh thu, từng hình thức thanh toán, tiền mặt thu, chiết khấu, chia đối tác, hóa đơn xóa mềm) — in trực tiếp **khổ K80** để ký xác nhận; **nhân viên xem/in không cần đăng nhập** (vào từ menu Báo cáo cuối ngày hoặc `/admin/end-of-day`).
- **KiotViet trì hoãn:** thanh toán chỉ lưu trên web (trạng thái `pending`); hệ thống tự đẩy lên KiotViet FNB **sau 2 giờ**, hoặc admin/quản lý bấm **đẩy thủ công** trong Quản trị → Hóa đơn.
- **Tỉ lệ cộng thêm theo danh mục KiotViet (bản 2.0):** ngoài % chung, admin cấu hình được **% cộng thêm riêng cho từng danh mục** sản phẩm KiotViet (ví dụ Cà phê +15%, Trà 0%, Đồ uống +20%…); món không có thiết lập riêng dùng % chung. Quản lý cũng được **đẩy hóa đơn thủ công lên KiotViet**.
- **Tài khoản MySQL, quản lý người dùng & nhân viên ca (bản 2.1):** mật khẩu/tài khoản lưu trong bảng `app_users` (băm `scrypt`), không còn lưu trong `config.json`; admin tạo/sửa/khóa/xóa tài khoản tại **Quản trị → Người dùng** (`/admin/users`) cho **Quản trị viên**, **Quản lý** và **Nhân viên ca**. Quầy thu ngân bắt buộc **đăng nhập ca** bằng tên đăng nhập + mật khẩu; tên nhân viên (tên hiển thị) xuất hiện trên header quầy, menu tài khoản, hóa đơn/phiếu in, báo cáo cuối ngày (`Người lập`) và nhật ký thao tác.
- **Phân quyền theo tài khoản (bản 2.1.7):** trang `/admin/permissions` cho admin bật/tắt từng chức năng theo user (mặc định vai trò + ngoại lệ riêng lưu `app_users.permissions`), hiệu lực ngay; menu/tab/nút ẩn theo quyền; mọi API quản trị đều kiểm tra quyền.
- **Số hóa đơn ngắn & thanh toán 2 phương thức (bản 2.1.8):** số hóa đơn dạng `BM0001`, `BM0002`… tăng dần lưu bộ đếm trong MySQL `invoice_counters`; chỉ dùng Tiền mặt / Chuyển khoản; sửa phương thức thanh toán sau giao dịch có lưu `paymentHistory` + audit `invoice.payment-update`; QR Shopee bật/tắt riêng từng liên (khách · quầy · bếp).
- **Mã hóa đơn ghép KiotViet · Quản lý cấu hình · Trang Mẫu in riêng:** hóa đơn mới chưa đồng bộ giữ mã nội bộ `BM0001`…; sau khi đồng bộ KiotViet, mã hóa đơn ghép thành **`<mã KiotViet>-<mã BM>`** (ví dụ `1150-17-BM0001`) và hóa đơn cũ đã đồng bộ được tự ghép khi nâng cấp; đơn gửi KiotViet kèm `Ma BM BM0001` trong description/ghi chú để tra chéo hai phía. Role **Quản lý** mặc định có `settings.operations`: chỉ cấu hình thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị; **không** gồm cấu hình giá và KiotViet (các mục này thuộc `settings.manage`, mặc định admin, có thể cấp riêng trong Phân quyền). Trình chỉnh sửa **Mẫu in** tách thành trang riêng `/admin/templates`, mở trực tiếp không qua modal.
- **Menu góc phải & tìm bàn:** nút Menu (☰) góc phải quầy thu ngân gồm Báo cáo cuối ngày · Thiết lập chung · Thiết lập máy in · Quản trị · Đăng xuất (nhân viên ca chỉ còn Báo cáo cuối ngày · Đăng xuất); hiển thị **Nhân viên: &lt;tên&gt;**, **Tài khoản: @username · vai trò**; giữ badge ONLINE/OFFLINE + trạng thái máy in. Ô tìm bàn/thẻ (F3) nằm ngay trong bảng chọn bàn, có bộ đếm kết quả và nút xóa nhanh.
- **Mẫu in K80:** chữ bill lớn, dễ đọc; **Chỉnh sửa mẫu in** gồm bật/tắt khối nội dung hoặc soạn **mẫu HTML tùy chỉnh** (định dạng rich-text, chèn trường động, xem trước 3 liên); báo cáo cuối ngày in theo mẫu đối soát Tổng kết thu chi / Phương thức thanh toán / Tổng kết bán hàng / Giảm giá / Hủy đơn.
- **Cài đặt máy in:** chỉ quản trị viên (tài khoản admin đang đăng nhập mở thẳng; quản lý phải nhập mật khẩu admin); đổi tên máy in, lưu cấu hình dùng ngay không cần cấu hình lại.

---

## 1. Cấu trúc dự án

```
kiot-bm-pos/
├── backend/
│   ├── package.json
│   ├── .env                     # DATABASE_URL kết nối MySQL
│   ├── config.json              # Đã chuyển cấu hình vào MySQL (app_settings); file chỉ còn {} sau lần di trú đầu
│   ├── db.js                    # MySQL pool, schema, repository hóa đơn/bàn/promo/tồn kho/tài khoản/cấu hình
│   ├── server.js                # Toàn bộ API Express + KiotViet client + proxy ảnh VietQR + auth + storage
│   └── data/
│       ├── admin-audit.log      # Nhật ký thao tác quản trị (JSONL)
│       └── customer-display/    # File ảnh màn hình khách (metadata lưu trong MySQL app_settings)
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── capacitor.config.json    # Cấu hình app Android (appId vn.baominhlegacy.pos, tên Bảo Minh POS)
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx              # Điều hướng + màn hình nhập máy chủ lần đầu trên Android
│   │   ├── api.js               # Gọi API, tự dùng {server}/api khi chạy trong APK
│   │   ├── index.css
│   │   ├── admin.css            # Tailwind CSS component layer cho giao diện Admin (@apply + design tokens)
│   │   ├── kiotviet-theme.css   # Giao diện KiotViet FNB + safe-area Android + responsive admin/thanh toán
│   │   ├── native.css           # Bố cục riêng cho APK trên tablet/giả lập (2 cột thu ngân, header gọn)
│   │   ├── customer.css         # Giao diện màn hình khách (/customer) — món đã chọn + QR thanh toán
│   │   ├── utils/
│   │   │   ├── format.js
│   │   │   ├── receiptTemplate.js
│   │   │   ├── receiptCustomTemplate.js # Mẫu HTML tùy chỉnh: sanitize + chèn trường động + mẫu gợi ý
│   │   │   ├── vietqr.js
│   │   │   ├── native.js        # Nhận diện Android, lưu/kiểm tra địa chỉ máy chủ HTTPS
│   │   │   ├── customerDisplay.js # Gọi plugin native CustomerDisplay (Presentation màn phụ)
│   │   │   └── thermalPrinter.js# Render phiếu → bitmap 1-bit → lệnh ESC/POS cho K80
│   │   ├── components/
│   │   │   ├── Icons.jsx
│   │   │   ├── TablePicker.jsx          # Chọn bàn/thẻ trước khi mở thực đơn
│   │   │   ├── PaymentModal.jsx         # Thanh toán, khuyến mãi, VietQR
│   │   │   ├── AdminOperations.jsx      # Quản trị bàn/thẻ, promo, ngân hàng, DB, nhóm món hiển thị
│   │   │   ├── AdminInvoiceManager.jsx  # Quản lý hóa đơn, xóa mềm/khôi phục, đẩy KiotViet thủ công
│   │   │   ├── AdminUsers.jsx           # Quản lý người dùng & nhân viên ca (tạo/sửa/khóa/xóa/đặt lại mật khẩu)
│   │   │   ├── AdminInventory.jsx       # Quản lý tồn kho theo SKU
│   │   │   ├── AdminCustomerDisplay.jsx # Quản lý màn hình phụ: 2 nhóm ảnh (chờ / đơn hàng), tối đa 9 ảnh mỗi nhóm
│   │   │   ├── AdminEndOfDayReport.jsx  # Báo cáo cuối ngày + phiếu in K80 đối soát két
│   │   │   ├── InvoiceDetail.jsx
│   │   │   ├── ReceiptPrint.jsx         # Mẫu in 3 liên K80 (khách · quầy · bếp)
│   │   │   ├── QrSlip.jsx               # Phiếu QR VietQR in riêng
│   │   │   ├── ServerSetup.jsx          # Nhập địa chỉ máy chủ lần đầu (chỉ APK)
│   │   │   ├── PrinterSettings.jsx      # Cấu hình máy in K80 + in thử (chỉ APK)
│   │   │   ├── ReceiptTemplateEditor.jsx # Chỉnh sửa mẫu in: khối K80 tiêu chuẩn + rich-text HTML tùy chỉnh
│   │   │   └── Toast.jsx
│   │   └── pages/
│   │       ├── CashierPage.jsx   # Route "/" — thu ngân (bắt buộc đăng nhập ca)
│   │       ├── CustomerDisplayPage.jsx # Route "/customer" — màn hình khách (ảnh chờ / món + QR)
│   │       └── AdminPage.jsx     # Route "/admin", "/admin/invoices", "/admin/users", "/admin/inventory", "/admin/customer-display", "/admin/end-of-day", "/admin/settings"
│   ├── android/                 # Dự án Android gốc (Capacitor): manifest, network security config,
│   │                            # MainActivity + CustomerDisplayPlugin.java (Presentation màn phụ)
│   └── dist/                    # Bản build web (được nhúng vào APK)
├── release/                     # APK bản chung (chưa nhúng máy chủ mặc định)
│   ├── BaoMinh-POS-v2.1.3-debug.apk
│   └── BaoMinh-POS-v2.1.3-release.apk
├── release-test/                # APK test nhúng sẵn URL Cloudflare Quick Tunnel (tùy chọn)
│   └── BaoMinh-POS-v2.1.3-release.apk
├── build-apk.ps1                # Build web + cap sync + Gradle (tùy chọn -ServerUrl, -Release, -OutputDir)
├── build-apk.cmd                # Bọc .ps1 cho tiện chạy trên Windows
├── start-tunnel.ps1 / .cmd      # Cloudflare Quick Tunnel → http://localhost:4000 (tên miền thử HTTPS)
├── stop-tunnel.ps1 / .cmd       # Dừng tunnel
├── .tunnel/                     # Trạng thái tunnel đang chạy (URL, PID, log) — không chứa mã nguồn
├── start.bat
└── package.json
```

---

## 2. Cài đặt & chạy

Yêu cầu: **Node.js >= 18** (backend dùng `fetch` toàn cục) và **MySQL 8+** (đã kiểm tra với MySQL 9.1).

```bash
# Cài toàn bộ dependency
npm run install:all

# Tạo file backend/.env với chuỗi kết nối MySQL
# DATABASE_URL="mysql://root@localhost:3306/bm_pos"
```

Backend tự động:

- Kết nối MySQL theo `DATABASE_URL`;
- Tạo database `bm_pos` nếu chưa có;
- Tạo các bảng `invoices`, `dining_tables`, `promo_codes`, `product_inventory`, `app_settings`, `app_users`;
- Seed sẵn 30 thẻ + Mang về + Giao đi ở lần chạy đầu;
- Chuyển hóa đơn JSON cũ trong `backend/data/` vào MySQL (nếu có);
- **Di trú cấu hình một lần** từ `backend/config.json` sang `app_settings` (key `config`), sau đó ghi `{}` vào `config.json` và không đọc/ghi file này nữa; **seed tài khoản** `admin` / `manager` trong `app_users` từ `adminPassword` / `managerPassword` cũ (mặc định `baominh@2026` / `quanly@2026`), mật khẩu chỉ lưu dạng băm `scrypt`;
- Di trú metadata ảnh màn hình khách từ `backend/data/customer-display/images.json` (nếu có) sang `app_settings` key `customer_display_images`.

Nếu MySQL chưa sẵn sàng, server vẫn khởi động nhưng **không lưu được hóa đơn mới** và không đăng nhập được (tài khoản nằm trong MySQL); Admin → Cơ sở dữ liệu hiển thị trạng thái lỗi kết nối.

```bash
# Cửa sổ 1 — backend (http://localhost:4000)
npm run dev:backend

# Cửa sổ 2 — frontend (http://localhost:5173)
npm run dev:frontend
```

Hoặc trên Windows: nhấp đúp `start.bat` sau khi đã cài dependency.

- Thu ngân (POS): <http://localhost:5173/> — bắt buộc **đăng nhập ca** bằng tài khoản nhân viên (tên đăng nhập + mật khẩu); nhân viên ca mở được Báo cáo cuối ngày công khai tại `/admin/end-of-day`.
- Quản trị: <http://localhost:5173/admin> — đăng nhập bằng tài khoản trong MySQL (`admin` / `manager` hoặc nhân viên ca đã tạo; nhân viên ca sẽ được chuyển về quầy thu ngân).
- Tài khoản mặc định lần đầu: `admin` / `baominh@2026` (Quản trị viên), `manager` / `quanly@2026` (Quản lý). Đổi mật khẩu/tạo nhân viên ca trong **Quản trị → Người dùng** (`/admin/users`, chỉ admin); đổi mật khẩu tài khoản quản lý nhanh trong **Thiết lập chung**. Mật khẩu cũ chỉ nhập mật khẩu (không nhập tên đăng nhập) vẫn được hỗ trợ để tương thích ngược.

> Khi chạy production: `npm run build` rồi `npm start`. Backend tự phục vụ `frontend/dist` tại cổng 4000, chỉ cần mở <http://localhost:4000>.

---

## 3. KiotViet FNB Public API

> Hệ thống dùng **KiotViet FNB** (Bar – Cafe – Nhà hàng), không dùng KiotViet Retail.
> Khóa API của hai sản phẩm này **không dùng chung**.

### 3.1. Lấy thông tin xác thực

Cấu hình KiotViet nằm trong MySQL `app_settings` (key `config`, mục `kiotviet`) — `backend/config.json` chỉ còn `{}` sau lần di trú đầu, không sửa tay file này nữa:

```json
"kiotviet": {
  "retailer": "ten-retailer",
  "clientId": "...",
  "clientSecret": "...",
  "branchId": null,
  "branchName": "",
  "soldById": null
},
"demoMode": false
```

Cách khuyến nghị: đăng nhập admin → trang Admin → **Cấu hình giá từ xa** → mở **Kết nối KiotViet**, nhập thông tin rồi **Lưu**. Ô `Client ID` / `Client Secret` hiển thị dạng che (••••); chỉ cần xoá và nhập giá trị mới khi muốn thay. (Trên máy chủ mới triển khai, có thể điền `kiotviet`/`demoMode` vào `backend/config.json` **trước lần chạy đầu tiên** để backend tự di trú vào MySQL, sau đó file sẽ được ghi `{}`.)

`demoMode: true` cho phép chạy thử toàn bộ luồng với danh mục mẫu mà **không** gọi KiotViet. Đặt `demoMode: false` để bật gọi API thật.

### 3.2. Cơ chế hoạt động

- Token: `POST https://api.fnb.kiotviet.vn/identity/connect/token` với `grant_type=client_credentials`, `scope=PublicApi.Access.FNB`, `client_id`, `client_secret` (Content-Type: `application/x-www-form-urlencoded`).
- Token được cache trong bộ nhớ, tự refresh trước hạn 60 giây; gặp `401` sẽ xoá cache và thử lại 1 lần.
- Mọi request dữ liệu gửi kèm header `Retailer: <tên cửa hàng>` và `Authorization: Bearer <token>`.
- Danh mục: `GET https://publicfnb.kiotapi.com/categories` — FNB dùng `categoryId` làm khóa (không phải `id`).
- Sản phẩm: `GET https://publicfnb.kiotapi.com/products` — tự phân trang (tối đa 100 món/trang), chỉ lấy món `allowsSale = true`, `basePrice > 0` và **không phải món thêm** (`isTopping = true`). Món thêm thuộc nhóm `TP_BML`… được chọn qua hộp thoại riêng của từng món.
- Món thêm: `GET https://publicfnb.kiotapi.com/products/{id}` trả về mảng `toppings` của sản phẩm. POS gọi lazy khi thu ngân chạm món và cache 10 phút để không phải quét chi tiết toàn bộ 400+ sản phẩm mỗi lần đồng bộ.
- Chi nhánh: `GET https://publicfnb.kiotapi.com/branches` — Admin hiển thị danh sách để **chọn chi nhánh áp dụng**. Lựa chọn được lưu vào `app_settings.config` (MySQL) và dùng cho mọi đơn hàng. Nếu cửa hàng chỉ có 1 chi nhánh, hệ thống tự chọn; nếu có nhiều chi nhánh, bắt buộc chọn trước khi bán.
- Tạo đơn: `POST https://publicfnb.kiotapi.com/orders/create` với `branchId`, `orderDetails` dùng **giá gốc**, không gửi phí dịch vụ/surcharge. Hệ thống lấy `uuid` trả về rồi gọi `GET /orders/uuid/{uuid}` (có thử lại vài giây vì FNB đồng bộ trễ) để lấy **mã đơn thật** dùng cho bill và lưu nội bộ.
- Tài liệu FNB chỉ định nghĩa `branchId`, `customerId`, `orderDetails`, `deliveryDetail`; không có trường `description` cấp đơn. Vì vậy phần chênh lệch đối tác được gắn vào `note` của dòng món đầu tiên trong `orderDetails` (ví dụ: `Khach tra 52.800đ (da cong 10% = 4.800đ chia doi tac)`), đồng thời lưu đầy đủ trong hóa đơn nội bộ và CSV đối soát.
- `soldById` trong cấu hình (MySQL) hiện chỉ là trường dự phòng: FNB Public API chưa hỗ trợ gán người bán khi tạo đơn.

Nếu API KiotViet lỗi (mất mạng, sai quyền...), hệ thống **vẫn lưu hóa đơn nội bộ** để không chặn bán hàng, kèm cảnh báo rõ trên màn hình thu ngân và trong trang quản trị. Hóa đơn đó được đánh dấu nguồn `Nội bộ` và có thể xử lý/đối soát lại sau.

**Đồng bộ trì hoãn 2 giờ (từ bản 1.6):** khi thu ngân bấm thanh toán, POS **không gọi KiotViet ngay** — hóa đơn được lưu trên web (MySQL) với `source: "local"`, `kiotvietSyncStatus: "pending"` và `kiotvietSyncDueAt = createdAt + 2 giờ`. Bộ quét nền ở backend (chạy mỗi 60 giây) tự đẩy các hóa đơn `pending` đã đến hạn lên KiotViet FNB, lưu `kiotvietCode` / `kiotvietUuid` / `kiotvietSyncedAt` và chuyển `source: "kiotviet"`. Nếu đẩy lỗi, hóa đơn chuyển `kiotvietSyncStatus: "error"` kèm `kiotvietError` và **không tự thử lại** (tránh nhân đôi đơn trên FNB). Admin hoặc Quản lý có thể bấm nút **tia sét / Đẩy KiotViet ngay** trong Quản trị → Hóa đơn (hoặc chi tiết hóa đơn) để đẩy thủ công trước hạn hoặc thử lại; hóa đơn đã đồng bộ hoặc đã xóa mềm bị từ chối (HTTP 409). Hóa đơn `pending` bị xóa mềm trước hạn sẽ **không** được tự đẩy lên KiotViet.

> **Lưu ý về FNB:** Public API FNB hiện chỉ hỗ trợ tạo **đơn hàng** (`/orders/create`), chưa có API tạo hóa đơn/ghi nhận thanh toán. Đơn tạo ra sẽ ở trạng thái chờ thanh toán trong KiotViet FNB; thu ngân cần xác nhận thanh toán trên ứng dụng KiotViet FNB nếu muốn cập nhật sổ quỹ. Phần doanh thu, chiết khấu và chia đối tác vẫn được tính và lưu đầy đủ trong POS.

### 3.3. Kiểm tra kết nối & chọn chi nhánh

Trang Admin → **Kết nối KiotViet**:

1. Nhập `Retailer`, `Client ID`, `Client Secret` (lấy từ KiotViet FNB → Thiết lập cửa hàng → Thiết lập kết nối API).
2. Bấm **Kiểm tra kết nối** — hệ thống xác thực token, tải danh sách chi nhánh và đọc thử danh mục.
3. Chọn **Chi nhánh áp dụng** trong dropdown (có nút tải lại danh sách).
4. Bấm **Lưu & áp dụng ngay**, sau đó **Đồng bộ danh mục** để nạp nhóm hàng/món cho quầy.

Nếu gặp `invalid_client`: khóa đang dùng không phải của KiotViet FNB (hoặc có khoảng trắng thừa). Các `client_id` / `client_secret` xuất hiện trong tài liệu chỉ là ví dụ, không dùng để kết nối.

### 3.4. Xem đơn đã tạo trên KiotViet FNB

Đơn do POS tạo là **đơn bán hàng đang mở (Phiếu tạm)**, không phải hóa đơn đã thanh toán.

> **Quan trọng:** KiotViet F&B có giao diện riêng tại **https://fnb.kiotviet.vn**. Trang **https://www.kiotviet.vn** là KiotViet bán lẻ (Retail), không có các đơn này.

**Vị trí hiển thị:** mở **https://fnb.kiotviet.vn** → **Bán hàng** (màn hình thu ngân) → tab **Phòng bàn** → lọc **Giao đi**. Đơn do API tạo luôn nằm ở đây vì Public API FNB luôn gán `diningOption = 1` (Giao đi); gửi `diningOption: 2` (Mang về) cũng bị API bỏ qua — đã kiểm tra thực tế.

- Đơn hiển thị là **Khách lẻ**, trạng thái **Chưa thanh toán**; bấm vào đơn để xem món và ghi chú đối soát.
- Bấm **Thanh toán** trong FNB để đơn chuyển thành hóa đơn/doanh thu. Public API không có endpoint ghi nhận thanh toán nên bước này phải làm tay.
- Sau khi thanh toán, hóa đơn nằm trong **Quản lý** (`https://fnb.kiotviet.vn/baominhcoffee/man/`) → **Hóa đơn**.

Nếu không thấy đơn: kiểm tra đang mở đúng `fnb.kiotviet.vn` (không phải `www.kiotviet.vn`), đúng chi nhánh, đang ở tab **Phòng bàn → Giao đi** (không phải **Đặt hàng**), và bộ lọc trạng thái không ẩn đơn chưa thanh toán.

> Đơn test do quá trình kiểm thử tạo ra không xóa được qua API. Có thể mở từng đơn trong FNB và **Hủy** để dọn danh sách.

### 3.5. Món thêm (topping)

- Trên lưới món, chạm một món có cấu hình món thêm (hoặc có nhiều phân loại) sẽ mở hộp thoại kiểu KiotViet FNB: tiêu đề món in đậm, các hàng thuộc tính (`SIZE`, `Đơn vị tính`…) dạng pill (đang chọn nền xanh nhạt – viền xanh), nhóm món thêm in hoa (ví dụ `TP_BML`) dạng lưới 4 cột thẻ xám nhạt với nút tròn `+` / `− SL +`, ô **Ghi chú** dạng textarea, chân hộp thoại có bộ tăng giảm số lượng và nút xanh **Xác nhận · <tổng tiền>**.
- Món không có món thêm và chỉ một phân loại vẫn được thêm ngay vào giỏ như trước. Trong giỏ, mỗi dòng món đánh số `1. Tên món`, phân loại hiển thị gọn (`M - ly`), món thêm ghi `+ 1 Tên món thêm` (không kèm giá lẻ), gợi ý `Ghi chú/Món thêm`, bộ tăng giảm dạng pill viền xanh, đơn giá và thành tiền in đậm bên phải. Khi đơn thay đổi, thanh nhắc màu vàng phía trên thanh công cụ cho bấm **Thông báo** để gửi lại phiếu bếp.
- Giá món thêm cũng được cộng markup: mỗi món thêm ưu tiên `%` theo **danh mục KiotViet của chính món thêm**, nếu không có thì theo danh mục món chính → danh mục cha → `markupPercent` chung. Cả 3 liên in đều dùng giá khách; POS không hiển thị giá gốc trên màn hình bán hàng.
- Mỗi cách chọn món thêm/ghi chú khác nhau là một dòng riêng trong giỏ, nên có thể bán cùng lúc `Americano` thường và `Americano + trân châu`.
- Khi tạo đơn FNB, Public API **không nhận món thêm lồng trong một dòng** (đã thử `toppings`, `toppingParentId` — đều bị bỏ qua). POS gửi mỗi món thêm thành một `orderDetails` riêng với `productId` của món thêm, số lượng = SL món chính × SL món thêm, giá gốc; ghi chú `Món thêm cho <tên món>`. Vì vậy trên FNB, món thêm có thể hiển thị thành dòng riêng thay vì thụt dưới món chính, nhưng tổng tiền và danh sách món vẫn khớp.
- Nếu món thêm bị xoá/ngừng bán trên KiotViet, backend từ chối thanh toán dòng đó và báo rõ tên món thêm để thu ngân chọn lại.

### 3.6. Gộp món trùng tên (phân loại)

- Nhiều sản phẩm FNB có cùng tên nhưng khác phân loại (size, vị…) và `masterProductId`. POS gộp chúng thành **một ô món** trên lưới, hiển thị giá “từ …” và số phân loại.
- Gộp theo **tên món** (không phân biệt danh mục / bảng giá), nên món bán ở nhiều danh mục chỉ còn một ô và vẫn xuất hiện ở từng danh mục liên quan. Thanh danh mục cũng gộp các danh mục trùng tên và ẩn danh mục rỗng cho gọn.
- Gộp cả các cách viết của cùng một món: `Americano` + `Americano Nóng` (thêm thuộc tính **Nhiệt độ**: Đá/Nóng), `Hot Matcha` + `Matcha Nóng`, `Bạc Sỉu` + `Bạc Xỉu`. Món chỉ có một phiên bản (ví dụ `Socola Nóng`) vẫn giữ nguyên tên.
- Lọc **2 tầng như KiotViet**: tầng 1 là nhóm lớn (ĐỒ UỐNG, ĐỒ ĂN, MINI MART, COMBO, DỊCH VỤ, QUÀ TẶNG), tầng 2 là danh mục con (CÀ PHÊ, TRÀ, ĐÁ XAY, SODA…). Chọn nhóm sẽ lọc cả các danh mục con bên trong; bấm lại danh mục con đang chọn để bỏ lọc.
- Khi gõ tìm kiếm, POS tìm trên toàn bộ thực đơn (bỏ qua bộ lọc nhóm/danh mục) để không bỏ sót món.
- Khi chạm, hộp thoại hiện **Phân loại** theo thuộc tính như KiotViet: `SIZE` (S/M/L), `Đơn vị tính`… thay vì danh sách phẳng. Nếu món có nhiều bảng giá trùng size nhưng khác giá, hiện thêm nhóm **BẢNG GIÁ** (BMC/BML/CT) để chọn đúng mặt hàng.
- Biến thể trùng nhãn **và** trùng giá chỉ giữ một lựa chọn; cùng nhãn nhưng khác bảng giá thì nhãn trong giỏ/bill kèm bảng giá (`S · BMC`, `S · CT`) để phân biệt. Không hiển thị giá gốc ở bất kỳ đâu trên màn hình bán hàng.
- Mỗi biến thể vẫn giữ `productId` riêng để gửi FNB đúng giá gốc. Món đã chọn hiển thị kèm nhãn phân loại trong giỏ và trên bill.
- Món đã có trong giỏ: chạm vào dòng món để mở lại hộp thoại chỉnh món thêm, ghi chú và số lượng; giá và `productId` của phân loại đã chọn được giữ nguyên. Nút **Sửa** riêng và ảnh thu nhỏ trong dòng giỏ đã bỏ để giống KiotViet FNB.
- Chế độ demo có sẵn món `Trà đào cam sả` với 2 phân loại `M`/`L` (thuộc tính `SIZE`, `Đơn vị tính`) và 10 món thêm nhóm `TP_BML` để xem thử hộp thoại chọn món/món thêm.

---

## 4. Nghiệp vụ giá & in K80

### 4.1. Công thức

- **Giá khách theo danh mục (bản 2.0):** với mỗi món/món thêm, hệ thống tra `markupByCategory[categoryId]` của danh mục KiotViet → nếu trống thì lên danh mục cha → nếu vẫn trống thì dùng `markupPercent` chung. Công thức: `giá khách = round(giá gốc × (1 + markup% áp dụng / 100))`. Món thêm tính riêng theo danh mục của nó (không có thì theo danh mục món chính) rồi cộng vào đơn giá món chính.

| Thành phần               | Công thức                                                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tổng gốc quán            | `Σ((giá gốc món + Σ giá gốc món thêm × SL) × SL món)`                                                                                                                                         |
| Tổng tiền hàng khách     | `Σ((giá khách món + Σ giá khách món thêm × SL) × SL món)`                                                                                                                                     |
| Chiết khấu khách         | `scaleDiscount = true`: `chiết khấu gốc × hệ số` (mọi dòng cùng % → đúng `1 + %/100`; khác % theo danh mục → hệ số bình quân `Tổng tiền hàng khách / Tổng gốc quán`); `false`: giữ nguyên VNĐ |
| Giảm giá khuyến mãi      | Server tính theo mã: `%` hoặc số tiền, có đơn tối thiểu / giảm tối đa / lượt dùng                                                                                                             |
| Tổng khách trả (Liên 1)  | `Tổng tiền hàng khách − Chiết khấu khách − Giảm khuyến mãi`                                                                                                                                   |
| Doanh thu gốc (KiotViet) | `Tổng gốc quán − Chiết khấu gốc`                                                                                                                                                              |
| Tiền chia đối tác        | `Tổng khách trả − Doanh thu gốc`                                                                                                                                                              |

Backend luôn là nguồn tính toán cuối cùng: khi thanh toán, giá gốc + `categoryId` của món/món thêm được đối chiếu lại với catalog KiotViet (nếu có; bỏ qua `basePrice`/`categoryId` do trình duyệt gửi), các tham số `markupPercent` / `markupByCategory` / `scaleDiscount` lấy từ cấu hình trong MySQL (`app_settings.config`) tại thời điểm bấm thanh toán; mã khuyến mãi và bàn/thẻ được xác thực lại trong MySQL. Mỗi dòng hóa đơn/món thêm lưu kèm `markupPercent` đã áp dụng và `customerPrice`/`mainCustomer` để in lại hóa đơn cũ không phụ thuộc cấu hình hiện tại.

### 4.2. Ba liên in

- **Liên 1 — Giao khách:** đơn giá và thành tiền theo % cộng của từng danh mục, tổng tiền hàng, chiết khấu, khuyến mãi, **Tổng cộng**, tiền khách đưa/tiền thối, kèm khối **QR Shopee** (có thể tắt/sửa trong Chỉnh sửa mẫu in). Liên này **không in mã QR VietQR thanh toán**; mã VietQR chỉ nằm trên phiếu QR in riêng trước khi thu tiền.
- **Liên 2 — Lưu quầy / đối soát:** tất cả dòng món dùng **giá khách** như liên 1; phần đối soát chỉ tổng hợp tổng gốc quán và phần chia đối tác, không in đơn giá gốc từng món. Khối đối soát ghi rõ:
  - `Cộng thêm (+X%): [Tiền chia đối tác]`
  - `Khách đã trả: [Tổng Liên 1]`
- **Liên 3 — Phiếu bếp:** chỉ gồm **bàn/thẻ**, mã đơn, thời gian, tên món × số lượng, món thêm và ghi chú. Không in giá.

Mỗi liên nằm trên một trang riêng (`page-break-before: always`), khổ in `@page { size: 80mm auto; margin: 4mm; }` — vùng nội dung 72mm, phù hợp máy in nhiệt 76–80mm. Từ bản 1.6, cỡ chữ bill được tăng rõ rệt (chữ gốc 11.5px; tên quán 18.5px; bảng món 10px; tổng cộng 13.5px; ghi chú 8.5px...), đồng thời có thể chọn **Admin → Chỉnh sửa mẫu in** để bật/tắt khối hoặc tự soạn mẫu HTML tùy chỉnh (xem mục 4.11). Từ bản 1.7, hóa đơn có thêm khối **QR Shopee** (ảnh QR `frontend/public/shop-qr.png` mặc định trỏ `shopee.vn/baominhcoffee` + tiêu đề/lời nhắn, bật mặc định) và mỗi liên có lề trái/phải 2mm khi in để chữ không bị cắt mép giấy. Hiện tại lề trên **7mm**, **lề dưới 20mm** (thêm 6 dòng đẩy giấy trước `GS V 0`) để báo cáo cuối ngày / hóa đơn dài không bị dao cắt vào phần cuối.

### 4.3. Cài máy in

**Trên máy tính (bản web):**

1. Cài driver máy in nhiệt, chọn khổ giấy 80mm.
2. Trong hộp thoại in của Chrome/Edge: chọn đúng máy in, **Margins: Default**, tắt **Headers and footers**.
3. Bấm **THANH TOÁN (F9)** → xác nhận trong hộp thoại thanh toán — hệ thống tự gọi `window.print()` sau khi lưu hóa đơn. Có thể bấm **In lại 3 liên** ở hộp thoại thành công hoặc từ bảng hóa đơn trong Admin.

**Trên ứng dụng Android (APK):**

- Không dùng `window.print()`. Mỗi lần in, app dựng phiếu ở khổ 72mm, chụp thành ảnh bitmap 576 chấm (1-bit) rồi gửi thẳng lệnh ESC/POS (`GS v 0`) tới máy in K80 qua plugin nhiệt gốc.
- Bấm nút **máy in** trên thanh tiêu đề (chỉ hiện trong APK) — cửa sổ yêu cầu **mật khẩu quản trị viên** (tài khoản Quản lý/nhân viên không mở được cài đặt máy in). Chọn kết nối: **Bluetooth đã ghép đôi (SPP)** · **quét BLE** · **USB OTG** · **TCP/IP (cổng 9100)**; đặt **Tên máy in** dễ nhớ (ví dụ “Máy in quầy”); bấm **In thử** rồi **Lưu cấu hình**. Cấu hình (kết nối + tên + tự cắt giấy) được lưu trên thiết bị và dùng ngay cho các lần in sau, không cần chọn/cấu hình lại; chi tiết & cách build xem mục 10.
- Trước khi cắt, mỗi liên có lề trên **7mm**, lề dưới **20mm**, trái/phải **2mm** (padding khi chụp phiếu + đẩy thêm 6 dòng trước lệnh cắt) để dao cắt không cắt vào nội dung, đặc biệt phần “Hủy đơn / Giá trị hủy” của báo cáo cuối ngày; sau mỗi liên gửi `ESC d 6` + **`GS V 0`** (khi bật **Tự cắt giấy sau mỗi liên**).
- **Tăng tốc phản hồi in:** với hóa đơn 3 liên, app xếp 3 liên vào một vùng ẩn và gọi `html2canvas` **một lần duy nhất**, sau đó cắt canvas thành 3 raster theo chiều cao từng liên rồi ghép 3 job ESC/POS (mỗi job có lệnh cắt riêng) — thay vì chụp 3 lần như trước; đồng thời chờ font tối đa 650ms/lần đầu, cache ảnh mạng và giảm độ trễ bắt đầu in từ 260ms còn ~30ms. Kết quả đo giả lập: 3 liên ~0,5 giây, 1 liên ~0,22 giây (chưa kể thời gian truyền USB và thời gian cơ khí máy in chạy).
- Phiếu QR VietQR được tải qua backend (`/api/vietqr-image`) khi cần để tránh lỗi CORS, rasterize rồi in cùng cơ chế (có cắt giấy). Ảnh QR Shopee trong hóa đơn dùng file nội bộ `/shop-qr.png` (hoặc ảnh data URL do admin tải lên) nên không phụ thuộc mạng.

### 4.4. Bàn / thẻ

- Màn hình thu ngân mở bằng **sơ đồ bàn/thẻ** nằm ngay trong khung danh mục món, vẫn giữ **panel đơn hàng bên phải**. Chọn bàn → mở thực đơn → order → thanh toán → in bill → tự quay về sơ đồ sau khi hoàn tất.
- Seed sẵn 30 thẻ (`THẺ 01`…`THẺ 30`), **Mang về** và **Giao đi**.
- Admin → **Bàn / Thẻ** để thêm, sửa, đổi thứ tự, ẩn/hiện hoặc xóa bàn.
- Hóa đơn lưu `tableId` + `tableName`; tên bàn trên bill lấy từ MySQL tại thời điểm thanh toán (không tin dữ liệu trình duyệt).

### 4.5. Mã khuyến mãi

- Admin → **Khuyến mãi** để tạo mã: giảm theo `%` hoặc số tiền, đơn tối thiểu, giảm tối đa, giới hạn lượt, thời gian áp dụng, bật/tắt.
- Trong hộp thoại thanh toán, thu ngân nhập mã và bấm **Áp dụng**; server kiểm tra điều kiện và trả mức giảm.
- Mã được kiểm tra lại lần cuối khi thanh toán; số lượt dùng tăng sau khi lưu hóa đơn. Nếu hóa đơn đã dùng mã bị **xóa mềm**, lượt dùng của mã được hoàn lại 1 (không âm); khi admin **khôi phục** hóa đơn, lượt dùng của mã được tính lại.
- Chiết khấu gốc thủ công và giảm giá khuyến mãi là hai khoản riêng, đều hiển thị trên bill.

### 4.6. Thanh toán VietQR

- Admin → **Ngân hàng · VietQR**: bật VietQR, nhập mã BIN/ID ngân hàng (VD `970436` Vietcombank), số tài khoản, chủ tài khoản, kiểu ảnh QR và tiền tố nội dung CK.
- Khi thu ngân chọn **Chuyển khoản**, hệ thống hiển thị mã QR sinh từ `https://img.vietqr.io/image/{bankId}-{accountNo}-{template}.png` với `amount` đúng bằng tổng khách phải trả và `addInfo` là mã đơn.
- Bấm **In mã QR cho khách** để in riêng một phiếu QR khổ K80 (đúng số tiền, nội dung CK, ngân hàng, số tài khoản) — khách quét và chuyển khoản trước.
- Sau khi nhận đủ tiền, thu ngân bấm **Xác nhận thanh toán** để lưu hóa đơn và in **3 liên** (khách · quầy · bếp). Liên khách không in lại mã QR.
- Nếu chưa cấu hình ngân hàng, POS vẫn cho xác nhận chuyển khoản thủ công nhưng hiển thị cảnh báo để vào Admin bật VietQR; nút in phiếu QR yêu cầu cấu hình ngân hàng trước.

### 4.7. Tồn kho sản phẩm

- Admin → **Tồn kho** (`/admin/inventory`, chỉ tài khoản admin) quản lý tồn kho theo từng SKU/phân loại bán được (khóa `productId`): bật **Theo dõi tồn** và nhập số lượng tồn, ngưỡng cảnh báo sắp hết; có thể sửa nhanh số lượng/ngưỡng, ngừng theo dõi hoặc làm mới.
- Mặc định mọi SKU **chưa theo dõi** = không giới hạn tồn kho, không chặn bán hàng (để không ảnh hưởng dữ liệu cũ). Chỉ SKU đang theo dõi mới bị kiểm tra tồn khi thanh toán.
- Trang Tồn kho có ô tìm kiếm, bộ lọc (Tất cả / Đang theo dõi / Sắp hết / Hết hàng / Chưa theo dõi), thẻ tổng hợp (SKU đang theo dõi, sắp hết, đã hết, tổng đơn vị tồn) và bảng chỉnh sửa trực tiếp.
- Trên quầy thu ngân, thẻ món có badge **Kho N** / **Sắp hết · N** / **Hết hàng**; thẻ hết hàng (khi tất cả phân loại đều theo dõi và hết tồn) bị vô hiệu hóa. Hộp chọn phân loại/món thêm hiển thị tồn kho và chặn chọn phân loại/món thêm đã hết hàng.
- Khi thanh toán, server trừ tồn kho trong một giao dịch (khóa dòng) cho các SKU đang theo dõi; nếu không đủ tồn, trả HTTP 409 `OUT_OF_STOCK` kèm chi tiết và **không** tạo hóa đơn/đơn KiotViet. Sau khi thanh toán thành công, quầy tự nạp lại danh mục để cập nhật tồn.
- **Xóa mềm** hóa đơn hoàn lại đúng số lượng đã trừ của các SKU đang theo dõi; **khôi phục** hóa đơn trừ lại đúng số lượng đó (nếu không đủ tồn sẽ báo 409 và không khôi phục). Hóa đơn cũ không có dữ liệu tồn kho thì bỏ qua bước này.
- Thao tác cập nhật/ngừng theo dõi tồn kho được ghi vào `backend/data/admin-audit.log` (`inventory.update`, `inventory.untrack`); dữ liệu tồn kho chỉ lưu trong MySQL (bảng `product_inventory`, từ bản 2.1 không còn ghi `backend/data/inventory.json`).

### 4.8. Màn hình khách (màn hình thứ hai)

- **Quản lý ảnh (chỉ admin):** vào **Quản trị → Màn hình khách** (`/admin/customer-display`), trang **Quản lý màn hình phụ** gồm 2 nhóm ảnh:
  - **Màn hình chờ** — hiển thị khi không có đơn hàng: tối đa **9 ảnh** (đề xuất 1280 × 730 px, tỷ lệ 16:10), hiện **toàn màn hình** khi quầy rảnh và sau khi thanh toán xong.
  - **Màn hình đơn hàng & thanh toán** — hiển thị khi đang nhận order/thanh toán: tối đa **9 ảnh** (đề xuất 600 × 680 px, tỷ lệ 3:4), hiện ở khung bên trái cạnh bảng món.
  - Mỗi nhóm có lưới 3×3 ô ảnh (bấm ô **+** để tải ảnh lên ngay, bấm **×** trên ảnh để xóa, bấm ảnh để xem trước); khung xem trước bên phải mô phỏng đúng bố cục màn hình khách. **File ảnh** lưu tại `backend/data/customer-display/`, tối đa 8MB/ảnh (PNG/JPG/WEBP/GIF); **metadata** (id, tên file, mime, kích thước, thời điểm tạo) lưu trong MySQL `app_settings.customer_display_images` (từ bản 2.1, không còn ghi `images.json`). Ảnh chờ đơn cũ (`waiting.json`/`waiting-image`) tự chuyển sang nhóm “Màn hình chờ”.
- **Khi quầy rảnh / thanh toán xong:** `/customer` phủ toàn màn hình ảnh chờ; nếu có nhiều ảnh thì tự luân phiên nhẹ mỗi **6,5 giây** (có chấm chỉ báo); chưa có ảnh thì hiện màn hình chờ mặc định.
- **Khi thu ngân thêm món / mở thanh toán:** màn hình khách chuyển sang bố cục **ảnh đơn hàng (3:4) bên trái + bảng món bên phải** (cột Tên món · Số lượng · Thành tiền, tổng cộng, giảm giá/khuyến mãi; ảnh đơn hàng cũng luân phiên nếu có nhiều ảnh). Không có ảnh đơn hàng thì khung trái hiện logo Bảo Minh Legacy.
- **Khi chọn Chuyển khoản:** thẻ **VietQR** (mã QR, số tiền, ngân hàng, số tài khoản, chủ tài khoản, nội dung CK) xuất hiện bên phải bảng món (bảng món thu gọn còn nửa trái). Bản 2.0 phóng to mã QR để khách quét dễ hơn: **260px** ở màn ≥1280×720, **212px** ở 1024×600, **180px** ở màn thấp 853×475, **264px** ở màn dọc 720×1280; thẻ QR rộng 286–340px và tự thu gọn khoảng đệm để không bị cắt/che. Màn hình **giữ nguyên nội dung thanh toán** trong suốt quá trình thu tiền, không tự chuyển về ảnh chờ.
- **Khi thanh toán thành công:** màn hình khách trở lại ảnh chờ (hoặc màn hình cảm ơn mặc định nếu chưa có ảnh chờ). Nếu backend khởi động lại giữa lúc đang thanh toán, trang `/customer` giữ trạng thái thanh toán thêm 15 giây để không nháy ảnh.
- Đồng bộ qua backend: quầy thu ngân gửi trạng thái lên `POST /api/customer-display/state` (ngay khi đổi + heartbeat 4 giây), `/customer` đọc `GET /api/customer-display/state` mỗi 600ms (trả kèm `images: { waiting, order }`, ảnh tải qua `/api/customer-display/image/:kind/:id`). Trạng thái món/QR chỉ nằm trong bộ nhớ tiến trình backend, không ghi DB; giá gốc và phần đối tác không bao giờ gửi sang màn khách.
- Trên máy POS 2 màn hình thật, APK dùng Android `Presentation` + WebView (plugin `CustomerDisplay`) để mở `${server}/customer` trên màn phụ. Xem cách thử trên giả lập ở mục 10.7.

### 4.9. Chọn nhóm món hiển thị trên quầy (Món hiển thị)

- Vào **Quản trị → Tổng quan → khối VẬN HÀNH → thẻ “Món hiển thị”**. Mặc định chọn **Hiển thị tất cả nhóm** (giữ nguyên hành vi cũ).
- Chọn **Chỉ hiển thị nhóm được chọn** rồi tick các nhóm/danh mục con muốn bán (ví dụ chỉ tick **MINI MART**), có thể tìm kiếm, **Chọn tất cả / Bỏ chọn tất cả**, rồi bấm **Lưu hiển thị món**. Tick nhóm cha sẽ tick toàn bộ danh mục con; có thể bỏ tick từng danh mục con nếu muốn.
- Server lọc ngay trong `/api/catalog` (theo sản phẩm gốc KiotViet trước khi gộp món), nên món thuộc nhóm bị bỏ chọn **không được gửi xuống quầy**: không hiện trên lưới món, không có trong tab nhóm/danh mục con, không xuất hiện khi tìm kiếm; màn hình khách cũng chỉ nhận món thu khách đã chọn.
- Quầy thu ngân đang mở tự nhận thay đổi: server tăng `menuRevision` (trả trong `/api/config`); quầy kiểm tra mỗi 12 giây (và khi quay lại tab) → tự gọi lại `/api/catalog`; nếu nhóm đang chọn bị ẩn thì quầy quay về “Tất cả”. Có thể bấm nút tải lại trên thanh tiêu đề quầy để cập nhật ngay.
- Cấu hình lưu trong MySQL `app_settings.config` (key `posMenuMode` = `all` / `selected`, `posVisibleCategoryIds` = danh sách ID danh mục KiotViet, `menuRevision`). Thao tác lưu ghi audit `menu.visibility.update` vào `backend/data/admin-audit.log`. Chỉ admin được xem/lưu (quản lý không vào trang Tổng quan).
- Lưu ý: đây là bộ lọc **hiển thị trên quầy**; hóa đơn cũ trong MySQL không bị ảnh hưởng, tồn kho vẫn quản lý trên toàn bộ SKU KiotViet.

### 4.10. Báo cáo cuối ngày & in K80 đối soát két

- Vào **Báo cáo cuối ngày** (`/admin/end-of-day`) từ **menu góc phải quầy thu ngân**, từ tab trên trang quản trị, hoặc mở thẳng URL. **Không cần đăng nhập:** nhân viên thu ngân mở xem/in trực tiếp để đối chiếu két (không cần mật khẩu admin/quản lý, không mở được cấu hình/hóa đơn). Khi có token admin/quản lý hợp lệ thì “Người lập” in đúng _Quản trị viên / Quản lý_; không có token in _Nhân viên_. Chọn ngày bằng ô chọn ngày hoặc nút nhanh **Hôm nay / Hôm qua**, bấm **Làm mới** để tải lại.
- Báo cáo tổng hợp theo ngày (múi giờ Việt Nam) từ hóa đơn **đang tính doanh thu**: tổng doanh thu, số đơn, tổng món, tiền hàng, chiết khấu tay, giảm giá khuyến mãi, doanh thu gốc quán, chia đối tác; phân rã **2 hình thức thanh toán** (Tiền mặt · Chuyển khoản; dữ liệu cũ Thẻ/Ví được gom vào Chuyển khoản) kèm số đơn và tỷ trọng; phần **Tiền mặt thu trong ngày** (kèm tiền khách đưa / tiền thối) để đối soát két.
- Hóa đơn **xóa mềm** trong ngày bị loại khỏi doanh thu nhưng được đếm riêng (“Đã loại N hóa đơn xóa mềm…”) để đối soát.
- Nút **In K80** (trên đầu trang và trong khung Bản in K80) in một phiếu khổ 80mm theo mẫu đối soát cuối ngày (bản 1.8, giống mẫu KiotViet): đầu phiếu `Ngày tạo: dd/mm/yyyy HH:mm`, `Người lập`, tiêu đề **Báo cáo cuối ngày**, `Ngày bán`, `Chi nhánh`; các khối **Tổng kết thu chi** (Tổng thu · Tổng chi · Thu - Chi), **Phương thức thanh toán** (Tiền mặt · Chuyển khoản), **Tổng kết bán hàng** (Hóa đơn · Số lượng sản phẩm · Tổng tiền hàng · Phí trả hàng · Hoàn trả thu khác · Thực thu), **Đơn đang phục vụ**, **Phiếu trả**, **Hủy món** (các mục chưa hỗ trợ hiển thị 0), **Giảm giá** (Số lượng hóa đơn giảm giá · Tổng giảm giá) và **Hủy đơn** (Số lượng hóa đơn hủy = số hóa đơn xóa mềm trong ngày · Giá trị hủy). Số tiền in dạng số có phân cách nghìn (ví dụ `52.800`). Trên APK phiếu được rasterize 576 chấm và in nhiệt trực tiếp (có tự cắt nếu bật); trên web dùng hộp thoại in khổ 80mm. Khung **Bản in K80** bên phải hiển thị trọn nội dung phiếu trước khi in, **không còn khung cuộn/max-height cắt mất phần cuối**; kích thước xem trước đúng khổ in 72mm + lề 7mm trên / 2mm hai bên / 20mm dưới. Trang báo cáo có **6 KPI** gồm **Đơn hủy** (số lượng đơn hủy + giá trị hủy) lấy từ `deletedCount`/`deletedAmount`, và phiếu in có khối **Hủy đơn** (Số lượng hóa đơn hủy · Giá trị hủy) với lề dưới 20mm + 6 dòng đẩy giấy để không bị mất phần cuối. Sửa lỗi phiếu dài bị mất phần cuối (Giảm giá/Hủy đơn): khi chụp bằng `html2canvas` mở rộng `windowWidth/windowHeight` tối thiểu bằng khổ phiếu (WebView/điện thoại màn hình thấp không còn cắt phần dưới), đồng thời ở bản in trình duyệt cho phép `.receipt.eod-receipt` ngắt trang tự nhiên thay vì `page-break-inside: avoid` gây khuất cuối phiếu. API trả thêm `shopName`, `branchName`, `discountedOrders`, `generatedBy`; endpoint công khai (không bắt Bearer), các API quản trị khác vẫn yêu cầu đăng nhập.

### 4.11. Chỉnh sửa mẫu in K80 (khối tiêu chuẩn + mẫu HTML tùy chỉnh)

- Vào **Quản trị → nút “Mẫu in”** hoặc trực tiếp đường dẫn **`/admin/templates`** (cần quyền `templates.manage`; mặc định admin). Trang **Chỉnh sửa mẫu in** mở trực tiếp, không còn hộp thoại modal, có nút **Quay lại**; lưu xong vẫn ở lại trang và nút chuyển **Đã lưu**. Thanh công cụ soạn HTML kiểu editor chuyên nghiệp (icon gọn chia nhóm: hoàn tác/làm lại, Source, Format, định dạng đoạn, phông/cỡ chữ, đậm/nghiêng/gạch chân/gạch ngang, màu chữ/màu nền, xóa định dạng, căn lề, danh sách, thụt lề, đường kẻ, chèn bảng 2×2, chèn trường động). Trang có 2 chế độ:
  - **Mẫu K80 tiêu chuẩn:** bật/tắt từng khối (nhãn liên in, địa chỉ, hotline, đơn vị tính, ghi chú món, món thêm, mã KiotViet, bàn/thẻ, thu ngân, hình thức thanh toán, khuyến mãi, phiếu bếp, khối đối soát đối tác, ô chữ ký) và sửa lời tiêu đề / ghi chú / lời cảm ơn / ghi chú bếp / chân trang / ghi chú phiếu QR.
  - **Mẫu HTML tùy chỉnh — mỗi liên 1 mẫu riêng:** 3 tab **Liên khách · Liên quầy · Phiếu bếp** (đồng bộ với tab xem trước bên phải). Mỗi liên lưu HTML riêng (`customHtmlCustomer`, `customHtmlShop`, `customHtmlKitchen`); chọn mẫu gợi ý (_Mẫu Bảo Minh Legacy đầy đủ_, _Mẫu Phiếu tính tiền_, _Mẫu gọn K80_) rồi sửa trực tiếp như trình soạn thảo rich-text: phông chữ, cỡ chữ (px), in đậm/nghiêng/gạch chân/gạch ngang, màu chữ, căn trái/giữa/phải, danh sách, đường kẻ, hoàn tác/làm lại, chế độ **Source** để sửa mã HTML. Liên chưa có mẫu riêng sẽ **hiển thị sẵn mẫu mặc định trong editor để sửa trực tiếp trên giao diện** (chỉnh xong bấm **Lưu mẫu in** để tạo mẫu riêng; chưa sửa thì liên vẫn dùng mẫu K80 chuẩn). Nút **Xóa mẫu liên này** chỉ xóa mẫu của liên đang chọn và đưa editor về mẫu mặc định; để trống liên đó sẽ quay về mẫu K80 tiêu chuẩn cho riêng liên đó.
  - **Source định dạng dễ đọc:** bật **Source** tự động format HTML (xuống dòng theo khối, thụt lề 2 khoảng trắng, giữ chip trường động `<span class="tpl-token" data-token="...">`); có nút **Format** để định dạng lại sau khi dán/sửa mã tay. Chữ trong Source dùng font monospace, `tab-size: 2`.
  - **Trường động:** chèn chip `Tên quán`, `Địa chỉ`, `Hotline`, `Tiêu đề bill`, `Nhãn liên in`, `Mã hóa đơn`, `Mã KiotViet`, `Bàn / thẻ`, `Thời gian`, `Giờ in`, `Thu ngân`, `Hình thức TT`, `Bảng món chi tiết`, `Danh sách món gọn`, `Tổng số lượng món`, `Tổng tiền hàng`, `Chiết khấu tay`, `Mã/Giảm giá KM`, `Tổng cộng`, `Tiền khách đưa`, `Tiền thối`, `Chia đối tác`, `Doanh thu gốc quán`, **`Khối QR Shopee (ảnh + chữ)`**, **`Chỉ ảnh QR`**, `Ghi chú cuối bill`, `Lời cảm ơn`, `Ghi chú đơn`, `Chân trang`… Khi in, mỗi chip được thay bằng dữ liệu thật của hóa đơn; với **Phiếu bếp**, `itemsTable`/`itemsList` chỉ in tên món, số lượng, ghi chú và món thêm (không giá).
  - **QR Shopee trong bill — bật/tắt riêng từng liên (đã chuyển sang tab Mẫu HTML tùy chỉnh):** 3 công tắc riêng **Hiển thị QR trên liên khách / liên quầy / phiếu bếp** (lưu `showShopQrCustomer`, `showShopQrShop`, `showShopQrKitchen`; mặc định khách + quầy bật, bếp tắt; `showShopQr` cũ tự động map cho khách + quầy khi nâng cấp). Cụm QR Shopee gồm công tắc từng liên, khung xem trước ảnh QR, nút **Chọn ảnh QR…** (PNG/JPG/WEBP/GIF ≤ 400KB, lưu dạng data URL) / **Dùng QR mặc định** (`/shop-qr.png`) và các ô chữ: Tiêu đề QR (`CHÍNH THỨC`), Dòng phụ (`Đại Lý Ủy Quyền Chính Hãng Của Bảo Minh Đã Có Trên Shopee`), Dòng chữ dưới QR 1 (`shopee: baominhcoffee`), Dòng chữ dưới QR 2 (`(mua hàng chính hãng - an tâm chất lượng)`). Tắt QR của một liên chỉ ẩn QR trên liên đó; mẫu K80 tiêu chuẩn cũng dùng đúng công tắc theo liên; phiếu bếp chỉ in QR khi bật riêng.
  - **Tự chèn QR cho mẫu HTML đã lưu:** nếu mẫu HTML tùy chỉnh của liên khách/liên quầy chưa có token QR/ảnh QR nhưng bật “Hiển thị QR trên hóa đơn”, hệ thống tự chèn ảnh QR ngay trước dòng chữ chứa `shopee: baominhcoffee` (hoặc cuối mẫu nếu không có dòng này) — nhờ vậy mẫu đang dùng của quán có ngay QR mà không cần sửa lại mẫu.
  - **Xem trước** bên phải cập nhật ngay theo từng liên _Liên khách · Liên quầy · Phiếu bếp_. Ở chế độ Mẫu HTML tùy chỉnh, đổi tab liên sẽ đổi luôn liên đang sửa; phiếu bếp có mẫu HTML riêng hoặc dùng mẫu bếp tiêu chuẩn (bật/tắt bằng `showKitchen`).
  - HTML được **làm sạch** (whitelist thẻ/thuộc tính; bỏ `script/iframe/style độc hại/on*…`; cho phép `<img>` với `src` là `data:image/...;base64,...` hoặc đường dẫn nội bộ `/...`, chặn `javascript:`) trước khi lưu vào `config.receipt.customHtmlCustomer` / `customHtmlShop` / `customHtmlKitchen` (mỗi mẫu tối đa 30.000 ký tự; `customHtml` cũ được giữ làm bản sao tương thích của mẫu liên khách) và một lần nữa khi render; tự chuyển border-bottom inline của ô bảng thành đường kẻ trong luồng nội dung để bản in không bị lệch nét; mọi thay đổi lưu qua `PUT /api/admin/settings`.
- Cỡ chữ bill: mặc định tăng so với bản 1.5 (chữ gốc 11.5px, tên quán 18.5px, tiêu đề 12.5px, meta 10px, bảng món 10px, tổng cộng 13.5px, ghi chú 8.5px; phiếu bếp tên món 14px; phiếu QR số tiền 13px; báo cáo cuối ngày dùng cùng cỡ chữ lớn). Trong mẫu HTML tùy chỉnh, admin có thể đặt cỡ chữ lớn/nhỏ tùy ý bằng thanh công cụ.

### 4.12. Phân quyền chức năng theo tài khoản & cấu hình máy in

- **Trang Phân quyền (`/admin/permissions`, chỉ tài khoản admin):** tab **Phân quyền** trên header quản trị. Giao diện 2 cột: danh sách tài khoản bên trái (kèm số quyền đang bật / “Toàn quyền”) và ma trận công tắc bật/tắt từng chức năng theo nhóm bên phải. Mỗi lần bấm công tắc lưu ngay (không cần bấm Lưu), có nút **Khôi phục mặc định** để xóa tùy chỉnh riêng và quay về quyền mặc định theo vai trò.
- **Cơ chế quyền:** bảng `app_users` có cột `permissions JSON NULL` lưu **ngoại lệ theo tài khoản** (chỉ khác mặc định vai trò mới lưu). Quyền hiệu lực = quyền mặc định của vai trò + ngoại lệ riêng; **admin luôn có toàn bộ quyền** (không thể tắt để tránh khóa hệ thống). Mặc định hiện tại: **Quản lý** có `invoices.view`, `invoices.delete`, `invoices.edit_payment`, `invoices.push`, `settings.operations`; **Nhân viên ca** không có quyền quản trị nào; các quyền còn lại chỉ admin (có thể bật/tắt thêm cho từng tài khoản tại trang Phân quyền).
- **Danh sách chức năng có thể cấp:** `overview.view` (Tổng quan), `invoices.view` (Hóa đơn & xuất CSV), `invoices.delete` (Hủy hóa đơn), `invoices.edit_payment` (Sửa phương thức thanh toán sau giao dịch — mặc định Quản lý có), `invoices.push` (Đẩy KiotViet), `invoices.restore` (Khôi phục hóa đơn), `inventory.view` / `inventory.edit` (Tồn kho), `customer_display.manage` (Màn hình khách), `settings.operations` (Thiết lập vận hành: thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị — mặc định Quản lý có, không gồm cấu hình giá/KiotViet), `settings.manage` (Thiết lập chung đầy đủ: cấu hình giá, KiotViet, cơ sở dữ liệu — mặc định admin), `templates.manage` (Mẫu in), `printer.manage` (Cài đặt máy in), `users.manage` (Người dùng), `permissions.manage` (chỉ QTV). Bật quyền thao tác hóa đơn sẽ tự bật kèm `invoices.view`; tắt `invoices.view` sẽ tự tắt các quyền thao tác hóa đơn. Người có `users.manage` (không phải admin) chỉ quản lý được tài khoản không phải admin và không cấp được vai trò admin.
- **Hiệu lực tức thì & nhất quán:** quyền được tính lại từ MySQL ở mọi request (không nhét vào token) nên tắt/mở có hiệu lực ngay cả với phiên đang đăng nhập, không cần đăng nhập lại. Mọi API quản trị đều kiểm tra quyền tương ứng (API trả 403 kèm thông báo); giao diện ẩn tab/nút không có quyền và chuyển hướng về trang đầu tiên được phép. Menu quầy chỉ hiện **Thiết lập chung** khi có `settings.manage` hoặc `settings.operations` (Quản lý mặc định có `settings.operations`, trang chỉ hiện đúng các mục được phép), **Thiết lập máy in** khi có `printer.manage`, **Quản trị** khi có ít nhất một quyền vào trang quản trị; phiếu báo cáo cuối ngày vẫn công khai.
- **Cài đặt máy in:** tài khoản admin luôn mở trực tiếp; tài khoản khác cần được cấp `printer.manage` mới thấy mục **Thiết lập máy in** và mở Cài đặt máy in trực tiếp (không cần nhập lại mật khẩu admin). Không có quyền thì mục bị ẩn.
- **Đổi tên máy in:** trong **Cài đặt máy in** có ô **Tên máy in** (ví dụ “Máy in quầy”, “Máy in thu ngân”); tên này lưu cùng cấu hình (`label` trong `bm_printer_config`), hiển thị ở dòng _Máy in đang chọn_ / _Đã lưu_ và trong thông báo lưu.
- **Lưu máy in không cần cấu hình lại:** cấu hình gồm kiểu kết nối (Bluetooth/BLE/USB/TCP + địa chỉ/ID), tên gợi nhớ, `cutPaper` được lưu bền trong `localStorage` khóa `bm_printer_config`. Sau khi bấm **Lưu cấu hình**, các lần in sau (kể cả sau khi tải lại trang / mở lại app) dùng ngay cấu hình đã lưu; mở lại Cài đặt máy in vẫn thấy đúng kết nối, tên máy và tùy chọn cắt giấy đã lưu. Nút **Xóa cấu hình** xóa hoàn toàn cấu hình đã lưu; nút **Đổi máy chủ POS** vẫn dùng được trong Cài đặt máy in (sau khi xác thực admin).

### 4.13. Thanh toán tiền mặt mặc định đúng số tiền

- **Chỉ còn 2 phương thức: Tiền mặt và Chuyển khoản** (đã bỏ Thẻ &amp; Ví điện tử khỏi POS, bộ lọc/Modal Hóa đơn, báo cáo cuối ngày và API checkout; gửi `card`/`wallet` trả 400). Dữ liệu cũ nếu có `card`/`wallet` được gom vào nhóm Chuyển khoản khi thống kê/EOD.
- Trong hộp **Thanh toán**, khi chọn **Tiền mặt**, POS **không yêu cầu nhập/chọn tiền khách đưa**: mặc định `Khách đưa = Tổng khách cần trả`, `Tiền thối = 0đ`; khu vực tiền mặt chỉ hiển thị 2 dòng xác nhận _Khách đưa (mặc định)_ và _Tiền thối 0đ_ cùng ghi chú. Nút **Thanh toán** luôn bật sẵn (miễn không đang gửi), không còn nút gợi ý mệnh giá hay ô nhập tiền khách đưa và không còn lỗi “Tiền khách đưa chưa đủ tổng bill”.
- Khi xác nhận, client gửi `cashReceived = customerTotal`; backend tính `changeDue = 0`, lưu hóa đơn với `cashReceived = customerTotal`, `changeDue = 0`. Báo cáo cuối ngày hiển thị tiền mặt thu = tổng các đơn tiền mặt, tiền khách đưa = tổng đó, tiền thối = 0. Phương thức Chuyển khoản không thay đổi.

### 4.13b. Sửa phương thức thanh toán sau giao dịch, số hóa đơn ngắn & QR theo liên (bản 2.1.8)

- **Sửa phương thức thanh toán sau khi đã thanh toán:** trên trang **Hóa đơn** (`/admin/invoices`), hóa đơn chưa xóa mềm có nút **Sửa thanh toán** (biểu tượng bút hoặc nút trong chi tiết hóa đơn). Hộp thoại cho chọn **Tiền mặt / Chuyển khoản** (chỉ 2 lựa chọn), nhập **Lý do / ghi chú** (tùy chọn) và bấm **Lưu thay đổi**. Quyền riêng `invoices.edit_payment` (admin luôn có; Quản lý mặc định có; có thể bật/tắt cho từng nhân viên tại **Phân quyền**, cần bật kèm `invoices.view`).
  - **Lưu vết kiểm tra:** mỗi lần sửa ghi vào `invoice.paymentHistory` trên hóa đơn (`at`, `from`/`to`, `byId`, `byName`, `byUsername`, `byRole`, `reason`) và ghi audit `invoice.payment-update` vào `backend/data/admin-audit.log` (kèm IP/user-agent). Chi tiết hóa đơn hiển thị khối **Lịch sử sửa phương thức thanh toán** (thời gian, người sửa, từ → sang, lý do).
  - Khi đổi sang **Tiền mặt**: đặt `cashReceived = customerTotal`, `changeDue = 0`, xóa `bankQrUrl`; khi đổi sang **Chuyển khoản**: đặt `cashReceived = 0`, `changeDue = 0`, dựng lại `bankQrUrl` VietQR nếu ngân hàng đã cấu hình. API `PATCH /api/admin/invoices/:id/payment-method` (body `{ paymentMethod: "cash"|"transfer", reason? }`), trả 400 nếu trùng phương thức/không hợp lệ, 409 nếu hóa đơn đã xóa mềm.
- **Số hóa đơn ngắn, tăng dần:** thay mã dài `BMYYYYMMDD-xxxxxx` bằng mã ngắn `BM0001`, `BM0002`… Bộ đếm lưu bảng MySQL `invoice_counters` (`name='invoice'`), cấp số nguyên tử theo từng giao dịch nên không trùng khi nhiều quầy thanh toán đồng thời; khi nâng cấp DB cũ, bộ đếm tự khởi tạo theo số hóa đơn hiện có để tiếp tục tăng. **Mã ghép KiotViet:** hóa đơn chưa đồng bộ dùng `BM0001`…; sau khi đồng bộ KiotViet thành `<mã KiotViet>-BM0001` (ví dụ `1150-17-BM0001`), lưu `localCode` gốc để nội dung chuyển khoản/QR vẫn dùng mã BM ngắn. Mã ghép dùng trên hóa đơn, phiếu in, CSV cột “Mã hóa đơn”, báo cáo và tìm kiếm (CSV vẫn có cột “Mã KiotViet” riêng); hóa đơn cũ đã đồng bộ được tự động ghép khi khởi động lại backend. Đơn gửi KiotViet có kèm `Ma BM <localCode>` trong description/ghi chú dòng đầu để dễ đối chiếu.
- **QR Shopee bật/tắt theo từng liên:** xem mục 4.11 — 3 công tắc riêng Liên khách / Liên quầy / Phiếu bếp (`showShopQrCustomer`, `showShopQrShop`, `showShopQrKitchen`), áp dụng cho cả mẫu K80 tiêu chuẩn và mẫu HTML tùy chỉnh (token `shopQr`/`shopQrOnly` và tự chèn QR đều theo công tắc của liên đó).

### 4.15. Menu góc phải quầy thu ngân & badge trạng thái (bản 1.8)

- Thanh tiêu đề quầy thu ngân gọn lại: giữ **badge trạng thái** `ONLINE` / `OFFLINE` (nguồn danh mục) và badge **trạng thái máy in** (chấm xanh = đã cấu hình K80, trên APK); các chức năng cũ ở góc phải (nút máy in, tải lại, in lại đơn gần nhất, link Quản trị) được chuyển vào **nút Menu** (biểu tượng ☰ + chữ “Menu”; trên APK chỉ còn icon).
- Bấm **Menu** mở bảng nổi góc phải (giống bố cục KiotViet) gồm phần tài khoản (`Nhân viên: <tên hiển thị>`, `Tài khoản: @username · vai trò` — Quản trị viên/Quản lý/Nhân viên ca theo phiên đăng nhập ca, `Gian hàng`, `Chi nhánh · Online`) và các chức năng:
  - **Báo cáo cuối ngày** → `/admin/end-of-day` (mọi vai trò, kể cả nhân viên ca)
  - **Thiết lập chung** → `/admin/settings` (ẩn KPI/hóa đơn; hiện khi có `settings.manage` hoặc `settings.operations` — admin xem đầy đủ Cấu hình giá từ xa + Kết nối KiotViet + Vận hành bàn/thẻ, khuyến mãi, ngân hàng, món hiển thị, DB; Quản lý mặc định có `settings.operations` nên chỉ thấy **Thông tin quán** + bàn/thẻ, khuyến mãi, ngân hàng, món hiển thị, **không** thấy cấu hình giá/KiotViet/DB)
  - **Thiết lập máy in** → admin đang đăng nhập mở thẳng Cài đặt máy in; tài khoản Quản lý mở hộp thoại yêu cầu mật khẩu quản trị rồi mới vào Cài đặt máy in
  - **Quản trị** → `/admin` (chỉ admin/quản lý)
  - **Đăng xuất** → xác nhận, xóa token đăng nhập ca trên thiết bị (`sessionStorage`) và quay về màn hình đăng nhập ca
  - **Nhân viên ca** chỉ thấy **Báo cáo cuối ngày** và **Đăng xuất** (ẩn Thiết lập chung / Thiết lập máy in / Quản trị).
- Phần tiện ích nhỏ cuối menu giữ các chức năng cũ: **Tải lại dữ liệu** và **In lại 3 liên gần nhất** (khi có hóa đơn gần nhất). Bấm ra ngoài (backdrop) hoặc `Esc` để đóng menu; menu tự vừa khung ở cả desktop 1366×820 và APK 853×475 (không tràn ngang).

### 4.16. Ô tìm bàn / thẻ (F3) mới (bản 1.8)

- Khi đang ở sơ đồ bàn/thẻ, ô tìm kiếm chuyển vào ngay trong bảng chọn bàn: khung trắng bo góc có icon kính lúp, placeholder **“Tìm bàn / thẻ (F3)...”**, nút `×` xóa nhanh, nhãn `F3` và bộ đếm kết quả (`1/32 vị trí`). Ô tìm kiếm trên thanh tiêu đề tạm ẩn khi chọn bàn để tránh trùng lặp; khi đã chọn bàn (vào thực đơn) thanh tiêu đề hiện lại ô **Tìm món (F3)**.
- Phím **F3** luôn focus đúng ô: ô tìm bàn khi đang chọn bàn/thẻ, ô tìm món khi đang mở thực đơn. Lọc theo tên hoặc mã bàn, không phân biệt dấu/hoa thường; nút `×` xóa từ khóa và hiện lại toàn bộ bàn. Nút làm mới sơ đồ bàn giữ nguyên bên cạnh bộ lọc.

### 4.17. Tỉ lệ cộng thêm theo danh mục KiotViet (bản 2.0)

- **Cấu hình:** vào **Quản trị → Thiết lập chung** (`/admin/settings`) hoặc **Cấu hình giá từ xa** ở trang Tổng quan (chỉ tài khoản có quyền đầy đủ `settings.manage` — mặc định admin; Quản lý mặc định chỉ có `settings.operations` nên không thấy/không sửa được cấu hình giá và KiotViet). Dưới ô **Tỷ lệ cộng thêm (markup)** chung có khối **Cộng thêm theo danh mục KiotViet** liệt kê toàn bộ danh mục KiotViet (dạng cây cha/con, kèm ID) với ô nhập `%` cho từng danh mục:
  - Để trống = dùng tỷ lệ chung (`markupPercent`).
  - Nhập `0` = không cộng thêm cho danh mục đó (giá khách = giá gốc KiotViet).
  - Giá trị nhận `0–200%` (hỗ trợ số lẻ, ví dụ `12.5`); nút **Xóa hết** bỏ toàn bộ tỷ lệ riêng. Danh mục con ưu tiên hơn danh mục cha (món ở danh mục con chưa đặt sẽ kế thừa danh mục cha gần nhất, rồi mới đến tỷ lệ chung).
  - Lưu trong MySQL `app_settings` (key `config`) → `markupByCategory: { "<categoryId>": percent }` qua `PUT /api/admin/settings`; validate 0–200, tối đa 500 danh mục, từ chối mảng/giá trị không phải số (HTTP 400). `/api/config`, `/api/catalog`, `/api/admin/settings` và phản hồi checkout đều trả `markupByCategory`.
- **Tính giá:** backend áp dụng resolver danh mục trong `computeInvoiceTotals`, `inventorySkusFromCatalog` (cột `customerPrice`/`markupPercent` ở trang Tồn kho) và catalog POS; frontend dùng cùng quy tắc trong `calcTotals` + `resolveMarkupPercent` để hiển thị giá thẻ món, hộp chọn phân loại/món thêm, giỏ hàng và hộp Thanh toán khớp từng đồng với hóa đơn server. Mỗi dòng hóa đơn/món thêm lưu `markupPercent` riêng; hóa đơn cũ in lại vẫn dùng giá đã lưu.
- **Chiết khấu tay:** `scaleDiscount` bật → nếu mọi dòng cùng tỷ lệ thì giữ đúng công thức cũ; nếu các dòng khác tỷ lệ theo danh mục thì phần giảm của khách nhân theo hệ số bình quân (`customerGoods / baseTotal`) để bảo toàn tỷ lệ chia đối tác.
- **Đổi cấu hình tức thì:** quầy thu ngân tự gọi `/api/config` mỗi 12 giây để nhận `markupByCategory` mới và tính lại giá giỏ đang mở (khi chưa bấm thanh toán); không cần tải lại trang.
- **Kiểm thử bản 2.0 (backend tạm + MySQL test `bm_pos_ui`/`bm_pos_test` + mock KiotViet, không đụng dữ liệu thật):**
  - `test-category-markup.mjs` **19/19 pass**: cấu hình `{10:20,11:15,12:0}` — món Cà phê (con 11) +15%, Trà (con 12) +0%, món ở cha 10 +20%, món danh mục 13 không đặt dùng chung +10%; món thêm theo danh mục riêng (20%/0%); bỏ qua `basePrice`/`categoryId` giả từ client; đối chiếu tổng gốc/khách/chiết khấu bình quân/đối tác khớp **frontend `calcTotals`** từng đồng; validate 400 với -1/201/mảng/`abc`; xoá hết override quay về tỷ lệ chung; **Quản lý đẩy hóa đơn KiotViet thủ công trả 200**, lần 2 trả 409, audit ghi `role: "manager"`, vẫn bị 403 với PUT settings/Tồn kho/Khôi phục.
  - `scenario-r8-ui.mjs` **13/13 pass** trên UI thật: Admin đổi Bánh thành 12.5% → lưu → reload còn nguyên → xoá về trống; thẻ món POS hiện đúng `28.750đ / 30.000đ / 24.000đ / 16.500đ`; modal món thêm hiện `6.000đ / 4.000đ`, tổng `42.750đ`; giỏ 3 món `89.250đ`; hộp thanh toán nhập chiết khấu 5.000đ → `Khách cần trả 83.873đ` (`Khách được giảm 5.377đ`), hóa đơn lưu đúng `base 83.000 / goods 89.250 / discount 5.377 / total 83.873 / partner 5.873` với `markupPercent` từng dòng `[15, 0, 10]`; đăng nhập **Quản lý** thấy nút tia sét + **Đẩy KiotViet ngay**, bấm đẩy gọi mock KiotViet 1 lần và dòng hóa đơn chuyển sang `KV-UI-1`; Quản lý vẫn không thấy nút Máy in/Mẫu in.
  - `scenario-r8-customer.mjs`: đo thẻ QR mới ở 4 kích thước — 1024×600: ảnh QR **212×212px** (trước 128px), thẻ 310×444px không thanh cuộn; 1280×720: **260×260px**, thẻ 340×517px; 853×475: **180×180px** (trước 106px), thẻ vừa khít không cuộn; 720×1280 dọc: **264×264px** — không tràn ngang, đủ thông tin ngân hàng/STK/chủ TK/nội dung CK. Trạng thái màn hình khách thật được khôi phục sau khi đo.
  - Hồi quy: `test-eod-sync.mjs` **28/28**, `test-deferred-sync.mjs` **17/17** (giữ nguyên giá trị hóa đơn khi không có override danh mục).

### 4.18. Tài khoản trong MySQL, quản lý người dùng & nhân viên ca (bản 2.1)

- **Tài khoản lưu trong MySQL (`app_users`)**, không còn lưu `adminPassword`/`managerPassword` trong `backend/config.json`:
  - Cột: `id`, `username` (duy nhất, chữ thường không dấu 3–40 ký tự), `display_name` (tên nhân viên hiển thị), `password_hash` (băm `scrypt$salt$hash`, không bao giờ trả ra API), `role` (`admin` = Quản trị viên, `manager` = Quản lý, `staff` = Nhân viên ca), `is_active`, `note` (ca làm việc/ghi chú), `last_login_at`, `password_changed_at`, `created_at`, `updated_at`.
  - Lần chạy đầu: seed `admin` / `manager` từ `adminPassword` / `managerPassword` cũ trong `config.json` (không có thì dùng mặc định `baominh@2026` / `quanly@2026`), hiển thị lần lượt là **Quản trị viên** / **Quản lý**.
  - Đăng nhập `/api/admin/login` nhận `{ username, password }`; nhập đúng tài khoản + mật khẩu (kể cả nhân viên ca). Bỏ trống `username` vẫn tương thích cũ: hệ thống dò lần lượt admin → manager → staff khớp mật khẩu.
  - Token ký HMAC-SHA256 bằng `auth_secret` sinh ngẫu nhiên lưu trong `app_settings`, payload `{ sub, role, username, ver, exp, nonce }`; `ver` là hash mật khẩu nên **đổi/đặt lại mật khẩu hoặc khóa/xóa tài khoản sẽ vô hiệu hóa ngay token cũ**. Mật khẩu sai quá 8 lần/IP bị khóa tạm 15 phút.
- **Quản trị → Người dùng (`/admin/users`, chỉ admin):**
  - Thẻ **Người dùng** trên header Admin (chỉ hiện với admin); trang liệt kê tài khoản kèm thống kê (tổng, quản trị, quản lý, nhân viên ca), tìm kiếm, lọc theo vai trò/trạng thái.
  - Nút **Thêm nhân viên** mở hộp thoại: Tên nhân viên (hiển thị), Tên đăng nhập, Vai trò (Nhân viên ca / Quản lý / Quản trị viên), Mật khẩu (tối thiểu 6 ký tự), Ghi chú / ca làm việc, trạng thái Đang hoạt động. Sửa tài khoản có thể đổi tên hiển thị, vai trò, ghi chú, đặt lại mật khẩu hoặc khóa/mở khóa; Xóa tài khoản khỏi DB.
  - **Bảo vệ:** không cho tự khóa, tự hạ quyền hoặc tự xóa tài khoản đang đăng nhập; không cho phép mất quản trị viên đang hoạt động cuối cùng; trùng tên đăng nhập trả 409; dữ liệu không hợp lệ trả 400.
  - Audit ghi `user.create`, `user.update`, `user.password`, `user.delete`, `users.migrate` (kèm người thực hiện); cập nhật `last_login_at` mỗi lần đăng nhập.
- **Đăng nhập ca tại quầy thu ngân (`/`):**
  - POS bắt buộc đăng nhập ca bằng tên đăng nhập + mật khẩu (màn hình xanh có logo, ô Tên đăng nhập/Mật khẩu, nút hiện mật khẩu, link **Báo cáo cuối ngày** công khai). Mặc định bật **Ghi nhớ đăng nhập trên thiết bị này**: token lưu `localStorage` (30 ngày) nên thoát/mở lại app vẫn vào thẳng quầy, không phải đăng nhập lại; bỏ chọn thì chỉ lưu `sessionStorage` (8 giờ, đóng app là thoát). Mở lại app tự kiểm tra `/api/admin/me`; token hết hạn/bị thu hồi thì quay về màn hình đăng nhập ca.
  - Header quầy hiển thị chip tên nhân viên; menu góc phải hiển thị `Nhân viên: <display_name>`, `Tài khoản: @<username> · <vai trò>`.
  - **Quản trị viên / Quản lý** thấy đủ 5 mục menu (Báo cáo cuối ngày · Thiết lập chung · Thiết lập máy in · Quản trị · Đăng xuất); **Nhân viên ca** chỉ thấy **Báo cáo cuối ngày · Đăng xuất** (vẫn có tiện ích Tải lại dữ liệu / In lại 3 liên).
  - Đăng xuất xóa token (cả `localStorage` lẫn `sessionStorage`), về màn hình đăng nhập ca; nhân viên ca bị chặn khi vào `/admin*` (chuyển hướng về `/`), nhưng vẫn mở được `/admin/end-of-day` công khai.
  - Hóa đơn, phiếu bếp và phiếu in dùng `cashierName = display_name` của nhân viên đang trực; báo cáo cuối ngày ghi `Người lập` theo tên nhân viên (`generatedBy`) khi có token hợp lệ (không token: _Nhân viên_).
- **Thiết lập chung → mật khẩu quản lý:** vẫn giữ ô **Mật khẩu quản lý (@manager)** trong form cấu hình; lưu sẽ cập nhật mật khẩu tài khoản `manager` trong MySQL (token cũ của manager mất hiệu lực), không ghi vào `config.json`; tạo thêm nhân viên/đổi tên/cấp lại mật khẩu làm tại **Người dùng**.
- **Không dùng file JSON lưu dữ liệu:** cấu hình (`config`), bí mật token (`auth_secret`), metadata ảnh màn hình khách (`customer_display_images`), ngân hàng (`bank`) lưu trong `app_settings`; hóa đơn chỉ lưu MySQL (bỏ ghi `invoices.json`, `invoices.csv`, `inventory.json` trong vận hành); `config.json` được ghi `{}` sau lần di trú. Chỉ còn file nhị phân ảnh màn hình khách trong `backend/data/customer-display/` và `backend/data/admin-audit.log`.
- **Kiểm thử bản 2.1:** xem mục 10.1 (_Thay đổi bản 2.1_) — backend tài khoản/quyền/config DB **30/30 pass**, E2E UI tài khoản + nhân viên ca + menu + hóa đơn + EOD **18/18 pass**, hồi quy category markup **19/19**, E2E KiotViet/UI **13/13**, EOD/ảnh khách **28/28**, deferred sync **17/17**; đã di trú thật trên MySQL `bm_pos` (giữ nguyên cấu hình KiotViet/VietQR/32 khóa mẫu in, 5 ảnh chờ + 3 ảnh đơn, 4 hóa đơn thật).

### 4.14. Tăng tốc phản hồi in K80

- **Chụp một lần cho cả 3 liên:** khi in hóa đơn có cắt giấy (mặc định), thay vì gọi `html2canvas` 3 lần, app tạo một host ẩn 72mm chứa 3 bản sao liên (mỗi liên đã có padding lề), chụp **một lần** ở 576 chấm rồi cắt canvas theo toạ độ/chiều cao từng liên, chuyển từng phần sang raster 1-bit và ghép 3 job ESC/POS (`ESC @ … ESC d 3 GS V 0`). Nhờ đó giảm mạnh thời gian dựng ảnh trước khi gửi lệnh in; không làm thay đổi nội dung/lề từng liên.
- **Các tối ưu khác:** chỉ chờ `document.fonts.ready` một lần cho mỗi phiên (tối đa 650ms, tránh bị chặn bởi font mạng), cache ảnh mạng/QR thành data URL giữa các lần in, giảm thời gian chờ trước khi gọi in từ 260ms xuống 30ms trên APK (120ms trên web) trong cả quầy thu ngân và trang quản trị.
- **Đo hiệu năng (Chrome headless + plugin `ThermalPrinter` giả lập):** in lại 3 liên khoảng **0,48–0,72 giây**, báo cáo cuối ngày 1 liên khoảng **0,22 giây**; tổng dữ liệu 3 liên ~260KB base64. Thời gian thực tế trên máy POS còn phụ thuộc tốc độ kết nối USB/Bluetooth, quyền USB và tốc độ cơ khí máy in (phần in ra giấy không do app quyết định).

---

## 5. Phím tắt & thao tác nhanh

| Phím                     | Chức năng                                                                    |
| ------------------------ | ---------------------------------------------------------------------------- |
| `F3`                     | Focus ô tìm bàn / thẻ khi đang chọn bàn, hoặc ô tìm món khi đang mở thực đơn |
| `F4`                     | Focus ô tìm món trong đơn hiện tại                                           |
| `Enter` trong ô tìm kiếm | Thêm món đầu tiên trong kết quả vào giỏ                                      |
| `F9`                     | Mở hộp thoại thanh toán (in 3 liên sau khi xác nhận)                         |
| `F10`                    | **Báo bếp** — in ngay phiếu bếp K80 cho các món trong đơn hiện tại           |

Giao diện quầy thu ngân dùng tông xanh – trắng theo phong cách KiotViet FNB (thanh tab navy, ô tìm kiếm dạng viên thuốc, hai khung trắng trên nền xanh, thanh tổng tiền + hai nút **Báo bếp (F10)** viền xanh nền trắng / **Thanh toán (F9)** xanh đặc, footer navy). Trang **Thực đơn** có bộ lọc 2 tầng (tab nhóm chữ in hoa + pill danh mục con viền mảnh), thẻ món vuông có ảnh/icon đĩa, pill giá nổi, dòng cam “X hàng hóa”, thẻ đang có trong đơn chuyển nền xanh nhạt, chân khung **Hướng dẫn** + phân trang 28 món/trang; tên bàn/thẻ và nút đổi bàn nằm trên thanh navy bên phải. Hộp **chọn món/món thêm** và **Thanh toán** cũng theo bố cục KiotViet FNB: hộp thanh toán là sheet trượt từ cạnh phải, cột trái là bảng đơn (tiêu đề `Thanh toán #<bàn> · <loại đơn>`, giờ mở đơn, `Khách lẻ` + `Thanh toán từng phần`, bảng món có nhóm hàng `ĐỒ UỐNG | SL | ĐƠN GIÁ | THÀNH TIỀN`, chân bảng `Tổng tiền hàng` kèm badge số món); cột phải **Chi tiết giao dịch** có các dòng `Tổng tiền hàng`, `Giảm giá` (nhập trực tiếp), `Mã khuyến mại` (nhập trực tiếp, hiện nút Áp dụng khi có chữ), `Khách cần trả`, `Khách thanh toán (F8)`, khung phương thức dạng radio ngang `Tiền mặt | Chuyển khoản | Thẻ | Ví`; riêng **Tiền mặt** mặc định thu đúng số tiền cần trả — chỉ hiển thị _Khách đưa (mặc định)_ và _Tiền thối 0đ_, không cần nhập tiền khách đưa (bản 1.7), cùng nút **Thanh toán** full-width. Toàn bộ phần ghi đè giao diện nằm trong `frontend/src/kiotviet-theme.css`, được nạp sau `index.css` trong `frontend/src/main.jsx`; riêng APK Android có thêm `frontend/src/native.css` (chỉ áp dụng khi `<html>` có class `is-native`) để giữ bố cục 2 cột/header gọn trên màn hình nhỏ; các luồng chọn bàn, chọn món, món thêm, thanh toán và in ấn giữ nguyên. Số tiền trên màn hình giữ định dạng `27.500đ` cho thống nhất với hóa đơn.

Luồng bán hàng: **chọn bàn/thẻ → chọn món (phân loại/món thêm) → thanh toán → in 3 liên → tự quay về sơ đồ bàn**.

Bấm vào thẻ món để thêm; nếu món có phân loại hoặc món thêm, hộp thoại chọn mở ra trước. Bấm vào dòng món trong giỏ để sửa món thêm, ghi chú, số lượng hoặc xóa. Nút `+/−` để đổi số lượng; nút thùng rác (khi SL = 1) để xoá món.

---

## 6. API backend

| Method     | Endpoint                                              | Mô tả                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET        | `/api/health`                                         | Kiểm tra hoạt động                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| GET        | `/api/config`                                         | Cấu hình công khai cho quầy (markup, scaleDiscount, receipt, bank/VietQR)                                                                                                                                                                                                                                                                                                                                                                            |
| GET        | `/api/vietqr-image?url=...`                           | Proxy tải ảnh VietQR (chỉ chấp nhận `https://img.vietqr.io/...`) để in nhiệt trên APK không vướng CORS                                                                                                                                                                                                                                                                                                                                               |
| GET        | `/api/catalog`                                        | Nhóm hàng + món đã gộp phân loại (KiotViet hoặc demo), kèm `inventory` (`tracked`, `stockQty`, `minStock`) trên từng phân loại/món thêm                                                                                                                                                                                                                                                                                                              |
| GET        | `/api/tables`                                         | Danh sách bàn/thẻ đang dùng                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GET        | `/api/customer-display/state`                         | Trạng thái màn hình khách (món đang chọn / QR / cảm ơn; `Cache-Control: no-store`) + `images: { waiting: [...], order: [...] }` (tối đa 9 ảnh mỗi nhóm)                                                                                                                                                                                                                                                                                              |
| POST       | `/api/customer-display/state`                         | Màn thu ngân đẩy trạng thái sang màn hình khách (làm sạch dữ liệu, giới hạn 80 món; không chứa giá gốc/đối tác)                                                                                                                                                                                                                                                                                                                                      |
| GET        | `/api/customer-display/image/:kind/:id`               | Tải ảnh màn hình khách (`kind`: `waiting` / `order`), cache 1 giờ                                                                                                                                                                                                                                                                                                                                                                                    |
| GET        | `/api/admin/customer-display`                         | Danh sách ảnh màn hình khách (`waiting`, `order`) — chỉ admin                                                                                                                                                                                                                                                                                                                                                                                        |
| POST       | `/api/admin/customer-display/:kind/images`            | Tải ảnh mới (raw body PNG/JPG/WEBP/GIF ≤ 8MB, tối đa 9 ảnh/nhóm; 409 khi đủ, 415 khi không phải ảnh) — chỉ admin                                                                                                                                                                                                                                                                                                                                     |
| DELETE     | `/api/admin/customer-display/:kind/images/:id`        | Xóa ảnh khỏi nhóm — chỉ admin                                                                                                                                                                                                                                                                                                                                                                                                                        |
| GET        | `/api/promo/validate?code=...&amount=...`             | Kiểm tra mã khuyến mãi và trả mức giảm                                                                                                                                                                                                                                                                                                                                                                                                               |
| POST       | `/api/orders/checkout`                                | Tính giá, áp mã, gắn bàn/thẻ, kiểm tra/trừ tồn kho (409 `OUT_OF_STOCK` nếu thiếu), lưu hóa đơn nội bộ `pending` (không gọi KiotViet ngay; hẹn tự đẩy sau 2 giờ) vào MySQL (không ghi JSON/CSV). `paymentMethod` chỉ nhận `cash` hoặc `transfer` (card/wallet trả 400); mã hóa đơn nội bộ ngắn dạng `BM0001` tăng dần (sau khi đồng bộ KiotViet thành `<mã KiotViet>-BM0001`) |
| GET        | `/api/orders/:id`                                     | Lấy lại một hóa đơn                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| POST       | `/api/admin/login`                                    | Đăng nhập `{ username, password, remember? }` (bỏ trống `username` vẫn dò admin → manager → staff theo mật khẩu), trả Bearer token kèm `role` (`admin` / `manager` / `staff`), `roleLabel`, `user` (`id`, `username`, `displayName`, `role`, …), `expiresInMs`, `remember`. `remember: true` → token 30 ngày (lưu `localStorage`); không chọn → 8 giờ (`sessionStorage`)                                                                             |
| POST       | `/api/admin/logout`                                   | Đăng xuất                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GET        | `/api/admin/me`                                       | Kiểm tra phiên (trả `user` gồm `permissions` hiệu lực + `permissionOverrides` + vai trò)                                                                                                                                                                                                                                                                                                                                                             |
| GET        | `/api/admin/permissions`                              | **Chỉ admin**: danh sách chức năng (`permissions`), quyền mặc định theo vai trò (`roleDefaults`) và danh sách tài khoản kèm quyền hiệu lực/ngoại lệ                                                                                                                                                                                                                                                                                                  |
| PUT        | `/api/admin/users/:id/permissions`                    | **Chỉ admin**: cập nhật ngoại lệ quyền của tài khoản `{ overrides: { "<key>": true/false } }` hoặc `{ reset: true }` để về mặc định vai trò; không áp dụng cho tài khoản admin (luôn toàn quyền); audit `user.permissions`                                                                                                                                                                                                                              |
| GET/POST   | `/api/admin/users`                                    | **Quyền `users.manage`**: danh sách / tạo tài khoản (`username`, `displayName`, `password`, `role`: `admin`/`manager`/`staff`, `note`, `isActive`); người không phải admin không tạo/cấp được vai trò admin                                                                                                                                                                                                                                           |
| PUT/DELETE | `/api/admin/users/:id`                                | **Quyền `users.manage`**: sửa (tên hiển thị, vai trò, mật khẩu, ghi chú, khóa/mở) / xóa tài khoản; chặn tự khóa/tự hạ quyền/tự xóa, chặn mất admin active cuối cùng; không phải admin không sửa/xóa được tài khoản admin                                                                                                                                                                                                                           |
| GET/PUT    | `/api/admin/settings`                                 | Đọc / cập nhật markup, markupByCategory, scaleDiscount, thông tin quán, mẫu in (gồm `customHtmlCustomer`/`customHtmlShop`/`customHtmlKitchen`, `customHtml` cũ), KiotViet. GET cần ít nhất một quyền quản trị (không có `settings.manage` chỉ trả thông tin quán + mẫu in + ngân hàng cơ bản, không trả cấu hình giá/KiotViet credential/DB); PUT cần `settings.manage` (đầy đủ) hoặc `settings.operations` (chỉ nhận `shopName`/`shopAddress`/`shopPhone`, gửi trường khác bị 403) hoặc `templates.manage` (chỉ được gửi `{ receipt }`); `managerPassword` cũ vẫn được hỗ trợ khi có `settings.manage` |
| GET        | `/api/admin/reports/end-of-day?date=YYYY-MM-DD`       | Báo cáo cuối ngày — **công khai, không cần đăng nhập** để nhân viên in đối chiếu két. Trả doanh thu, chiết khấu (`discountTotal`, `discountedOrders`), 4 hình thức thanh toán, tiền mặt thu/tiền thối, chia đối tác, `shopName`, `branchName`, `generatedBy` (`Nhân viên` nếu không có token; `displayName` của nhân viên nếu gửi token hợp lệ), số hóa đơn xóa mềm trong ngày (`deletedCount`, `deletedAmount`); bỏ trống `date` = hôm nay (giờ VN) |
| GET        | `/api/admin/months`                                   | Danh sách tháng có dữ liệu                                                                                                                                                                                                                                                                                                                                                                                                                           |
| GET        | `/api/admin/stats?month=YYYY_MM`                      | KPI + `invoices` (đang hiển thị) + `deletedInvoices` (đã xóa mềm) + tháng khả dụng; `stats` có thêm `deletedOrders`, `deletedRevenue`                                                                                                                                                                                                                                                                                                                |
| GET        | `/api/admin/invoices/:id?month=YYYY_MM`               | Chi tiết hóa đơn (tìm cả hóa đơn đã xóa mềm)                                                                                                                                                                                                                                                                                                                                                                                                         |
| POST       | `/api/admin/invoices/:id/kiotviet-sync?month=YYYY_MM` | **Đẩy KiotViet thủ công** (admin **và quản lý**): tạo đơn FNB ngay cho hóa đơn chưa đồng bộ; 409 nếu đã đồng bộ/đang đẩy/đã xóa mềm, 502 kèm `invoice` (trạng thái `error`) nếu FNB lỗi                                                                                                                                                                                                                                                              |
| DELETE     | `/api/admin/invoices/:id?month=YYYY_MM`               | **Xóa mềm**: body tùy chọn `{ reason }`; đánh dấu `deletedAt`/`deletedBy`/`deletedByName`/`deletedByUsername`/`deleteReason`, ẩn khỏi danh sách/KPI/CSV nhưng **vẫn giữ** trong MySQL; hoàn lượt mã KM nếu có; trả `{ ok, softDeleted, kiotvietNote }`                                                                                                                                                                                               |
| PATCH      | `/api/admin/invoices/:id/payment-method?month=YYYY_MM` | Sửa phương thức thanh toán hóa đơn đã thanh toán `{ paymentMethod: "cash"\|"transfer", reason? }`; quyền `invoices.edit_payment`; cập nhật `paymentMethod`, tiền mặt/thối/QR phù hợp, nối `paymentHistory` và ghi audit `invoice.payment-update`; 400 nếu trùng/không hợp lệ, 409 nếu đã xóa mềm |
| POST       | `/api/admin/invoices/:id/restore?month=YYYY_MM`       | **Khôi phục** hóa đơn đã xóa mềm (quyền `invoices.restore`): xóa cờ xóa, tính lại vào doanh thu/CSV, tính lại lượt mã KM; trả `{ ok, restored }`                                                                                                                                                                                                                                                                                                   |
| GET        | `/api/admin/export?month=YYYY_MM`                     | Tải Excel/CSV UTF-8 BOM **lọc theo tháng, gồm cả hóa đơn đã hủy**; cột `Trạng thái` (Đang tính doanh thu / Đã hủy), `Thời gian hủy`, `Người hủy`, `Lý do hủy` |
| DELETE     | `/api/admin/invoices/:id/purge?month=YYYY_MM`         | **Chỉ admin**: xóa vĩnh viễn hóa đơn đã hủy (xóa mềm); 409 nếu hóa đơn chưa hủy hoặc đã khôi phục, 404 nếu không tồn tại; ghi audit `invoice.purge` |
| GET        | `/api/admin/database`                                 | Trạng thái kết nối MySQL                                                                                                                                                                                                                                                                                                                                                                                                                             |
| GET        | `/api/admin/inventory`                                | Danh sách tồn kho theo SKU + `summary` (chỉ admin)                                                                                                                                                                                                                                                                                                                                                                                                   |
| PUT        | `/api/admin/inventory/:productId`                     | Bật theo dõi/đặt `stockQty`, `minStock` (số nguyên 0–1.000.000) hoặc tắt theo dõi (chỉ admin)                                                                                                                                                                                                                                                                                                                                                        |
| DELETE     | `/api/admin/inventory/:productId`                     | Ngừng theo dõi tồn kho SKU (xóa dòng `product_inventory`, SKU trở lại không giới hạn; chỉ admin)                                                                                                                                                                                                                                                                                                                                                     |
| GET/POST   | `/api/admin/tables`                                   | Danh sách / thêm bàn-thẻ                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PUT/DELETE | `/api/admin/tables/:id`                               | Sửa / xóa bàn-thẻ                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET        | `/api/admin/menu-visibility`                          | Danh sách nhóm/danh mục con KiotViet kèm số món, chế độ hiện tại và số món đang hiển thị (chỉ admin)                                                                                                                                                                                                                                                                                                                                                 |
| PUT        | `/api/admin/menu-visibility`                          | Lưu chế độ hiển thị món: body `{ mode: "all"                                                                                                                                                                                                                                                                                                                                                                                                         | "selected", visibleCategoryIds: ["..."] }`; `selected`phải có ít nhất 1 ID; tăng`menuRevision` (chỉ admin) |
| GET/POST   | `/api/admin/promos`                                   | Danh sách / tạo mã khuyến mãi                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PUT/DELETE | `/api/admin/promos/:id`                               | Sửa / xóa mã khuyến mãi                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GET/PUT    | `/api/admin/bank`                                     | Đọc / lưu cấu hình ngân hàng VietQR                                                                                                                                                                                                                                                                                                                                                                                                                  |
| GET        | `/api/admin/kiotviet/status`                          | Trạng thái token/catalog KiotViet                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET        | `/api/admin/kiotviet/branches`                        | Danh sách chi nhánh FNB + chi nhánh đang chọn                                                                                                                                                                                                                                                                                                                                                                                                        |
| POST       | `/api/admin/kiotviet/test`                            | Kiểm tra token + đọc thử danh mục                                                                                                                                                                                                                                                                                                                                                                                                                    |
| POST       | `/api/admin/kiotviet/sync`                            | Đồng bộ lại catalog                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Các endpoint `/api/admin/*` yêu cầu header `Authorization: Bearer <token>` (mọi tài khoản đang hoạt động) và trả 401 nếu thiếu/sai/hết hạn/tài khoản bị khóa hoặc đổi mật khẩu — **trừ** `login` và `GET /api/admin/reports/end-of-day` (báo cáo cuối ngày công khai cho nhân viên in đối chiếu két; nếu có token hợp lệ vẫn ghi nhận đúng tên nhân viên).

Phân quyền theo vai trò trong token (`admin` / `manager` / `staff`):

| Nhóm endpoint                                                                | Admin (Quản trị viên) | Quản lý                                            | Nhân viên ca (`staff`)                    |
| ---------------------------------------------------------------------------- | --------------------- | -------------------------------------------------- | ----------------------------------------- |
| `me`, `logout`                                                               | ✅                    | ✅                                                 | ✅                                        |
| `reports/end-of-day` (không token, phục vụ nhân viên in đối chiếu két)       | ✅ công khai          | ✅ công khai                                       | ✅ công khai (có token ghi tên nhân viên) |
| `months`, `stats`, `invoices` (xem), `export`                                | ✅                    | ✅                                                 | ❌ 403                                    |
| `DELETE /api/admin/invoices/:id` (xóa mềm)                                   | ✅                    | ✅                                                 | ❌ 403                                    |
| `POST /api/admin/invoices/:id/kiotviet-sync` (đẩy KiotViet thủ công)         | ✅                    | ✅                                                 | ❌ 403                                    |
| `POST /api/admin/invoices/:id/restore` (khôi phục)                           | ✅                    | ❌ 403                                             | ❌ 403                                    |
| `GET/PUT /api/admin/settings` (đổi mẫu in/mẫu HTML, cấu hình)                | ✅ (đầy đủ)           | Chỉ GET, không có credentials KiotViet; PUT ❌ 403 | ❌ 403                                    |
| `GET/POST/PUT/DELETE /api/admin/users...` (quản lý người dùng)               | ✅                    | ❌ 403                                             | ❌ 403                                    |
| `inventory` (`GET`, `PUT`, `DELETE /api/admin/inventory...`)                 | ✅                    | ❌ 403                                             | ❌ 403                                    |
| `customer-display` admin (`GET`, `POST .../images`, `DELETE .../images/:id`) | ✅                    | ❌ 403                                             | ❌ 403                                    |
| `tables`, `promos`, `menu-visibility`, `bank`, `database`, `kiotviet/*`      | ✅                    | ❌ 403                                             | ❌ 403                                    |

---

## 7. Dữ liệu & sao lưu

### 7.1. MySQL (nguồn dữ liệu chính)

Cấu hình qua `backend/.env`:

```env
DATABASE_URL="mysql://root@localhost:3306/bm_pos"
```

Các bảng được tạo tự động:

| Bảng                | Nội dung                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invoices`          | Hóa đơn: mã ngắn `BM0001` tăng dần (ghép `<mã KiotViet>-BM0001` sau đồng bộ KiotViet; giữ `localCode` gốc), tháng, bàn/thẻ, hình thức thanh toán (`cash`/`transfer`), mã KM, các cột tổng hợp, **payload JSON đầy đủ** (gồm `paymentHistory` sau khi sửa thanh toán) và cờ xóa mềm (`deleted_at`, `deleted_by`, `delete_reason`; cột được tự thêm khi khởi động nếu DB cũ chưa có) |
| `invoice_counters`  | Bộ đếm số thứ tự hóa đơn (`name`, `value`) — cấp số `BM0001`, `BM0002`… liên tục, an toàn khi nhiều giao dịch đồng thời |
| `dining_tables`     | Bàn/thẻ: tên, mã, loại (table/takeaway/delivery), thứ tự, trạng thái                                                                                                                                              |
| `promo_codes`       | Mã khuyến mãi, kiểu giảm, giá trị, đơn tối thiểu, giảm tối đa, lượt dùng, thời gian                                                                                                                               |
| `product_inventory` | Tồn kho theo SKU (`product_id` khóa chính, mã/tên/đơn vị, `stock_qty`, `min_stock`, `track_stock`, `updated_by`, `updated_at`); không có dòng = chưa theo dõi                                                     |
| `app_settings`      | Cấu hình dạng JSON theo key: `config` (toàn bộ cấu hình quán/markup/KiotViet/mẫu in), `bank` (ngân hàng VietQR), `auth_secret` (khóa ký token), `customer_display_images` (metadata ảnh màn hình khách)           |
| `app_users`         | Tài khoản đăng nhập: `username` duy nhất, `display_name`, `password_hash` (`scrypt`), `role` (`admin`/`manager`/`staff`), `is_active`, `note`, `permissions` (JSON ngoại lệ quyền theo tài khoản), `last_login_at`, `password_changed_at`, thời gian tạo/cập nhật     |

**Không còn ghi file JSON nghiệp vụ** (từ bản 2.1):

- Hóa đơn chỉ lưu trong MySQL; không ghi `backend/data/YYYY_MM/invoices.json`, `invoices.csv` hay `backend/data/inventory.json` khi bán/xóa/khôi phục. File JSON/CSV cũ trong `backend/data/` (nếu có) chỉ được đọc một lần để di trú sang MySQL rồi thôi.
- Cấu hình chuyển vào `app_settings.config`; `backend/config.json` được ghi `{}` sau lần di trú đầu và không còn được đọc/ghi (không còn `adminPassword`/`managerPassword`).
- Metadata ảnh màn hình khách lưu trong `app_settings.customer_display_images`; **file ảnh** vẫn nằm trong `backend/data/customer-display/` (dịch vụ phục vụ ảnh từ đĩa). `images.json` cũ được di trú một lần rồi không ghi nữa.
- `backend/data/admin-audit.log` — nhật ký thao tác quản trị dạng JSONL (mỗi dòng một sự kiện): đăng nhập theo tài khoản/vai trò, tạo/sửa/đặt lại mật khẩu/xóa người dùng, xóa mềm/khôi phục hóa đơn (mã, ID, lý do, người thực hiện), cập nhật cấu hình/đổi mật khẩu, cập nhật/ngừng theo dõi tồn kho, kèm thời gian, IP và user-agent để đối soát.

Sao lưu: `mysqldump bm_pos > bm_pos.sql` (gồm hóa đơn, bàn, cấu hình, tài khoản, metadata ảnh) + copy thư mục `backend/data/customer-display/` (file ảnh) và `backend/data/admin-audit.log`. Nên sao lưu cuối ngày và trước khi nâng cấp.

### 7.2. Trang quản trị

Trang Admin có bộ lọc tháng, tự làm rõ mỗi **15 giây**, 4 thẻ KPI (số đơn, doanh thu gốc, tổng thu khách, tiền chia đối tác), bảng chi tiết từng hóa đơn (mở rộng để xem từng món), nút **Xuất Excel (CSV)** và **In lại 3 liên**.

Mỗi dòng hóa đơn có nút **Xóa mềm** (biểu tượng thùng rác đỏ; cũng có trong phần chi tiết mở rộng với nhãn **Xóa mềm hóa đơn**). Bấm vào sẽ mở hộp thoại xác nhận riêng: hiển thị mã hóa đơn (hoặc danh sách mã khi xóa nhiều), tổng tiền khách đã trả, giải thích rõ hậu quả, ô nhập **Lý do xóa mềm** (không bắt buộc, tối đa 255 ký tự, lưu để đối soát) và cảnh báo nếu hóa đơn có nguồn KiotViet FNB hoặc có dùng mã khuyến mãi. Khi xác nhận:

- Hóa đơn bị **ẩn khỏi** danh sách đang hoạt động, KPI, báo cáo tháng và file CSV xuất ra → doanh thu giảm tương ứng.
- Bản ghi **không bị xóa khỏi MySQL**: được đánh dấu `deletedAt`, `deletedBy` (`admin`/`manager`), `deletedByName`/`deletedByUsername` (tên nhân viên thực hiện), `deleteReason` và vẫn xem lại được ở khu **Hóa đơn đã hủy** (xóa mềm) bên dưới bảng để đối soát gian lận.
- Lượt dùng mã khuyến mãi của hóa đơn (nếu có) được hoàn lại 1.
- Với hóa đơn có nguồn KiotViet FNB, POS chỉ xóa mềm bản ghi nội bộ và **không tự hủy đơn trên KiotViet FNB** (API FNB không có endpoint hủy/xóa); hộp thoại sẽ nhắc hủy thủ công trên FNB nếu cần.

Khu **Hóa đơn đã hủy** (xóa mềm) chỉ hiện khi tháng đang xem có hóa đơn bị xóa mềm: hiển thị mã, khách hàng, số tiền, thời gian tạo, thời gian xóa mềm, người xóa (tên nhân viên + vai trò), lý do và **Tổng giá trị hủy**. **Chỉ admin** thấy nút **Khôi phục** (khôi phục đưa hóa đơn trở lại danh sách, doanh thu, CSV và tính lại lượt mã KM) và nút **Xóa vĩnh viễn** (xóa hẳn hóa đơn đã hủy khỏi MySQL, không thể khôi phục, có xác nhận và ghi audit `invoice.purge`); tài khoản quản lý chỉ xem được với nhãn “Đã khóa”, API purge trả 403 cho mọi tài khoản không phải admin. Nút **Xuất Excel** trên trang Hóa đơn xuất CSV tháng đang chọn, gồm cả đơn đã hủy (có cột Trạng thái / Thời gian hủy / Người hủy / Lý do hủy). Ở trang **Tổng quan**, nút xóa mềm dùng hộp thoại `confirm` của trình duyệt và dòng mô tả KPI có thêm số đơn/giá trị đã xóa mềm nếu có.

Trên thanh tiêu đề Admin có các thẻ **Tổng quan**, **Hóa đơn**, **Tồn kho**, **Màn hình khách**, **Người dùng** (chỉ admin) và **Báo cáo cuối ngày** (các thẻ **Tồn kho**, **Màn hình khách**, **Người dùng** chỉ hiển thị và chỉ truy cập được bằng tài khoản admin; quản lý bị chuyển hướng về `/admin/invoices`; nhân viên ca bị chuyển về quầy `/`; **Báo cáo cuối ngày** dùng được cho mọi người, kể cả không đăng nhập). Header hiển thị pill tên nhân viên (kèm `@username · vai trò` khi rê chuột); nút Đăng xuất về màn hình đăng nhập. Header tự xuống 2 hàng khi không đủ chỗ (web ≤ 1420px; APK có thêm nút **Máy in** nên xuống 2 hàng tới 1680px), không tràn ngang. Thẻ **Hóa đơn** mở trang Quản lý hóa đơn riêng (`/admin/invoices`, giao diện theo phong cách KiotViet FNB):

- Thanh tìm kiếm **Theo mã hóa đơn** (tìm cả mã KiotViet, tên bàn/khách và tên món), nút **Nhận gói món** (về quầy thu ngân), **Xuất file** CSV tháng, làm mới và mở nhanh mẫu in (chỉ admin).
- Cột lọc bên trái: chi nhánh, thời gian (chọn tháng có dữ liệu), phương thức thanh toán (tiền mặt / chuyển khoản / thẻ / ví điện tử), nguồn hóa đơn (KiotViet FNB / Nội bộ) kèm số lượng; nút **Xóa bộ lọc**.
- Bảng rộng kiểu KiotViet: chọn từng dòng hoặc chọn tất cả, **Tổng tiền hàng / Giảm giá / Tổng sau giảm giá / Khách đã trả** (dòng tổng màu đậm ngay dưới tiêu đề), bấm dòng để mở chi tiết từng món, in lại 3 liên hoặc xóa mềm.
- Chọn nhiều hóa đơn → thanh **Đã chọn N hóa đơn** với nút **Xóa mềm đã chọn** (mở cùng hộp thoại xác nhận kèm ô lý do, tổng tiền và cảnh báo KiotViet FNB).
- Trên màn hình hẹp, cột lọc ẩn vào nút danh sách cạnh ô tìm kiếm.

Thẻ **Tồn kho** (`/admin/inventory`, chỉ admin): ô tìm kiếm theo tên/mã SKU, bộ lọc trạng thái kèm số lượng, 4 thẻ tổng hợp, bảng từng SKU với nút **Theo dõi tồn** (nhập tồn/ngưỡng cảnh báo rồi **Theo dõi**), **Lưu**/**Hủy** khi sửa và **Ngừng** theo dõi; có thông báo toast, trạng thái rỗng/lỗi và tự xử lý khi phiên hết hạn. Chi tiết hành vi xem mục 4.7.

Trang **Thiết lập chung** (`/admin/settings`, mở từ menu góc phải quầy thu ngân hoặc nhập URL): ẩn KPI, bộ lọc tháng và bảng hóa đơn. Tài khoản có `settings.manage` (mặc định admin) thấy form **Cấu hình giá từ xa** (markup chung, **% cộng thêm theo từng danh mục KiotViet**, scaleDiscount, thông tin quán, KiotViet, mật khẩu quản lý `@manager` cập nhật vào MySQL) và khối **Vận hành** (bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị, cơ sở dữ liệu). Tài khoản chỉ có `settings.operations` (mặc định Quản lý) thấy form **Thông tin quán** (tên quán, địa chỉ in bill, hotline) và khối **Vận hành** chỉ gồm bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị — không thấy cấu hình giá, KiotViet hay cơ sở dữ liệu; API cũng chặn 403 nếu cố sửa các phần đó.

Trang **Người dùng** (`/admin/users`, chỉ admin — thẻ **Người dùng** trên header hoặc nhập URL): thống kê số tài khoản theo vai trò, ô tìm kiếm, bộ lọc vai trò/trạng thái, danh sách thẻ tài khoản (avatar chữ cái, tên nhân viên, `@username`, nhãn vai trò, trạng thái hoạt động/đã khóa, ghi chú ca, lần đăng nhập gần nhất, ngày tạo) và nút **Thêm nhân viên** / **Sửa** / **Khóa·Mở khóa** / **Xóa**. Hộp thoại thêm-sửa có Tên nhân viên, Tên đăng nhập, Vai trò (Nhân viên ca / Quản lý / Quản trị viên), Mật khẩu (bắt buộc khi tạo mới; để trống khi sửa nếu không đổi), Ghi chú / ca làm việc và Đang hoạt động; tài khoản đang đăng nhập không tự khóa/tự hạ quyền/tự xóa được và luôn phải còn ít nhất một quản trị viên đang hoạt động. Chi tiết xem mục 4.18.

#### Vai trò Quản lý

Ngoài tài khoản admin, hệ thống có vai trò **Quản lý** dùng chung màn đăng nhập admin nhưng bằng tài khoản riêng trong MySQL (`app_users`: `manager` / `quanly@2026` lần đầu; đổi mật khẩu trong Thiết lập chung hoặc mục Người dùng):

- Sau khi đăng nhập, quản lý được đưa thẳng tới `/admin/invoices` (nếu vào `/admin` sẽ tự chuyển hướng); thanh tiêu đề chỉ có thẻ **Hóa đơn** và **Báo cáo cuối ngày**, hiện pill tên nhân viên + badge vai trò **Quản lý**, ẩn nút **Mẫu in**, nút mở mẫu in nhanh và nút **Máy in** (kể cả trên APK); không mở được Cài đặt máy in.
- Quản lý **được phép**: xem danh sách/chi tiết hóa đơn (gồm cả hóa đơn đã xóa mềm), xem KPI/báo cáo tháng, xuất CSV, in lại 3 liên, **đẩy hóa đơn thủ công lên KiotViet** (nút tia sét trên dòng hóa đơn và nút **Đẩy KiotViet ngay** trong chi tiết — bản 2.0), **xóa mềm** hóa đơn (đơn lẻ hoặc hàng loạt) kèm lý do, xem và **in K80 báo cáo cuối ngày** để đối soát két.
- Quản lý mặc định **không được phép**: khôi phục hóa đơn đã xóa mềm, xem/thiết lập tồn kho, mở trang Màn hình khách/upload ảnh, quản lý người dùng (`/admin/users`), cài đặt/đổi tên máy in, đổi cấu hình giá (markup chung & theo danh mục), mẫu in/mẫu HTML tùy chỉnh, mật khẩu, KiotViet (credentials/chi nhánh/demo), xem cơ sở dữ liệu. Quản lý chỉ cấu hình được **thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị** qua `settings.operations`. Các thao tác ngoài quyền bị chặn ở cả giao diện lẫn API (HTTP 403); admin vẫn có thể cấp thêm `settings.manage` cho tài khoản nếu muốn.
- Tài khoản admin giữ toàn quyền như trước, kể cả **Khôi phục** hóa đơn đã xóa mềm, **Chỉnh sửa mẫu in**, **Màn hình khách**, **Người dùng**, **Báo cáo cuối ngày** và **Cài đặt máy in**.

#### Vai trò Nhân viên ca

- Do admin tạo tại **Quản trị → Người dùng** (tên đăng nhập, tên nhân viên, mật khẩu, ghi chú ca). Nhân viên ca **không vào được** trang quản trị (`/admin*` tự chuyển về quầy `/`), không gọi được API quản lý (403), nhưng **được bán hàng tại quầy** sau khi đăng nhập ca và **mở/in báo cáo cuối ngày** (kể cả không cần đăng nhập).
- Trên quầy: bắt buộc đăng nhập ca; header hiện chip tên nhân viên; menu chỉ còn **Báo cáo cuối ngày** và **Đăng xuất**; hóa đơn và phiếu bếp in `Thu ngân` = tên nhân viên; phiếu in 3 liên hiển thị đúng tên nhân viên; báo cáo cuối ngày ghi `Người lập` = tên nhân viên; hóa đơn bị xóa mềm ghi tên nhân viên thực hiện.

Khu **Vận hành** bổ sung 4 tab:

- **Bàn / Thẻ** — quản lý sơ đồ phục vụ;
- **Khuyến mãi** — tạo/sửa/xóa mã;
- **Ngân hàng · VietQR** — cấu hình tài khoản nhận chuyển khoản;
- **Cơ sở dữ liệu** — trạng thái kết nối MySQL.

---

## 8. Bảo mật & vận hành

- **Tài khoản & mật khẩu lưu trong MySQL (`app_users`)**, băm bằng `scrypt` (muối ngẫu nhiên riêng từng tài khoản), không lưu mật khẩu gốc và không trả `password_hash` ra API. `backend/config.json` đã được ghi `{}` sau lần di trú đầu; **không đặt lại mật khẩu bằng cách sửa file JSON**.
- **Đổi mật khẩu/tài khoản:** đăng nhập admin → **Quản trị → Người dùng** để đổi mật khẩu, đổi tên hiển thị, khóa/mở hoặc xóa tài khoản; đổi mật khẩu tài khoản `manager` nhanh trong **Thiết lập chung** (ô Mật khẩu quản lý `@manager`). Mật khẩu tối thiểu 6 ký tự. Đổi/đặt lại mật khẩu, khóa hoặc xóa tài khoản sẽ **vô hiệu hóa ngay token cũ** của tài khoản đó (token mang `ver` là hash mật khẩu và được kiểm tra lại với DB ở mỗi request).
- **Quên mật khẩu admin:** sửa trực tiếp DB (bảng `app_users` khóa `username = 'admin'`) bằng công cụ quản trị MySQL hoặc khôi phục từ bản sao lưu; không có mật khẩu mặc định nào được ghi trong file cấu hình.
- Không commit file chứa `clientSecret` / bí mật thật lên kho công khai; cấu hình KiotViet, `auth_secret` và tài khoản hiện nằm trong MySQL (`app_settings`, `app_users`) — hạn chế quyền truy cập DB và sao lưu an toàn.
- Khi đưa lên Internet, bắt buộc dùng HTTPS (reverse proxy Nginx/Caddy) và đặt sau VPN/mạng nội bộ nếu có thể.
- Token đăng nhập (admin/quản lý/nhân viên ca) ký HMAC-SHA256 bằng `auth_secret` sinh ngẫu nhiên trong `app_settings`; mặc định hết hạn sau 8 giờ, khi bật **Ghi nhớ đăng nhập** hết hạn sau 30 ngày. Token gắn với tài khoản (`ver` = hash mật khẩu) nên đổi/đặt lại mật khẩu, khóa hoặc xóa tài khoản sẽ vô hiệu hóa token cũ ngay cả khi đang ghi nhớ. Token được lưu `localStorage` (ghi nhớ) hoặc `sessionStorage` (không ghi nhớ); **Đăng xuất** xóa cả hai. Token mang `{ sub, role, username, ver, exp, nonce, remember? }` và được kiểm tra lại ở server (tài khoản còn hoạt động, mật khẩu chưa đổi).
- Sai mật khẩu quá 8 lần / IP sẽ bị tạm khoá 15 phút (áp dụng chung cho mọi tài khoản).
- Đặt `demoMode: false` và kiểm tra kết nối trước giờ mở quán. Theo dõi cột **Nguồn** trong bảng hóa đơn: hóa đơn `Nội bộ` nghĩa là chưa đồng bộ được KiotViet.
- Nếu đổi `clientId` / `clientSecret` / `retailer`, token cũ được xoá tự động; catalog sẽ nạp lại ở lần truy cập kế tiếp.
- Nhật ký `backend/data/admin-audit.log` ghi ai làm gì (tài khoản/vai trò, thời gian, IP, user-agent) cho đăng nhập, người dùng, hóa đơn xóa mềm/khôi phục, cấu hình, tồn kho, ảnh màn hình khách.

---

## 9. Ghi chú kỹ thuật

- Giá được làm tròn về đồng bằng `Math.round` ở từng đơn giá, nên phép cộng trên bill luôn khớp tuyệt đối.
- `markupPercent` nhận giá trị 0–200; `markupByCategory` là object `{ "<categoryId>": percent }` (giá trị 0–200, tối đa 500 danh mục; 0% là hợp lệ, bỏ trống/`null` để dùng % chung); `scaleDiscount` là boolean.
- Quầy thu ngân tự động nhận thay đổi cấu hình trong tối đa 12 giây (polling) và ngay sau lần thanh toán kế tiếp (response trả kèm cấu hình).
- Hóa đơn đã lưu là bất biến về giá; in lại từ Admin luôn tái tạo đúng 3 liên theo snapshot tại thời điểm bán.
- Mẫu in dùng chung: `frontend/src/components/ReceiptPrint.jsx`; cấu hình mẫu lưu trong MySQL `app_settings.config` mục `receipt` (trước đây ở `config.json`, đã tự di trú) và có thể sửa qua **Admin → Mẫu in**.
- Cấu hình, tài khoản, metadata ảnh màn hình khách, ngân hàng và `auth_secret` đều nằm trong MySQL (`app_settings`, `app_users`); bản 2.1 ngừng ghi `invoices.json`, `invoices.csv`, `inventory.json`, `images.json` và ghi `{}` vào `config.json`. Khi MySQL chưa kết nối, server vẫn chạy nhưng không lưu được hóa đơn/đăng nhập; chỉ đọc JSON cũ để di trú khi DB sẵn sàng.
- Băm mật khẩu: `scrypt$<salt hex>$<hash hex>` (khóa 64 byte); token HMAC-SHA256 `base64url(payload).base64url(sig)`, `ver` = 16 ký tự đầu SHA-256 của `password_hash`. Tài khoản admin/manager đầu tiên được seed một lần khi `app_users` rỗng.
- VietQR dùng ảnh động từ `img.vietqr.io`; cần Internet khi hiển thị/in mã QR. Số tiền và nội dung do server sinh từ hóa đơn thật.
- Trong APK, ảnh VietQR có thể được tải qua `GET /api/vietqr-image?url=...` của backend để không phụ thuộc CORS của WebView; backend chỉ chấp nhận đúng tên miền `https://img.vietqr.io`.

---

## 10. Ứng dụng Android (APK) & triển khai online

### 10.1. Bản APK có sẵn

| Tệp                                      | Mục đích                                                                                                                                                                                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release/BaoMinh-POS-v2.1.11-release.apk` | Bản chính thức (không debuggable, ký APK Signature Scheme v2 bằng keystore mới) — dùng để cài cho máy POS, **nhúng sẵn máy chủ `https://pos.challenge.io.vn`**. SHA-256 `0E58C6CDF1B5C5E83752C5A0AD9489DC93FE5EAAC52790A36FE54F5502E18862` |

- Tên ứng dụng: **Bảo Minh POS** · `applicationId`: `vn.baominhlegacy.pos` · phiên bản 2.1.11 (`versionCode 23`)
- APK v2.1.11 gồm: **sửa lỗi mất cuối phiếu in báo cáo cuối ngày** — in web/trình duyệt không còn ngắt trang sau tiêu đề “Hủy đơn” (khổ trang 80×232mm đủ 1 trang, tự đo chiều cao phiếu trước khi in), in nhiệt APK chụp dư + tự cắt đúng lề dưới 20mm nên luôn đủ 2 dòng “Số lượng hóa đơn hủy / Giá trị hủy”; cùng các tính năng v2.1.10 (thống kê đơn hủy, xóa vĩnh viễn đơn hủy chỉ admin, xuất Excel tháng gồm đơn hủy, lề dưới 20mm + 6 dòng đẩy giấy), v2.1.9 (mã hóa đơn ghép KiotViet + BM, phân quyền `settings.operations` cho Quản lý không gồm cấu hình giá/KiotViet, trang Mẫu in riêng `/admin/templates`, toolbar soạn HTML kiểu editor) và nền tảng v2.1.8. Ký cùng keystore mới với v2.1.5–v2.1.10 (cài đè trực tiếp lên các bản này được); bản v2.1.4 và keystore cũ đã được thay thế. **Nếu máy còn bản v2.1.4 hoặc cũ hơn (chữ ký cũ), phải gỡ ứng dụng cũ trước khi cài** — cài đè sẽ báo lỗi chữ ký không khớp (`adb uninstall vn.baominhlegacy.pos` rồi cài lại).
- `minSdkVersion 24` (Android 7.0+) · `targetSdkVersion 36` (Android 16)
- Giao diện web được đóng gói sẵn trong APK (mở app là chạy, không cần tải web); **dữ liệu** (danh mục, bàn, hóa đơn, cấu hình…) lấy từ backend HTTPS online.
- Khóa màn hình ngang (`sensorLandscape`), né vùng tai thỏ / thanh điều hướng bằng `env(safe-area-inset-*)`, bàn phím không đè form (`adjustResize`).
- **Logo & splash screen thương hiệu:** icon ứng dụng Android (adaptive icon API 26+ + legacy PNG vuông/bo góc + icon tròn) và màn hình khởi động (splash dọc/ngang mọi mật độ mdpi→xxxhdpi) dùng **logo Bảo Minh** (`E:\CHALLENGE\Logo Công ty\logo bm.png`, nền xanh `#014A81`); theme splash Android 12+ dùng nền `#014A81` + icon thương hiệu. Web dùng favicon, logo trên trang đăng nhập/quản trị/tiêu đề báo cáo công khai và màn hình kết nối máy chủ (`frontend/public/logo-bm.png`); màn hình khách dùng logo khi có header.
- App chỉ nhận địa chỉ **HTTPS** (`http://` chỉ hợp lệ với `localhost`, `127.0.0.1`, `10.0.2.2`; bản build đặt `allowMixedContent: false` và `usesCleartextTraffic: false`).

**Thay đổi bản 2.1:**

- **Tài khoản/mật khẩu lưu trong MySQL (`app_users`) — không còn trong file JSON:** thêm bảng `app_users` (username duy nhất, tên hiển thị, `password_hash` băm `scrypt`, vai trò `admin`/`manager`/`staff`, khóa/mở, ghi chú ca, lần đăng nhập gần nhất, thời điểm đổi mật khẩu); bỏ `adminPassword`/`managerPassword` khỏi cấu hình. Lần đầu tự seed `admin` / `baominh@2026` và `manager` / `quanly@2026` từ mật khẩu cũ. Token ký HMAC bằng `auth_secret` sinh ngẫu nhiên lưu DB; đổi mật khẩu/khóa/xóa tài khoản làm token cũ mất hiệu lực ngay. Thêm bảo vệ không tự khóa/tự hạ quyền/tự xóa và không để mất admin hoạt động cuối cùng.
- **Quản lý người dùng & nhân viên ca (`/admin/users`):** thêm thẻ **Người dùng** trên Admin (chỉ admin) với thống kê theo vai trò, danh sách tài khoản, tìm kiếm/lọc, hộp thoại **Thêm nhân viên** (tên nhân viên, tên đăng nhập, vai trò Nhân viên ca/Quản lý/Quản trị viên, mật khẩu, ca/ghi chú, trạng thái) và thao tác Sửa / Khóa·Mở khóa / Xóa. API mới `GET/POST /api/admin/users`, `PUT/DELETE /api/admin/users/:id` (audit `user.create/update/password/delete`).
- **Quầy thu ngân bắt buộc đăng nhập ca:** màn hình đăng nhập ca (tên đăng nhập + mật khẩu, link Báo cáo cuối ngày công khai); header hiện chip tên nhân viên; menu hiển thị `Nhân viên: <tên>` + `Tài khoản: @username · vai trò`. Nhân viên ca chỉ thấy **Báo cáo cuối ngày · Đăng xuất**, không vào được `/admin*` (tự chuyển về quầy), nhưng vẫn mở/in báo cáo cuối ngày công khai.
- **Hiển thị tên nhân viên xuyên suốt:** header Admin hiển thị tên nhân viên (kèm username/vai trò khi rê chuột); `cashierName` gửi khi thanh toán/báo bếp lấy từ tên nhân viên và in trên cả 3 liên (khách · quầy · bếp); báo cáo cuối ngày ghi `Người lập` theo tên nhân viên; hóa đơn xóa mềm lưu `deletedByName`/`deletedByUsername` và hiển thị tên người xóa.
- **Ngừng dùng file JSON lưu dữ liệu:** cấu hình chuyển vào MySQL `app_settings.config` (lần đầu di trú từ `config.json`, sau đó ghi `{}` và không đọc/ghi nữa); `auth_secret`, `bank`, metadata ảnh màn hình khách (`customer_display_images`) cũng lưu trong `app_settings`; hóa đơn chỉ lưu MySQL (bỏ ghi `invoices.json`, `invoices.csv`, `inventory.json`); ảnh màn hình khách chỉ giữ file ảnh trong `backend/data/customer-display/`.
- **Sửa lỗi giao diện nhỏ:** sửa màn hình chúc mừng thanh toán bị trắng trang khi hóa đơn ở trạng thái chờ đồng bộ KiotViet (`Chờ KiotViet`); cập nhật nhãn ô mật khẩu quản lý trong Thiết lập chung (cập nhật tài khoản `@manager` trong MySQL); footer quầy hiển thị `Phiên bản v2.1.4`; giao diện đăng nhập ca / Người dùng / menu vừa 853×475 (LDPlayer/tablet) và 1366×900.
- **Kiểm thử bản 2.1:**
  - `test-users-auth.mjs` **30/30** (backend tạm + MySQL test `bm_pos_users_test`): seed admin/manager từ mật khẩu cũ dạng `scrypt`, `config.json` → `{}`, `app_settings` có `config` + `auth_secret`; đăng nhập username+password & chỉ mật khẩu; tạo nhân viên ca, validate trùng/ngắn/sai; phân quyền staff 403 với API quản lý, manager giữ quyền cũ, EOD `generatedBy` theo tên nhân viên; sửa tên/khóa/mở/đặt lại mật khẩu (token cũ mất hiệu lực); chặn tự xóa/tự khóa/tự hạ quyền và mất admin cuối; đổi mật khẩu quản lý qua settings vào DB; lưu cấu hình vào MySQL; checkout lưu `cashierName` và không tạo file JSON nào trong `data/`; khởi động lại server vẫn giữ user/config/`auth_secret` (token cũ vẫn hợp lệ) khi `config.json` rỗng.
  - `scenario-r9-ui.mjs` **18/18** (Chrome headless 1366×900 + backend tạm + dist thật, không đụng dữ liệu thật): UI admin login có tên đăng nhập; trang Người dùng tạo/sửa/khóa-mở khóa nhân viên ca; đổi tên admin cập nhật header ngay; quầy hiện màn hình đăng nhập ca; staff đăng nhập quầy thấy chip tên + menu chỉ 2 mục; thanh toán lưu `cashierName` = tên nhân viên và 3 liên in đúng tên; staff mở EOD công khai `Người lập` = tên nhân viên; staff vào `/admin` bị chuyển về quầy; đăng xuất về màn hình ca; manager đăng nhập vào thẳng Hóa đơn, không có tab Người dùng và bị chuyển hướng khỏi `/admin/users`; admin đăng nhập lại thấy tên đã lưu từ MySQL.
  - `scenario-r9-mobile.mjs` **5/5** (853×475): màn hình đăng nhập ca vừa khít không cuộn trang; menu admin + chip tên nhân viên vừa khung; màn hình đăng nhập admin có nút bấm trong khung; trang Người dùng không tràn ngang; hộp thoại Thêm nhân viên vừa khung, thân cuộn được, footer luôn thấy.
  - Hồi quy sau thay đổi (config.json đã `{}`): `test-category-markup.mjs` **19/19**, `scenario-r8-ui.mjs` **13/13**, `test-eod-sync.mjs` **28/28** (đã sửa kiểm tra metadata ảnh sang MySQL `app_settings.customer_display_images`, xác nhận không tạo `images.json`), `test-deferred-sync.mjs` **17/17**.
  - **Di trú thật trên MySQL `bm_pos`:** `config.json` được ghi `{}`; `app_users` có `admin`/`manager` (mật khẩu cũ `baominh@2026` / `quanly@2026` vẫn đăng nhập được); cấu hình trong `app_settings.config` giữ nguyên KiotViet (chi nhánh 10251633), VietQR Techcombank, 32 khóa mẫu in; metadata ảnh khách 5 ảnh chờ + 3 ảnh đơn đã chuyển vào `app_settings.customer_display_images`; khôi phục đủ 8 file ảnh gốc từ các file đã tải lên Desktop vào `backend/data/customer-display/` (trước đó thư mục `data` bị thiếu, ảnh trả 404) nên các ảnh đều tải được HTTP 200; 4 hóa đơn thật và báo cáo cuối ngày giữ nguyên; đăng nhập admin/manager/manager-bị-chặn-người-dùng và tunnel Cloudflare hoạt động.
  - **Smoke test trên backend thật sau di trú (`smoke-live-v21.mjs`, 6/6):** quầy yêu cầu đăng nhập ca + link EOD công khai; `/admin/end-of-day` render không cần đăng nhập; admin đăng nhập bằng `baominh@2026` thấy tab **Người dùng** (header pill _Quản trị viên_); `/admin/users` liệt kê `@admin` + `@manager` từ MySQL; `/admin/settings` hiển thị nhãn mật khẩu `@manager` mới; đăng nhập ca bằng admin vào quầy thấy chip tên, menu đủ 5 mục, không tràn ngang; không có lỗi console.
  - **APK v2.1.3 (`versionCode 15`, `versionName 2.1.3`):** đã build đủ 3 bản (debug/release/release-test), kiểm tra `package` versionCode 15/versionName 2.1.3, chữ ký v2 hợp lệ (release ký keystore riêng, debug ký debug), icon/splash/logo/QR/plugin màn hình phụ + toàn bộ marker giao diện v2.0 & v2.1 (`cashier-shift-login`, `cashier-user-chip`, `admin-users-page`, `users-modal`, footer `v2.1.3`) có trong gói; bản release chung không chứa URL tunnel, bản release-test chứa đúng URL tunnel hiện tại.
  - **Còn cần kiểm tra trên thiết bị thật:** cài APK v2.1.3 lên máy POS/tablet, đăng nhập ca bằng tài khoản nhân viên thật, tạo nhân viên ca từ Admin → Người dùng trên màn hình cảm ứng, in thử hóa đơn 3 liên K80 (xác nhận tên nhân viên trên phiếu, lề dưới ~10mm trước dao cắt) và báo cáo cuối ngày.

**Cập nhật giao diện 2.1.1 (Impeccable — chỉ UI/CSS, không đổi chức năng/API):**

- **Bỏ AI tells theo báo cáo Impeccable:** xoá nhãn kicker/eyebrow trên đầu các tiêu đề Admin (`Tổng quan kinh doanh`, `Thiết lập chung`, `Quản lý người dùng`, `Báo cáo cuối ngày`, `Quản lý màn hình phụ`, `Bàn thẻ · Khuyến mãi · Món hiển thị`); bỏ viền màu trên đỉnh 4 thẻ KPI và bỏ `border-left` màu ở thẻ thống kê người dùng (phân biệt bằng màu icon/số); làm phẳng các “card lồng card” (`category-markup-list`, `ops-form`, `switch-row`, `kv-details`); bỏ hiệu ứng nhấp nháy vô hạn của chấm `.live-dot` (giữ chấm trạng thái tĩnh).
- **Chữ & tương phản đạt chuẩn:** nâng toàn bộ chữ chức năng trên trang Admin lên tối thiểu 11px (nhãn KPI, mô tả, gợi ý, bộ lọc, badge trạng thái, tiêu đề bảng, mã hóa đơn, chip thanh toán/nguồn, nút “Sửa”, metadata danh mục, ghi chú kết nối…); tăng tương phản các màu xám mờ (`--muted-2` → `#5f6f85`, phụ đề `#475569`, meta danh mục `#526176`), sửa tab vận hành và cuối ngày; cho phép mô tả thẻ KPI xuống dòng thay vì cắt “…”. Giữ nguyên font, bố cục responsive 1366×900 / 853×475 và toàn bộ luồng chức năng.
- **Kiểm tra sau sửa:** audit DOM thực trên `/admin` (Chrome headless 1366×900 + 853×475, backend thật, chỉ đọc) **12/12**: 0 text < 11px, 0 lỗi tương phản, 0 kicker, KPI không viền màu, `.live-dot` không animation, list/ops-form phẳng, không tràn ngang, không lỗi runtime; hồi quy UI tài khoản/nhân viên ca **18/18**, mobile **5/5**, KiotViet/Admin **13/13**; không đụng API/DB hay dữ liệu quán. Đã rebuild & xác minh đủ 3 APK v2.1.1 (versionCode 13, chữ ký v2).

**Lưu đăng nhập trên thiết bị (bản 2.1.5, đã có trong APK v2.1.5):**

- **Ghi nhớ đăng nhập:** màn hình đăng nhập ca (quầy) và đăng nhập quản trị đều có ô **Ghi nhớ đăng nhập trên thiết bị này**, mặc định bật; lưu lựa chọn trong `localStorage` (`bm_login_remember`). Khi bật, token lưu `localStorage` (`bm_admin_token`) và có hạn 30 ngày — thoát/mở lại app hoặc trình duyệt vẫn tự vào quầy/Admin, không bắt đăng nhập lại. Khi tắt, token chỉ lưu `sessionStorage` và hết hạn sau 8 giờ như trước.
- **An toàn phiên:** mở lại app luôn gọi `/api/admin/me` để xác thực; đổi/đặt lại mật khẩu, khóa/xóa tài khoản hoặc token hết hạn vẫn bắt đăng nhập lại; **Đăng xuất** xóa cả `localStorage` lẫn `sessionStorage`; đổi mật khẩu/tên đăng nhập của chính mình giữ nguyên kiểu lưu (local/session).
- **Kiểm thử:** `scenario-remember-login.mjs` **12/12 pass** (backend thật + MySQL test): login thường 8 giờ/không claim `remember`, login `remember: true` 30 ngày/claim `remember`, `/api/admin/me` hợp lệ; UI POS + Admin: checkbox mặc định bật, token vào `localStorage`/không `sessionStorage`, thoát và mở lại Chrome profile vẫn tự vào quầy/Admin đúng vai trò, Đăng xuất xóa sạch cả hai storage, bỏ chọn chỉ lưu `sessionStorage` và mở lại bị bắt đăng nhập (checkbox vẫn tắt). `test-users-auth.mjs` vẫn pass; đã `npm run build` lại `frontend/dist`.

**Build APK 2.1.4 (cài máy POS — trỏ `https://pos.challenge.io.vn`):**

- Build release bằng `build-apk.ps1 -ServerUrl https://pos.challenge.io.vn -Release`; APK nhúng sẵn máy chủ HTTPS `https://pos.challenge.io.vn`, giao diện web mới (Tailwind admin redesign + sửa Impeccable) và footer `Phiên bản v2.1.4`.
- `versionCode 16`, `versionName "2.1.4"`, ký v2 bằng release keystore; đã kiểm tra URL `pos.challenge.io.vn` có trong asset JS và trang `/api/health` của domain trả `200`. SHA-256 `8C9023113D0CFABCB609CAFBC56B32DABBC4C895048EB7BEE3C69107E7045B7A`. (Đã thay thế bởi v2.1.5 — keystore cũ bị lộ không còn dùng.)

**Build APK 2.1.5 (đã thay thế bởi v2.1.6 — cài máy POS, cần gỡ bản cũ trước khi cài do đổi chữ ký):**

- Build release bằng `build-apk.ps1 -ServerUrl https://pos.challenge.io.vn -Release`; APK nhúng sẵn máy chủ HTTPS `https://pos.challenge.io.vn`, giao diện Tailwind mới, **ghi nhớ đăng nhập** và footer `Phiên bản v2.1.5`.
- **Keystore mới:** `frontend/android/bao-minh-pos-release.jks` (RSA 2048, alias `baominh`, mật khẩu ngẫu nhiên 36 ký tự) + `frontend/android/keystore.properties` — **không còn được Git theo dõi và đã nằm trong `.gitignore`**; keystore/mật khẩu cũ đã bị xoá khỏi lịch sử Git (viết lại toàn bộ commit) và không được dùng nữa. Bản sao keystore mới được cất ngoài repo tại `D:\Dev\bmpos-keystore-backup\` (không chia sẻ, không commit).
- `versionCode 17`, `versionName "2.1.5"`, chữ ký v2 hợp lệ với chứng thư mới (`SHA-256: 6a3bff08e066bb26bf9c36435900302151373ce67406078b88fa4022664d8dce`, khác hoàn toàn v2.1.4); đã kiểm tra asset chứa `pos.challenge.io.vn`, `2.1.5`, `bm_login_remember` và `admin-shell`. SHA-256 APK `BE8D1FBA96F99571BA5C80110753B2593DB9A5EECD3F981F1FE8BBB7BBCDE7F9`.
- APK v2.1.5 ghi đè v2.1.4 trong `release/` (đã xoá APK v2.1.4 cũ). Trên máy POS: gỡ ứng dụng cũ rồi cài v2.1.5 (`adb uninstall vn.baominhlegacy.pos` là cách nhanh nếu dùng adb).

**Build APK 2.1.6 (đã thay thế bởi v2.1.7 — sửa admin mở Cài đặt máy in không hỏi lại mật khẩu):**

- **Sửa lỗi:** tài khoản **admin** đang đăng nhập ca (kể cả phiên ghi nhớ/tải lại trang) chọn **Menu → Thiết lập máy in** sẽ mở thẳng Cài đặt máy in, không bắt nhập lại mật khẩu; tài khoản Quản lý mặc định không còn quyền `printer.manage` nên mục bị ẩn cho đến khi admin cấp quyền ở trang Phân quyền. Footer quầy `Phiên bản v2.1.6`.
- **APK:** `versionCode 18`, `versionName "2.1.6"`, cùng keystore mới với v2.1.5; SHA-256 APK `042A3319F28DBFA12B17EE0405C5548288E0244F88BA658CC42E46B65EDBE1F8` (đã xoá, thay bằng v2.1.7).

**Build APK 2.1.7 (đã thay thế bởi v2.1.8 — trang Phân quyền + mẫu in theo từng liên):**

- **Phân quyền theo user:** trang `/admin/permissions` cho admin bật/tắt từng chức năng cho từng tài khoản (mode mặc định theo vai trò + ngoại lệ riêng lưu `app_users.permissions`); hiệu lực ngay ở request kế tiếp; admin luôn toàn quyền. Giao diện mới 2 cột (danh sách user + công tắc theo nhóm), có **Khôi phục mặc định**. Menu quầy/trang quản trị ẩn/hiện theo quyền (`settings.manage`, `printer.manage`, `users.manage`, ...); backend kiểm tra quyền ở mọi API quản trị.
- **Mẫu in:** mỗi liên (khách · quầy · bếp) có mẫu HTML riêng (`customHtmlCustomer`/`customHtmlShop`/`customHtmlKitchen`; `customHtml` cũ được giữ tương thích và tự map cho liên khách + liên quầy khi nâng cấp); liên chưa có mẫu riêng hiện sẵn **mẫu mặc định có thể sửa trực tiếp** trong editor; Source tự động xuống dòng/thụt lề 2 khoảng trắng + nút **Format**; cụm QR Shopee (bật/tắt, ảnh, tiêu đề, lời nhắn) chuyển sang tab **Mẫu HTML tùy chỉnh** (mẫu K80 tiêu chuẩn vẫn in QR theo cấu hình đó). Preview/print dùng đúng mẫu từng liên; custom phiếu bếp không in giá; có thêm trường động `Ghi chú cho bếp` (`kitchenNote`).
- **Kiểm thử:** `test-users-auth.mjs` **30/30**, `test-permissions.mjs` **20/20**, `test-template-copies.mjs` **4/4**, `scenario-permissions-ui.mjs` **15/15**, `scenario-template-editor.mjs` **15/15**, `scenario-remember-login.mjs` **12/12**, `scenario-printer-admin-bypass.mjs` **7/7** (tất cả backend tạm + MySQL test + Chrome headless, không đụng dữ liệu thật).
- **APK:** `versionCode 19`, `versionName "2.1.7"`, build release `-ServerUrl https://pos.challenge.io.vn`, cùng keystore mới (chứng thư `SHA-256: 6a3bff08...4d8dce`, chữ ký v2 hợp lệ, cài đè lên v2.1.5/v2.1.6 được); asset chứa `pos.challenge.io.vn`, `2.1.7`, `admin-permissions-page`, `customHtmlKitchen`, `tpl-copy-tabs`, `admin-shell`. SHA-256 APK `06B8D7C280EF6B59884FF7FA58D471A32F8BD7C0465EF7BE40803D88072EA5EC`. Đã xoá APK v2.1.5/v2.1.6 cũ khỏi `release/` (bản v2.1.7 thay bằng v2.1.8).

**Build APK 2.1.8 (mới nhất — sửa thanh toán có lưu vết, chỉ Tiền mặt/Chuyển khoản, số hóa đơn ngắn, QR theo từng liên):**

- **Sửa phương thức thanh toán sau giao dịch:** nút **Sửa thanh toán** trên trang Hóa đơn + chi tiết hóa đơn; quyền `invoices.edit_payment` (admin luôn có, Quản lý mặc định có, bật/tắt cho từng user ở **Phân quyền**). Lưu `paymentHistory` trên hóa đơn (người/thời gian/từ→sang/lý do), hiển thị **Lịch sử sửa phương thức thanh toán** trong chi tiết hóa đơn và ghi audit `invoice.payment-update` vào `admin-audit.log`; cập nhật đúng tiền mặt/thối/QR; thống kê & báo cáo cuối ngày cộng lại theo phương thức mới.
- **Chỉ còn Tiền mặt và Chuyển khoản:** bỏ Thẻ &amp; Ví điện tử khỏi POS, modal thanh toán, bộ lọc hóa đơn, báo cáo cuối ngày (còn 5 KPI, 2 dòng phương thức) và API checkout (gửi `card`/`wallet` trả 400); dữ liệu cũ nếu có được gom vào Chuyển khoản khi thống kê/EOD.
- **Số hóa đơn ngắn tăng dần:** `BM0001`, `BM0002`… lưu bộ đếm MySQL `invoice_counters` cấp nguyên tử theo giao dịch; nâng cấp DB cũ tự khởi tạo bộ đếm theo số hóa đơn hiện có.
- **QR Shopee bật/tắt riêng từng liên:** 3 công tắc Liên khách / Liên quầy / Phiếu bếp (`showShopQrCustomer`, `showShopQrShop`, `showShopQrKitchen`; mặc định khách + quầy bật, bếp tắt; `showShopQr` cũ tự map sang khách + quầy), áp dụng cho mẫu K80 tiêu chuẩn và mẫu HTML tùy chỉnh.
- **Kiểm thử:** `test-invoice-payment-seq.mjs` **13/13** (mã BM0001→BM0004, chặn card/wallet 400, sửa tiền mặt↔chuyển khoản, paymentHistory, audit, phân quyền manager/staff, stats/EOD chỉ còn 2 phương thức), `test-users-auth.mjs` **30/30**, `test-permissions.mjs` **20/20**, `test-template-copies.mjs` **4/4**, `scenario-permissions-ui.mjs` **15/15**, `scenario-template-editor.mjs` **15/15**, `scenario-v218-ui.mjs` **11/11** (sửa thanh toán trên UI + lịch sử, EOD không còn Thẻ/Ví/Điểm, POS chỉ 2 phương thức, QR riêng từng liên), `scenario-remember-login.mjs` **12/12**, `scenario-printer-admin-bypass.mjs` **7/7**.
- **APK:** `versionCode 20`, `versionName "2.1.8"`, build release `-ServerUrl https://pos.challenge.io.vn`, cùng keystore mới (chứng thư `SHA-256: 6a3bff08...4d8dce`, chữ ký v2 hợp lệ, cài đè lên v2.1.5–v2.1.7 được); asset chứa `pos.challenge.io.vn`, `2.1.8`, `admin-permissions-page`, `kv-payment-modal`, `showShopQrCustomer`, `customHtmlKitchen`, `admin-shell`. SHA-256 APK `F2E9BF25FCACFBE32CCE28881787A2A96FD8D4FD551B8A7FDAF87DD96FB63396`. Đã xoá APK v2.1.7 cũ khỏi `release/`.

**Build APK 2.1.9 (mới nhất — mã hóa đơn ghép KiotViet, phân quyền vận hành, trang mẫu in riêng, toolbar editor, lề in 7/13mm):**

- **Mã hóa đơn ghép:** checkout giữ `BM0001`…; sau đồng bộ KiotViet thành `<mã KiotViet>-BM0001`, lưu `localCode` gốc; hóa đơn cũ tự ghép khi khởi động lại; đơn gửi KiotViet kèm `Ma BM <localCode>`; nội dung CK/VietQR vẫn dùng mã BM gốc.
- **Phân quyền Quản lý:** thêm `settings.operations` (mặc định Quản lý) chỉ cấu hình thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng, món hiển thị; `settings.manage` mặc định admin giữ cấu hình giá + KiotViet + CSDL; backend chặn 403 khi Quản lý cố sửa giá/KiotViet.
- **Trang Mẫu in riêng:** `/admin/templates` (không modal), nút Mẫu in điều hướng trực tiếp, lưu xong ở lại trang; toolbar soạn HTML kiểu editor (nhóm icon, Source/Format, định dạng đoạn, màu chữ/nền, thụt lề, danh sách, bảng 2×2, token).
- **Lề in:** trên 7mm / dưới 13mm / trái-phải 2mm đồng bộ CSS in, chụp nhiệt APK và xem trước.
- **Khác:** giao diện Phân quyền & Thiết lập chung bỏ viền xám, phẳng gọn; giữ đầy đủ tính năng v2.1.8.
- **Kiểm thử:** `test-combined-code-manager-settings.mjs` **24/24**, `scenario-template-editor.mjs` **18/18**, `scenario-permissions-ui.mjs` **15/15**, `test-permissions.mjs` **20/20**, `test-invoice-payment-seq.mjs` **13/13**, `scenario-v218-ui.mjs` **11/11**.
- **APK:** `versionCode 21`, `versionName "2.1.9"`, build release `-ServerUrl https://pos.challenge.io.vn`, cùng keystore mới (chứng thư `SHA-256: 6a3bff08...4d8dce`, chữ ký v2 hợp lệ, cài đè lên v2.1.5–v2.1.8 được); `aapt2` xác nhận `versionCode 21` / `versionName 2.1.9`; asset chứa `pos.challenge.io.vn`, `Phiên bản v2.1.9`, `/admin/templates`, `settings.operations`, `tpl-rte-toolbar`, `7mm 2mm 13mm`. SHA-256 APK `58CD89E28023475249BC00273350FA8F4DDF413FA42E791DA28E3FB3F40E1BAD`. Đã xoá APK v2.1.8 cũ khỏi `release/`.

**Build APK 2.1.10 (đã thay thế bởi v2.1.11 — thống kê đơn hủy, xóa vĩnh viễn admin, xuất Excel gồm đơn hủy, lề dưới 20mm):**

- **Thống kê đơn hủy:** báo cáo cuối ngày có thêm KPI **Đơn hủy** (số lượng + giá trị hủy), phiếu in giữ khối **Hủy đơn**; API EOD trả `deletedCount`/`deletedAmount`, trang Tổng quan/thống kê tháng trả `deletedOrders`/`deletedRevenue`.
- **Xóa vĩnh viễn đơn đã hủy (admin):** nút **Xóa vĩnh viễn** trong khu Hóa đơn đã hủy (chỉ role admin), API `DELETE /api/admin/invoices/:id/purge`, lưu audit `invoice.purge`; Quản lý bị chặn 403; chỉ áp dụng cho đơn đã xóa mềm. Panel đơn hủy hiển thị thêm **Tổng giá trị hủy**.
- **Xuất Excel theo tháng gồm đơn hủy:** `/api/admin/export?month=YYYY_MM` và nút **Xuất Excel** lấy cả hóa đơn chưa xóa + đã hủy, bổ sung cột Trạng thái / Thời gian hủy / Người hủy / Lý do hủy.
- **Chống mất cuối phiếu in:** tăng lề dưới lên **20mm** và đẩy thêm **6 dòng** trước lệnh cắt (CSS in, preview, chụp nhiệt APK) để phần “Hủy đơn / Giá trị hủy” của báo cáo cuối ngày không bị dao cắt.
- **Kiểm thử:** `test-eod-purge-export.mjs` **12/12**, `scenario-eod-purge-ui.mjs` **8/8**, `scenario-v218-ui.mjs` **11/11**.
- **APK:** `versionCode 22`, `versionName "2.1.10"`, build release `-ServerUrl https://pos.challenge.io.vn`, cùng keystore mới (chứng thư `SHA-256: 6a3bff08...4d8dce`, chữ ký v2 hợp lệ, cài đè lên v2.1.5–v2.1.9 được); `aapt2` xác nhận `versionCode 22` / `versionName 2.1.10`; asset chứa `pos.challenge.io.vn`, `Phiên bản v2.1.10`, `Xóa vĩnh viễn`, `gồm cả đơn đã hủy`, `Đơn hủy`, `7mm 2mm 20mm`, `grid-cols-6`. SHA-256 APK `E7E64447ED265BDA2DFD65B3CB036A4D16736284289999906BEBB3B807C143D7`. Đã xoá APK v2.1.9 cũ khỏi `release/`.

**Build APK 2.1.11 (mới nhất — sửa mất cuối phiếu báo cáo cuối ngày khi in):**

- **Nguyên nhân mất “Số lượng hóa đơn hủy / Giá trị hủy”:** CSS cũ `@page { size: 80mm auto; margin: 4mm; }` không phải cú pháp hợp lệ nên Chrome bỏ qua, lấy khổ mặc định của máy in (80×210mm, trừ lề 4mm còn **202mm**); phiếu báo cáo cuối ngày dài ~230mm nên bị **ngắt trang đúng sau tiêu đề “Hủy đơn”** (mốc ~202mm), 2 dòng cuối rơi sang trang 2. Tăng lề dưới ở bản 2.1.10 không dịch được mốc ngắt trang này.
- **Sửa in trên web/trình duyệt (`frontend/src/utils/browserPrint.js`):** `@page` dự phòng đổi sang khổ hợp lệ `80mm 280mm; margin: 0`; trước mỗi lần `window.print()` (cả Admin lẫn Quầy thu ngân) tự đo chiều cao `.print-root` kèm lề in 7/2/20mm rồi chèn `@page { size: 80mm <cao>mm; margin: 0 }` (phiếu EOD ra đúng **232mm, 1 trang**), dọn style sau `afterprint`; phiếu ngắn không bị kéo dài lãng phí.
- **Gia cố in nhiệt APK (`thermalPrinter.js`):** với `.eod-receipt`, chụp dư **60mm** phía dưới (phòng clone html2canvas cao hơn lúc đo trên WebView) rồi tự cắt canvas về đúng dòng mực cuối + lề dưới **20mm** (160 chấm) trước khi gửi `GS v 0`, đảm bảo không mất dòng cuối.
- **Kiểm thử:** `test-print-fit.mjs` **9/9** (PDF in EOD 1 trang khổ 80×232mm, `afterprint` dọn `@page`; capture nhiệt đủ 2 dòng Hủy đơn và đúng pad 160 chấm), `scenario-eod-purge-ui.mjs` **8/8**, `scenario-v218-ui.mjs` **11/11**, `scenario-template-editor.mjs` **18/18**.
- **APK:** `versionCode 23`, `versionName "2.1.11"`, build release `-ServerUrl https://pos.challenge.io.vn`, cùng keystore mới (chứng thư `SHA-256: 6a3bff08...4d8dce`, chữ ký v2 hợp lệ, cài đè lên v2.1.5–v2.1.10 được); `aapt2` xác nhận `versionCode 23` / `versionName 2.1.11`; asset `index-DOQbjZyw.js` chứa `v2.1.11`, `bm-print-page-size`, `afterprint`; CSS `index-BbnMgjz-.css` chứa `7mm 2mm 20mm`, `size:80mm 280mm`. SHA-256 APK `0E58C6CDF1B5C5E83752C5A0AD9489DC93FE5EAAC52790A36FE54F5502E18862`. Đã xoá APK v2.1.10 cũ khỏi `release/`.

**Thiết kế lại giao diện Admin (Tailwind CSS — web, chưa build lại APK):**

- **Phong cách mới:** bỏ hoàn toàn cảm giác “AI/SaaS mặc định” — nền xám trung tính `#f4f5f7`, chữ đen/xám có phân cấp, một màu nhấn xanh duy nhất, không gradient, không bóng đổ trang trí, bán kính nhỏ 6–8px, mật độ gọn và nhất quán.
- **Đơn giản hóa hiển thị:** ẩn phụ đề thương hiệu, ẩn icon trang trí trong tab/tiêu đề panel, bỏ tiêu đề lớn của khối Vận hành (chỉ còn tab rõ ràng), bỏ đoạn hướng dẫn dài ở Món hiển thị; gộp 4 thẻ KPI và 4 thẻ thống kê người dùng/tồn kho/EOD thành dải số liệu liền mạch có đường kẻ mảnh; bảng/hóa đơn/tài khoản phẳng, màu trung tính, tag dạng chữ + chấm màu thay vì các viên pill nhiều màu.
- **Từng màn:** Header 1 hàng (logo + tab dạng underline + tài khoản/hành động), trang Đăng nhập gọn 1 thẻ giữa nền xám có logo; `/admin` bố cục 2 cột (cấu hình bên trái · hóa đơn bên phải · vận hành bên dưới); `/admin/settings` canh giữa thẳng hàng với form; `/admin/invoices` bộ lọc + bảng + khu hóa đơn đã hủy phẳng; `/admin/users` dải thống kê + danh sách + modal gọn; `/admin/inventory` thanh lọc dạng tab, nút theo dõi tồn dạng outline nhẹ; `/admin/customer-display` tile ảnh gọn; `/admin/end-of-day` giữ nguyên phiếu in K80; modal người dùng/xóa mềm/mẫu in dùng chung phong cách.
- **Kỹ thuật:** toàn bộ CSS Admin nằm trong `frontend/src/admin.css` (`@layer components` + `@apply` + token Tailwind); `tailwind.config.js` bổ sung bán kính nhỏ; không sửa backend/API/JSX chức năng. Audit DOM: `/admin` **12/12**, không còn chữ < 11px/lỗi tương phản/tràn ngang; các trang con (settings, invoices, users, inventory, customer-display) sạch lỗi chữ nhỏ/tương phản; hồi quy mobile **5/5**, KiotViet/Admin **13/13**.
- **APK:** theo yêu cầu chưa build lại APK; bản `release/BaoMinh-POS-v2.1.3-*.apk` hiện có vẫn là giao diện trước khi thiết kế lại — sẽ build sau khi chốt đủ yêu cầu.

**Cập nhật giao diện 2.1.3 (Impeccable — sửa “Straggler”):**

- **Không còn từ lẻ cuối đoạn:** thêm `text-wrap: pretty` (`@apply text-pretty`) cho `.connection-note` và rút gọn câu cuối “không có các đơn này” → “không có đơn này”; đo thực tế đoạn ghi chú từ 7 dòng (dòng cuối 1 từ, ~7% bề rộng) còn **6 dòng**, dòng cuối chiếm **95%** bề rộng (“www.kiotviet.vn là giao diện bán lẻ, không có đơn này.”). Chỉ sửa CSS/copy hiển thị, không đổi API/chức năng.
- Đã rebuild web (tunnel phục vụ bundle mới) và đủ 3 APK **v2.1.3 (versionCode 15)**, xác minh chữ ký v2/icon/splash/marker.

**Cập nhật giao diện 2.1.2 (Tailwind CSS + Impeccable):**

- **Sửa 6 cảnh báo “Tiny body text” còn lại:** nâng lên 12px (`text-xs`) cho phụ đề header Admin (`.admin-brand span`), mô tả thẻ KPI (`.kpi-foot`), gợi ý lưu cấu hình (`.settings-hint`), ghi chú kết nối (`.connection-note`) và dòng tổng bảng hóa đơn (`.table-foot`).
- **Thiết lập Tailwind CSS 3.4.17:** thêm `tailwind.config.js` (design tokens thương hiệu: `brand`, `ink`, `muted`, `line`, `canvas`, `success`, `warn`, `danger`, shadow, radius, font Be Vietnam Pro), `postcss.config.js` (Tailwind + Autoprefixer), tắt `preflight` để không ảnh hưởng POS/in K80; thêm `src/admin.css` dùng `@tailwind components/utilities` + `@layer components` với `@apply`, import sau cùng trong `main.jsx`.
- **Style Admin chuyển sang Tailwind layer:** khung/header Admin, tiêu đề, thẻ KPI, panel, form Thiết lập chung, `field/preset/preview/switch`, `category-markup-*`, `kv-details`, bảng hóa đơn + tổng bảng, `ops-*` (bàn/thẻ, khuyến mãi, ngân hàng, DB), người dùng (`users-*`, `user-*`, modal), tiêu đề EOD/Màn hình khách và badge đồng bộ được định nghĩa bằng utility Tailwind (`@apply`) thay cho CSS thuần; các CSS cũ của POS/màn hình khách/in K80 giữ nguyên để không ảnh hưởng vận hành.
- **Kiểm tra:** cả 6 vị trí Impeccable đo thực tế đều 12px; audit DOM `/admin` **12/12**, hồi quy UI tài khoản/nhân viên ca **18/18**, mobile **5/5**, KiotViet/Admin **13/13**; build Vite + Tailwind thành công, đã rebuild & xác minh 3 APK v2.1.2 (versionCode 14, chữ ký v2).

**Thay đổi bản 2.0:**

- **Mã QR thanh toán ở màn hình phụ lớn hơn:** phóng to khối VietQR trong `/customer` — thẻ QR rộng 286–340px tùy màn hình; ảnh QR 260px (1280×720), 212px (1024×600), 180px (853×475), 264px (màn dọc 720×1280) so với 106–172px trước đây; giữ đủ số tiền, ngân hàng, số tài khoản, chủ tài khoản, nội dung CK và không tạo thanh cuộn che nội dung.
- **Quản lý được đẩy hóa đơn thủ công lên KiotViet:** `POST /api/admin/invoices/:id/kiotviet-sync` đổi từ `requireAdmin` sang `requireAuth` (admin + quản lý); trên giao diện Quản lý thấy nút tia sét ở dòng hóa đơn và nút **Đẩy KiotViet ngay** trong chi tiết, thao tác được ghi audit với `role: "manager"`. Các quyền admin khác (cấu hình, tồn kho, khôi phục, màn hình khách, máy in/mẫu in) vẫn bị chặn với Quản lý.
- **Tỉ lệ % cộng thêm theo danh mục sản phẩm KiotViet:** thêm `markupByCategory` vào config/công thức tính giá; giao diện cấu hình cây danh mục KiotViet (cha/con, ID, ô nhập % từng danh mục, để trống = dùng chung, 0% hợp lệ, nút Xóa hết) trong **Cấu hình giá từ xa / Thiết lập chung**; ưu tiên danh mục → cha → chung; áp dụng đồng bộ cho thẻ món, hộp phân loại/món thêm, giỏ hàng, thanh toán, hóa đơn server, in lại hóa đơn và cột giá khách ở Tồn kho. Chiết khấu tay khi trộn nhiều tỷ lệ dùng hệ số bình quân theo tổng tiền hàng. Chi tiết & kết quả kiểm thử xem mục 4.17.
- **Ẩn 2 tab thừa trên quầy thu ngân:** thanh tiêu đề chỉ còn 2 tab **Phòng bàn** và **Thực đơn** (bỏ **Đặt gói món** và **Giao đi** — thẻ Giao đi vẫn chọn được trong sơ đồ bàn ở tab Phòng bàn nếu quán có tạo thẻ).
- **Kiểm thử bản 2.0:** isolated backend **19/19** (category markup + parity frontend + quyền quản lý đẩy KiotViet) + E2E UI **13/13** (lưu/xóa % theo danh mục, giá POS/thanh toán/hóa đơn khớp server, Quản lý đẩy đơn qua UI) + đo QR màn hình khách 4 kích thước + hồi quy EOD **28/28**, deferred sync **17/17**; không đụng cấu hình/hóa đơn thật.

**Thay đổi bản 1.9:**

- **Đổi logo ứng dụng & màn hình flashscreen (splash):** thay toàn bộ icon mặc định Capacitor bằng **logo Bảo Minh** (nguồn `E:\CHALLENGE\Logo Công ty\logo bm.png`, nền `#014A81`): `ic_launcher.png` (bo góc), `ic_launcher_round.png` (tròn), `ic_launcher_foreground.png` cho adaptive icon (logo 68% trong vùng an toàn) ở đủ mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi; nền adaptive + `theme-color` + `capacitor.config.json` đổi sang `#014A81`; `windowSplashScreenBackground` cho Android 12+. Tạo lại toàn bộ `splash.png` dọc/ngang (320×480 → 1280×1920) nền xanh thương hiệu + logo căn giữa. Web: favicon + `logo-bm.png` (660×660) thay chữ “BM” trên trang đăng nhập, header quản trị, tiêu đề báo cáo công khai, màn hình kết nối máy chủ và màn hình khách.
- **Báo cáo cuối ngày không cần đăng nhập:** `GET /api/admin/reports/end-of-day` bỏ `requireAuth` (dùng `optionalAuth`: không token → `generatedBy = "Nhân viên"`, có token admin/quản lý → giữ đúng nhãn vai trò); bổ sung `shopName` trong report. Mở `/admin/end-of-day` khi chưa đăng nhập hiển thị trang công khai (header logo + pill _Không cần đăng nhập · Nhân viên_ + nút Quầy thu ngân / Đăng nhập + form báo cáo + nút In K80) thay vì màn hình đăng nhập; menu **Báo cáo cuối ngày** ở quầy thu ngân mở thẳng được; nhân viên in K80 đối chiếu két ngay trên APK/web. Các trang/API quản trị khác (`/admin`, `/admin/settings`, `/api/admin/settings`, export, sửa hóa đơn…) vẫn bắt đăng nhập như cũ.
- **Sửa mất phần cuối mẫu in báo cáo:** (1) bỏ `max-height: 820px; overflow-y: auto` của khung **Bản in K80** để xem trước trọn phiếu tới “Giảm giá / Hủy đơn”, đồng thời đổi khổ xem trước về đúng 72mm + lề `5mm 2mm 10mm` như bản in; (2) khi chụp phiếu dài bằng html2canvas, truyền `windowWidth/windowHeight` tối thiểu bằng khổ phiếu (tránh WebView/Android màn hình thấp cắt mất phần dưới); (3) `@media print` bỏ `page-break-inside: avoid` riêng cho `.receipt.eod-receipt` để phiếu dài ngắt trang tự nhiên trên trình duyệt thay vì bị clip.
- **Kiểm thử bản 1.9:** E2E Chrome headless + backend thật + giả lập Capacitor/ThermalPrinter (**13/13 pass**): API EOD không token trả 200 (`Nhân viên`, `shopName`), `/logo-bm.png` 200 (660×660); mở `/admin/end-of-day` không token không hiện login, preview không còn scroll nội bộ, đủ mục tới “Hủy đơn / Giá trị hủy”, padding preview đo đúng 72mm + 5/2/10mm; `/admin` + `/admin/settings` vẫn khóa bằng login và hiển thị logo mới; header admin/customer dùng `logo-bm.png`; ở APK giả lập 853×475 mở menu quầy → **Báo cáo cuối ngày** vào thẳng trang công khai không token, không tràn ngang; cuộn tới khung Bản in K80 bấm **In K80** (mock) cho 1 job cắt, raster **576×1844**, còn **74 dòng trắng dưới**, 16 chấm trắng mép phải, có mực ở vùng đuôi (Hủy đơn) và chiều cao raster khớp chiều cao DOM (1844 = 1844). Isolated backend + MySQL test: EOD/ảnh khách **28/28 pass**, deferred KiotViet **17/17 pass**; không tạo/xóa hóa đơn thật, giữ nguyên 5 ảnh chờ + 3 ảnh đơn và 32 bàn của quán.
- **Còn cần kiểm tra trên máy thật/APK mới:** cài APK v2.0 kiểm tra icon ngoài màn hình chính + màn hình splash khi mở app; mở menu quầy → Báo cáo cuối ngày (không đăng nhập) → in K80 trên Xprinter XP-V230N_UL để xác nhận phiếu in đủ từ đầu tới “Hủy đơn / Giá trị hủy”, không bị mất phần cuối, lề dưới ~10mm trước đường cắt.

**Thay đổi bản 1.8:**

- **Menu góc phải quầy thu ngân + giữ badge trạng thái:** thêm nút **Menu** (☰) ở góc phải thanh tiêu đề; giữ badge **ONLINE/OFFLINE** và badge trạng thái máy in (APK). Chuyển các chức năng cũ ở góc phải (máy in, tải lại, in lại đơn gần nhất, Quản trị) vào menu; menu gồm đúng 5 mục: **Báo cáo cuối ngày** (`/admin/end-of-day`), **Thiết lập chung** (`/admin/settings`), **Thiết lập máy in** (mở khóa bằng mật khẩu quản trị), **Quản trị** (`/admin`), **Đăng xuất** (xóa token, về màn hình đăng nhập); thêm 2 tiện ích _Tải lại dữ liệu_ / _In lại 3 liên gần nhất_. Trang mới **`/admin/settings` – Thiết lập chung** (chỉ admin) ẩn KPI/hóa đơn, chỉ hiển thị cấu hình giá + vận hành (bàn/thẻ, khuyến mãi, ngân hàng, món hiển thị, DB).
- **Làm lại ô tìm bàn/thẻ (F3):** chuyển vào trong bảng chọn bàn (ô trắng bo góc có icon, placeholder “Tìm bàn / thẻ (F3)...”, nút xóa, nhãn F3, bộ đếm kết quả); ẩn ô search trên header khi đang chọn bàn để tránh trùng; F3 focus đúng ô tìm bàn khi chọn bàn và ô tìm món khi mở thực đơn.
- **Mẫu in Báo cáo cuối ngày mới (giống mẫu KiotViet trong ảnh):** đầu phiếu `Ngày tạo`, `Người lập`, tiêu đề **Báo cáo cuối ngày**, `Ngày bán`, `Chi nhánh`; các khối **Tổng kết thu chi**, **Phương thức thanh toán** (Tiền mặt · Chuyển khoản), **Tổng kết bán hàng** (Hóa đơn · Số lượng sản phẩm · Tổng tiền hàng · Phí trả hàng · Hoàn trả thu khác · Thực thu), **Đơn đang phục vụ**, **Phiếu trả**, **Hủy món**, **Giảm giá** (Số lượng hóa đơn giảm giá · Tổng giảm giá), **Hủy đơn** (Số lượng hóa đơn hủy · Giá trị hủy). API báo cáo trả thêm `branchName`, `discountedOrders`.
- **Tăng lề dưới bản in:** lề dưới mỗi liên tăng từ 5mm lên **10mm** (trên 5mm, trái/phải 2mm; giữ 3 dòng đẩy giấy trước `GS V 0`) để nội dung không còn sát đường cắt liên. Sửa thêm lỗi phiếu đơn (EOD/QR/bếp) bị cắt mép phải do `.receipt` 72mm nằm trong `.print-root` có padding; phiếu đơn nay được tách khỏi `.print-root` ẩn trước khi chụp, phần chữ/giá trị cách mép phải 2mm (16 chấm).
- **Kiểm thử E2E bản 1.8 (Chrome headless + backend thật + giả lập Capacitor/ThermalPrinter, 15/15 pass):** tìm bàn bằng F3/lọc “the 03” còn đúng THẺ 03 (`1/32 vị trí`) và nút xóa trả lại 32 bàn; header giữ badge ONLINE, bỏ các nút cũ, Menu có đủ 5 mục + tiện ích, mở gate máy in, hiển thị đúng vai trò phiên admin; **Thiết lập chung** mở `/admin/settings` (KPI/hóa đơn ẩn, form cấu hình hiện); EOD preview/print đủ các mục như ảnh và giá trị khớp API (`52.800`, chi nhánh `CHI NHÁNH DEMO`); in EOD thực qua plugin giả lập cho raster 576×1844, đủ 74 dòng trắng dưới (≈9–10mm trước lệnh cắt), còn 16 chấm trắng mép phải; in lại 3 liên cho 3 job cắt rời 1558/1533/752 chấm, mỗi job ≥74 dòng trắng dưới; APK giả lập 853×475 hiển thị badge ONLINE + badge máy in + nút Menu icon, menu vừa màn hình, Đăng xuất xóa token và về trang đăng nhập. Không tạo/xóa hóa đơn thật, không đổi dữ liệu quán.
- **Còn cần kiểm tra trên máy thật:** in ấn vật lý với Xprinter XP-V230N_UL (xác nhận khoảng trắng 10mm dưới trước vết dao cắt) — logic byte/raster đã kiểm tra bằng mock + giải mã ảnh.

**Thay đổi bản 1.7:**

- **QR Shopee trong hóa đơn:** thêm khối QR in trong hóa đơn (liên khách + liên quầy) với ảnh QR + tiêu đề + dòng phụ + 2 dòng chữ dưới QR. Mặc định dùng ảnh `frontend/public/shop-qr.png` (mã QR trỏ tới `https://shopee.vn/baominhcoffee`) kèm chữ _“CHÍNH THỨC · Đại Lý Ủy Quyền Chính Hãng Của Bảo Minh Đã Có Trên Shopee · shopee: baominhcoffee · (mua hàng chính hãng - an tâm chất lượng)”_. Có thể bật/tắt, sửa chữ hoặc tải ảnh QR khác (PNG/JPG/WEBP/GIF ≤ 400KB) trong **Chỉnh sửa mẫu in → QR trong hóa đơn**. Mẫu HTML tùy chỉnh có thêm trường động **Khối QR Shopee** / **Chỉ ảnh QR**; nếu mẫu HTML đã lưu chưa có token QR (như mẫu đang dùng có chữ Shopee), hệ thống **tự chèn ảnh QR ngay trước dòng chữ “shopee: baominhcoffee”** khi in — không cần sửa lại mẫu đã lưu. Trình làm sạch HTML cho phép thẻ `<img>` với `data:image/...` hoặc đường dẫn nội bộ `/...` và vẫn chặn `<script>`, `javascript:`.
- **Tiền mặt mặc định thu đúng số tiền cần trả:** trong hộp Thanh toán, chọn **Tiền mặt** không cần chọn gợi ý hay nhập “Tiền khách đưa” nữa — hệ thống mặc định `Khách đưa = Tổng khách cần trả`, `Tiền thối = 0đ`, nút **Thanh toán** bật sẵn; hóa đơn lưu `cashReceived = customerTotal`, `changeDue = 0`. Đã bỏ các nút tiền gợi ý và ô nhập tiền khách đưa; các phương thức Chuyển khoản / Thẻ / Ví giữ nguyên.
- **In nhanh hơn (giảm độ trễ phản hồi máy in):** hóa đơn 3 liên không còn gọi `html2canvas` 3 lần; hệ thống xếp 3 liên vào một vùng ẩn, chụp **một lần duy nhất** rồi cắt canvas theo đúng chiều cao từng liên (mỗi liên vẫn có lề trên/dưới 5mm + trái/phải 2mm để không dính mép/cắt vào chữ) và dựng 3 job ESC/POS có lệnh cắt. Giảm thời gian chờ: bỏ lặp chờ `document.fonts.ready` (chỉ chờ 1 lần, tối đa 650ms), cache ảnh QR/ảnh mạng thành data URL giữa các lần in, giảm độ trễ kích hoạt in từ 260ms → 30ms trên APK (120ms trên web). Đo bằng Chrome headless + giả lập plugin `ThermalPrinter`: in lại 3 liên ~0,48–0,72 giây (chưa tính thời gian truyền USB và thời gian máy in chạy), báo cáo cuối ngày 1 liên ~0,22 giây; đã giải mã ngược luồng ESC/POS thành ảnh để kiểm tra nội dung 3 liên (đủ lề, đủ QR, không cắt chữ).
- **Kiểm thử E2E bản 1.7 (Chrome headless + backend thật + giả lập Capacitor/ThermalPrinter, 9/9 pass):** (1) mẫu HTML tùy chỉnh đang lưu của quán tự có QR Shopee chèn đúng vị trí trước dòng chữ shopee: baominhcoffee; (2) mẫu K80 tiêu chuẩn hiển thị khối QR + ô chọn ảnh QR, bật/tắt QR thay đổi preview; (3) mẫu HTML gợi ý render token QR với ảnh `/shop-qr.png` tải thành công; Source cho phép `<img data:image/png;...>` hợp lệ, loại bỏ `<script>` và `javascript:`; đóng không lưu không làm thay đổi mẫu hiện tại của quán; (4) thanh toán tiền mặt hiển thị “Khách đưa (mặc định) 52.800đ / Tiền thối 0đ”, không còn ô nhập tiền khách đưa/nút gợi ý, nút Thanh toán bật sẵn (không bấm xác nhận nên không tạo hóa đơn); (5) in lại 3 liên qua plugin giả lập: 3 job ESC/POS độc lập, mỗi job kết thúc `ESC d 3 GS V 0`, ảnh raster 576px đủ 3 liên (khách 1459px · quầy 1459px · bếp 712px), QR + chữ hiển thị đúng, không cắt mép; báo cáo cuối ngày in 1 job cắt 1652px. Không tạo/xóa hóa đơn thật, không đổi mẫu in đang lưu.

**Thay đổi bản 1.6:**

- **Bill K80 chữ lớn hơn + lề trên/dưới 5mm:** tăng toàn bộ cỡ chữ phiếu (chữ gốc 10 → 11.5px, tên quán 15 → 18.5px, bảng món 8.5 → 10px, tổng cộng 11.5 → 13.5px, phiếu bếp/QR/báo cáo cuối ngày tăng tương ứng); mỗi liên có lề trên/dưới 5mm (`padding` khi chụp phiếu + đẩy thêm 3 dòng trước khi cắt) để dao cắt không cắt vào chữ.
- **Chỉnh sửa mẫu in nâng cao:** hộp thoại **Chỉnh sửa mẫu in** thêm chế độ **Mẫu HTML tùy chỉnh** — trình soạn rich-text (phông/cỡ chữ, in đậm/nghiêng/gạch chân/màu, căn lề, danh sách, đường kẻ, Source HTML), 3 mẫu gợi ý, chèn **trường động** dạng chip (tên quán, mã đơn, bảng món, tổng cộng…), xem trước Liên khách / Liên quầy / Phiếu bếp; HTML được làm sạch trước khi lưu vào `receipt.customHtml` và dùng cho liên khách + liên quầy. Chế độ **Mẫu K80 tiêu chuẩn** (bật/tắt khối, sửa lời) vẫn giữ nguyên.
- **Quản lý màn hình phụ:** trang mới `/admin/customer-display` (**Quản trị → Màn hình khách**, chỉ admin) quản lý **2 nhóm ảnh tối đa 9 ảnh/nhóm**: _Màn hình chờ_ (1280×730, 16:10) và _Màn hình đơn hàng & thanh toán_ (600×680, 3:4) với lưới 3×3, ô **+** tải ảnh, nút **×** xóa ảnh, khung xem trước. API mới: `GET /api/admin/customer-display`, `POST /api/admin/customer-display/:kind/images`, `DELETE /api/admin/customer-display/:kind/images/:id`, `GET /api/customer-display/image/:kind/:id`; ảnh lưu tại `backend/data/customer-display/` (`images.json`), ảnh chờ cũ tự chuyển sang nhóm chờ.
- **Màn hình khách `/customer` mới:** ảnh chờ phủ toàn màn hình khi quầy rảnh/sau thanh toán (luân phiên 6,5 giây nếu nhiều ảnh); khi có món/thanh toán hiển thị **ảnh đơn hàng 3:4 bên trái + bảng món bên phải** (Tên món · Số lượng · Thành tiền · Tổng cộng; thẻ VietQR nằm bên phải khi chọn Chuyển khoản); giữ nguyên nội dung thanh toán, không nhá ảnh chờ; xong thanh toán tự về ảnh chờ. Có ảnh dự phòng logo khi nhóm ảnh trống.
- **Báo cáo cuối ngày (K80):** trang mới `/admin/end-of-day` (**Quản trị → Báo cáo cuối ngày**, admin + quản lý): chọn ngày, KPI doanh thu/tiền mặt/chuyển khoản/thẻ & ví/giảm giá/chia đối tác, phân rã 4 hình thức thanh toán, khối đối soát két tiền mặt, bản xem trước phiếu K80 và nút **In K80** (phiếu có dòng điền tiền đầu ca / tiền trong két / chênh lệch + ô ký Người lập / Quản lý duyệt). API: `GET /api/admin/reports/end-of-day?date=YYYY-MM-DD`.
- **KiotViet đồng bộ trì hoãn 2 giờ:** thanh toán chỉ lưu web (`kiotvietSyncStatus: "pending"`, `kiotvietSyncDueAt` +2h), không gọi KiotViet ngay; bộ quét nền tự đẩy sau 2 giờ; admin đẩy thủ công qua `POST /api/admin/invoices/:id/kiotviet-sync` (nút tia sét / “Đẩy KiotViet ngay”); lỗi chuyển `error` kèm thông báo, không tự nhân đôi; hóa đơn xóa mềm không được đẩy.
- **Cài đặt máy in:** ô **Tên máy in** (đổi tên gợi nhớ, lưu `label` trong `bm_printer_config`); lưu cấu hình (kết nối + tên + tự cắt giấy) dùng ngay các lần sau, không cần cấu hình lại; **chỉ quản trị viên** vào được Cài đặt máy in — trên quầy thu ngân phải nhập mật khẩu quản trị (mật khẩu Quản lý bị từ chối), trên trang quản trị nút **Máy in** ẩn với Quản lý.
- **Kiểm thử E2E bản 1.6 (Chrome headless + backend thật + backend tạm):** (1) isolated backend + MySQL test + mock KiotViet: deferred sync 17/17 pass (checkout không gọi KiotViet, tự đẩy sau hạn, đẩy thủ công trước hạn, 409 khi đã sync, lỗi → `error` không tự lặp, retry thủ công thành công, bỏ qua hóa đơn xóa mềm, audit auto/manual); EOD + giới hạn ảnh 26/26 pass (4 hóa đơn 4 phương thức, chiết khấu tay, tiền mặt đưa/thối, loại hóa đơn xóa mềm, ngày trống, ngày sai fallback, upload tối đa 9 ảnh/nhóm + ảnh thứ 10 bị 409). (2) Khách thật: `/customer` 1280×720 — ảnh chờ toàn màn hình + luân phiên, giỏ hàng với ảnh đơn hàng + bảng món, QR `52.800đ` khi Chuyển khoản, đóng thanh toán về bảng món, thanh toán xong về ảnh chờ (9/9 pass); dữ liệu ảnh/trạng thái được khôi phục nguyên trạng sau test. (3) Admin/Quản lý: lưu/đọc mẫu HTML tùy chỉnh + khôi phục mẫu gốc, xem trước 3 liên, rich-text/Source/trường động, font bill mới; báo cáo cuối ngày + tạo `.print-root` in K80 (admin & quản lý); quản lý bị chặn khỏi Màn hình khách/Tổng quan/Tồn kho, không thấy Máy in/Mẫu in kể cả giả lập APK; upload/xóa ảnh qua UI (18/18 pass). (4) Cửa khóa cài đặt máy in: sai mật khẩu báo lỗi, mật khẩu Quản lý bị từ chối, mật khẩu admin mở được, đổi tên lưu bền, mở lại/sau reload vẫn còn cấu hình (11/11 pass). (5) Header admin 1420/1680/1690px (web + APK giả lập có nút Máy in) không tràn/không chồng.
- **Chưa kiểm thử được trong môi trường này (bản 1.6):** in thực tế lên Xprinter XP-V230N_UL (font mới, lề 5mm, dao cắt sau mỗi liên, in mẫu HTML tùy chỉnh) và màn hình phụ Android thật — cần cài APK v2.0 lên máy POS và in thử.

**Thay đổi bản 1.5 (tự cắt giấy giữa các liên — Xprinter XP-V230N_UL):**

- Thêm lệnh cắt ESC/POS **`GS V 0`** (`1D 56 00`) sau khi đẩy giấy 4 dòng (`ESC d 4`) cho từng liên; trước đây chỉ in nối tiếp 3 liên bằng đường nét đứt và không có lệnh cắt.
- Hóa đơn 3 liên (khách · quầy · bếp) nay được chụp riêng từng `.receipt` rồi ghép thành một luồng lệnh: `ESC @ … raster … ESC d 4 GS V 0` lặp lại cho từng liên (hoặc 2 liên nếu tắt bếp), gửi trong một lần `ThermalPrinter.print`; phiếu QR, phiếu bếp lẻ và phiếu in thử cũng được cắt sau khi in.
- Thêm tùy chọn **“Tự cắt giấy sau mỗi liên”** trong **Cài đặt máy in** (mặc định BẬT; lưu trong `bm_printer_config.cutPaper`). Tắt nếu dùng máy in không có dao cắt; khi tắt, 3 liên in chung một ảnh có đường nét đứt phân cách như trước.
- Lưu ý Xprinter XP-V230N-UL là dao cắt tự động kiểu cắt một điểm (partial cut): mỗi liên được cắt rời gần hết, còn một điểm nối nhỏ để xé nhẹ. Nếu dao không cắt, kiểm tra tùy chọn đang bật, dùng **In thử** để nghe tiếng cắt và kiểm tra kết nối USB/nguồn máy in.
- Kiểm tra byte bằng unit test (`buildRasterJob`): job có cắt dài hơn 3 byte và kết thúc `1B 64 04 1D 56 00`; cấu hình cũ không có `cutPaper` tự mặc định bật.

**Thay đổi bản 1.4 (chọn nhóm món hiển thị trên quầy):**

- Thêm thẻ **Món hiển thị** trong khối VẬN HÀNH ở trang Quản trị → Tổng quan: chọn _Hiển thị tất cả nhóm_ hoặc _Chỉ hiển thị nhóm được chọn_, cây nhóm + danh mục con KiotViet kèm số món, ô tìm kiếm, nút Chọn tất cả / Bỏ chọn tất cả, nút Lưu.
- Server lọc `/api/catalog` theo cấu hình (`posMenuMode`, `posVisibleCategoryIds`), tăng `menuRevision`; quầy đang mở tự tải lại thực đơn trong ~12 giây hoặc khi quay lại tab; quầy tự bỏ nhóm đang chọn nếu nhóm đó bị ẩn; thêm API `GET/PUT /api/admin/menu-visibility` (chỉ admin) và audit `menu.visibility.update`.
- Đã kiểm tra E2E bằng Chrome headless: Admin bỏ chọn tất cả, chỉ tick **MINI MART**, lưu → quầy 853×480 chỉ còn 2 tab “Tất cả 50 / MINI MART 50” cùng 4 danh mục con (BỘT HÒA TAN, CÀ PHÊ BẢO MINH, CÀ PHÊ BM LEGACY, SYRUP CHANCE), 50 món; sau đó chọn lại **Hiển thị tất cả nhóm** và lưu → quầy đang mở tự cập nhật lại đủ 6 nhóm / 186 ô món (COMBO, DỊCH VỤ, ĐỒ ĂN, ĐỒ UỐNG, MINI MART, QUÀ TẶNG) mà không cần F5. Đã trả cấu hình về “Hiển thị tất cả nhóm” sau khi thử.

**Thay đổi bản 1.3 (màn hình khách / màn hình thứ 2):**

- Thêm trang `/customer` (màn hình khách): hiển thị **món đã chọn** + tổng tiền; khi thu ngân chọn phương thức **Chuyển khoản** trong hộp Thanh toán thì chuyển sang **mã VietQR** kèm số tiền, ngân hàng, STK, chủ TK, nội dung CK; thanh toán xong hiện lời cảm ơn; chưa có món hiện màn hình chờ. Không quảng cáo, không hiện giá gốc/đối tác.
- Thêm API bộ nhớ `GET/POST /api/customer-display/state` và đồng bộ từ `CashierPage` (đẩy khi đổi + heartbeat 4 giây; `/customer` poll 600ms).
- Thêm plugin Android `CustomerDisplay` (`CustomerDisplayPlugin.java`) dùng `Presentation` + WebView hiển thị `${server}/customer` trên màn hình phụ; tự mở lại khi màn phụ được thêm; MainActivity đăng ký plugin. Khi không có màn phụ (LDPlayer) plugin trả `available=false`, không ảnh hưởng quầy thu ngân.
- Đã kiểm tra đồng bộ thật bằng Chrome headless (quầy 853×480 + `/customer` 1280×720): chọn THẺ 03 → thêm Americano → màn khách hiện món; mở Thanh toán → Chuyển khoản → màn khách hiện QR đúng số tiền `52.800đ` + nội dung CK; đóng hộp thanh toán → màn khách về danh sách món. Không bấm xác nhận thanh toán nên không tạo hóa đơn.
- Bố cục `/customer` đã kiểm tra ở 1280×720, 1024×600, 720×1280 (dọc) cho các trạng thái chờ / món đã chọn / QR / cảm ơn.

**Thay đổi bản 1.2 (sửa ảnh món bị nhỏ/cắt trên LDPlayer):**

- Nguyên nhân: WebView của LDPlayer (Android 9, Chromium cũ) không dựng đúng `aspect-ratio` trên thẻ món nên khung ảnh `.product-thumb` bị xẹp về 0–38px, ảnh món và pill giá bị chồng lên tên món.
- Sửa: khung ảnh món + khung skeleton chuyển sang kỹ thuật `height: 0; padding-top: 75%` (tỉ lệ 4:3, tương thích mọi WebView) với ảnh/icon đặt `position: absolute; top/left/width/height` đầy đủ; bổ sung fallback `100vh` cho `100dvh` và toạ độ `top/right/bottom/left` cho `inset`.
- Đã kiểm tra lại bằng Chrome headless với `aspect-ratio: auto !important` (mô phỏng WebView cũ): khung ảnh vẫn đủ 147×110px, ảnh phủ kín, giá nằm gọn trên ảnh, tên món không bị đè.

**Thay đổi bản 1.1 (sửa lỗi giao diện trên LDPlayer / tablet bề rộng CSS nhỏ):**

- Trang **quản trị**: header không còn tràn ngang gây cuộn/cắt nội dung. Ở bề rộng ≤ 1320px header tự xuống 2 hàng (logo + tab ở hàng 1; vai trò + các nút _Quầy thu ngân / Máy in / Mẫu in / Đăng xuất_ ở hàng 2). Các bảng hóa đơn/tồn kho cuộn ngang gọn trong khung, không đẩy cả trang rộng ra.
- Màn hình **thu ngân trong APK** (`html.is-native`, xem `frontend/src/native.css`): ở màn ngang 701–900px CSS (LDPlayer 853×475, tablet 960) vẫn giữ **2 cột** “thực đơn / sơ đồ bàn” bên trái và “đơn hàng” bên phải như bản web, header gọn 1 hàng, footer thu gọn. Màn hình thấp ≤ 700px có thêm bản thu gọn (ẩn bớt tab phụ, nút chỉ còn icon).
- **Hộp thanh toán** trên màn hình hẹp: APK màn ngang 701–900px giữ bố cục 2 cột như web (đơn hàng bên trái, chi tiết giao dịch + phương thức thanh toán bên phải); màn hình ≤ 900px khác chuyển sang cuộn dọc một cột, bỏ giới hạn `max-height: 30dvh` cũ làm mất danh sách món.
- **Màn hình đăng nhập quản trị** ở màn ngang thấp (≤ 600px) dùng bố cục 2 cột gọn để nút đăng nhập nằm trong khung nhìn, không phải cuộn.
- Đã kiểm tra trực quan bằng Chrome headless với viewport 853×475, 960×540, 1280×720, 640×360 (native) và 1366×768 (web): không còn tràn ngang; đoạn cuộn ngang chỉ nằm trong khung bảng/thanh danh mục.

### 10.2. Cài đặt & cấu hình lần đầu

1. Chép file APK vào máy tính bảng/điện thoại Android (hoặc `adb install -r ...`), cho phép cài từ nguồn không rõ nếu được hỏi.
2. Mở app **Bảo Minh POS**. Nếu APK chưa nhúng sẵn máy chủ, màn hình **Kết nối máy chủ POS** hiện ra: nhập địa chỉ HTTPS (ví dụ `https://pos.baominh.vn`; dán kèm `/api` cũng được tự cắt) rồi bấm kiểm tra/kết nối. App gọi `GET {địa-chỉ}/api/config` để xác nhận đúng máy chủ POS (timeout 12 giây, báo lỗi tiếng Việt khi sai địa chỉ / chứng chỉ / mất mạng).
3. Sau khi lưu, app dùng `{địa-chỉ}/api` cho mọi API (kể cả tải CSV). Địa chỉ lưu trong `localStorage` khóa `bm_pos_server_url`. Muốn đổi máy chủ: bấm nút **máy in** trên thanh tiêu đề, nhập **mật khẩu quản trị viên** → **Đổi máy chủ POS**.
4. Mở quầy thu ngân: app yêu cầu **đăng nhập ca** bằng tài khoản nhân viên (do admin tạo trong **Quản trị → Người dùng**); nút **Quản trị** mở màn đăng nhập admin/quản lý như bản web. Tài khoản mặc định lần đầu: `admin` / `baominh@2026`, `manager` / `quanly@2026` (nên đổi ngay trong **Người dùng** / **Thiết lập chung**).

> APK build kèm `-ServerUrl https://...` sẽ nhúng địa chỉ mặc định và bỏ qua màn hình nhập máy chủ lần đầu (vẫn đổi được trong app).

### 10.3. Build lại APK

Yêu cầu (đã cài trên máy này): **JDK 21** tại `D:\Android\jdk-21`, **Android SDK** tại `D:\Android\sdk` (`platform-tools`, `platforms;android-36`, `build-tools;36.0.0`), Node.js. Không cần đặt biến môi trường toàn cục — script tự đặt `JAVA_HOME` / `ANDROID_HOME`.

```bat
rem Debug, chưa nhúng máy chủ (nhập trong app lần đầu)
build-apk.cmd

rem Bản chính thức, nhúng sẵn máy chủ mặc định
build-apk.cmd -ServerUrl https://pos.baominh.vn -Release
```

Có thể gọi trực tiếp `powershell -NoProfile -ExecutionPolicy Bypass -File build-apk.ps1 ...`, hoặc trong `frontend`: `npm run apk -- -ServerUrl https://pos.baominh.vn -Release`. Tùy chọn: `-JdkHome`, `-AndroidHome`, `-OutputDir`.

Script lần lượt chạy: `npm run build` (Vite) → `npx cap sync android` → `gradlew assembleDebug|assembleRelease` → chép APK vào `release/` kèm SHA-256. `-ServerUrl` bắt buộc `https://` (trừ địa chỉ local nêu trên), tự cắt `/api`, truyền vào build qua `VITE_DEFAULT_SERVER_URL`.

**Khóa ký release:** lần build `-Release` đầu tiên (khi chưa có `frontend/android/keystore.properties`) script tự sinh `frontend/android/bao-minh-pos-release.jks` (RSA 2048, hiệu lực 10.000 ngày, alias `baominh`) và ghi mật khẩu vào `frontend/android/keystore.properties`. Hai file này **bắt buộc nằm trong `.gitignore`, không bao giờ commit/chia sẻ** (cùng với `backend/config.json`); sao lưu cả 2 file ra nơi an toàn ngoài repo (bản 2.1.5 đang lưu tại `D:\Dev\bmpos-keystore-backup\`), không xóa — mất keystore sẽ không thể cập nhật app bằng cùng chữ ký. Khi phát hành bản mới: tăng `versionCode` / `versionName` trong `frontend/android/app/build.gradle` rồi build lại bằng cùng keystore. Nếu phải tạo keystore mới (chữ ký thay đổi), người dùng phải gỡ app cũ trước khi cài bản mới.

### 10.4. Cấu hình máy in K80 trên app

1. Vào **Menu → Thiết lập máy in** ở quầy thu ngân (chấm xanh trên badge máy in = đã lưu cấu hình in). Hộp thoại **Cài đặt máy in** chỉ dành cho **quản trị viên**: tài khoản admin đang đăng nhập mở thẳng không cần nhập lại mật khẩu; tài khoản Quản lý phải nhập mật khẩu admin để mở (mật khẩu Quản lý/nhân viên bị từ chối). Trên trang Quản trị (APK), nút **Máy in** cũng chỉ hiện với admin.
2. Chọn cách kết nối:
   - **Bluetooth**: ghép đôi K80 trước trong _Cài đặt Android → Bluetooth_ (PIN thường `0000` hoặc `1234`), cấp quyền _Thiết bị lân cận / Bluetooth_ khi app hỏi, bấm **Tìm máy in đã ghép đôi** rồi chọn máy in (máy chỉ có BLE sẽ bị làm mờ, dùng tab BLE).
   - **Bluetooth BLE**: cho máy in chỉ phát BLE (không ghép đôi trong Cài đặt) — bấm **Quét Bluetooth BLE (6 giây)** rồi chọn thiết bị.
   - **USB OTG**: cắm cáp USB OTG từ K80 vào tablet/điện thoại, bấm **Tìm máy in USB**, đồng ý hộp thoại cho phép truy cập máy in USB của Android rồi chọn thiết bị.
   - **Wi-Fi / LAN (TCP)**: máy in có cổng mạng/Wi-Fi (RAW 9100) — nhập IP máy in + cổng (mặc định 9100), cùng mạng Wi-Fi với tablet.
3. Đặt **Tên máy in** dễ nhớ (ví dụ “Máy in quầy”), kiểm tra ô **Tự cắt giấy sau mỗi liên** (mặc định bật — dùng cho máy có dao cắt như **Xprinter XP-V230N_UL**; mỗi liên khách · quầy · bếp được cắt rời; mỗi liên có lề trên 7mm, **lề dưới 20mm**, trái/phải 2mm và đẩy thêm 6 dòng trước khi cắt để không cắt vào chữ). Bỏ chọn nếu máy in không có dao cắt. Bấm **In thử** để in phiếu mẫu (và cắt thử); bấm **Lưu cấu hình** để dùng cho các lần in hóa đơn/bếp/QR. Cấu hình (kết nối, tên `label`, `cutPaper`) lưu trong `localStorage` khóa `bm_printer_config` và **dùng ngay các lần sau — không cần cấu hình lại** kể cả sau khi tải lại trang/mở lại app; có nút **Xóa cấu hình** nếu muốn cấu hình lại từ đầu.
4. Các nút in trong app (thanh toán, in lại 3 liên, báo bếp, in QR, in lại hóa đơn từ Admin, **In K80 báo cáo cuối ngày**) đều đi qua máy in đã lưu. Lỗi kết nối/mất quyền được báo bằng toast tiếng Việt; không mở hộp thoại in của trình duyệt.

**Quy trình in nhiệt:** mỗi phiếu `.receipt` được dựng ẩn ở khổ 72mm (lề trên 7mm, **lề dưới 20mm**, trái/phải 2mm khi chụp) → `html2canvas` chụp ở 576 chấm (tương đương 203 dpi khổ 80mm) → nhị phân hóa ảnh xám sang 1-bit → lệnh `ESC @` + các dải `GS v 0 0 xL xH yL yH` (tối đa 128 dòng/dải) + `ESC d 6` đẩy giấy → nếu bật cắt giấy thì gửi **`GS V 0` (cắt toàn phần)** sau mỗi liên → gộp các liên thành một luồng Base64 gửi `ThermalPrinter.print`. Với hóa đơn 3 liên, **cả 3 liên được chụp trong một lần `html2canvas` duy nhất** rồi cắt canvas theo từng liên (mỗi liên vẫn là một job ESC/POS riêng có lệnh cắt); phiếu QR, phiếu bếp lẻ, báo cáo cuối ngày và phiếu in thử (một liên) được tách `.receipt` khỏi `.print-root` ẩn để chụp đúng padding/lề rồi cắt sau khi in. Nếu tắt cắt giấy, các liên được gộp thành một job không cắt. Ảnh VietQR (SVG từ `img.vietqr.io`) được tải qua backend `/api/vietqr-image` (hoặc trực tiếp nếu CORS cho phép), rasterize rồi nhúng vào phiếu; ảnh QR Shopee `/shop-qr.png` là tài nguyên nội bộ/cache. Các lệnh in xếp hàng tuần tự (không chồng lệnh); không mở ngăn kéo tiền. Lưu ý: dao cắt của Xprinter XP-V230N_UL là kiểu **cắt một điểm** (partial cut) — liên được cắt rời gần hết, còn một điểm nối nhỏ để xé nhẹ.

**Quyền Android được khai báo:** Internet, Access/Change WiFi state, Bluetooth cũ (≤ Android 11), `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` (`neverForLocation`, chỉ dùng để tìm máy in), `ACCESS_FINE_LOCATION` (≤ Android 10, cho quét BLE). Các phần cứng Bluetooth / BLE / USB host / Location đều đánh dấu `required="false"` để vẫn cài được trên tablet không có Bluetooth (dùng USB/LAN).

### 10.5. Triển khai backend online (HTTPS)

APK cần backend có HTTPS thật (chứng chỉ hợp lệ, không dùng self-signed), ví dụ `https://pos.baominh.vn`:

1. Trên VPS/máy chủ: cài Node.js ≥ 18, MySQL 8+ (hoặc dùng MySQL từ xa), copy mã nguồn, `npm run install:all`, tạo `backend/.env` (`DATABASE_URL`). **Lần chạy đầu tiên** có thể điền sẵn `backend/config.json` (thông tin quán, `markupPercent`, KiotViet thật, `demoMode: false`, và nếu muốn `adminPassword`/`managerPassword` riêng) — backend sẽ tự di trú sang MySQL `app_settings.config`, seed tài khoản admin/manager trong `app_users` rồi ghi `{}` vào `config.json`; sau đó mọi thay đổi cấu hình/tài khoản làm qua trang Admin (không sửa file JSON). Nếu không điền trước, hệ thống dùng cấu hình mặc định và tài khoản `admin` / `baominh@2026`, `manager` / `quanly@2026` (đổi ngay sau khi đăng nhập).
2. `npm run build` trong `frontend/` (backend phục vụ luôn `frontend/dist` tại cổng 4000); chạy `npm start` ở thư mục gốc (hoặc dùng PM2/systemd để giữ tiến trình).
3. Đặt reverse proxy HTTPS phía trước cổng 4000. Ví dụ **Caddy** (tự xin Let's Encrypt):
   ```
   pos.baominh.vn {
       reverse_proxy 127.0.0.1:4000
   }
   ```
   Hoặc Nginx + certbot: `proxy_pass http://127.0.0.1:4000;` kèm `client_max_body_size 2m;` và chứng chỉ TLS. Chỉ cần mở cổng 80/443 (và SSH) trên firewall.
4. Kiểm tra: `https://pos.baominh.vn/api/health` trả `{"ok":true,...}` và `https://pos.baominh.vn/api/config` trả JSON cấu hình; mở thử trên trình duyệt để xác nhận chứng chỉ hợp lệ.
5. Build APK với `-ServerUrl https://pos.baominh.vn` (hoặc nhập địa chỉ này trong app lần đầu).
6. Backend đã bật `cors()` cho mọi origin; API công khai gồm `/api/config`, `/api/catalog`, `/api/tables`, `/api/promo/validate`, `/api/orders/*`, `/api/vietqr-image`, `/api/customer-display/*`, `/api/admin/login`…; dữ liệu nhạy cảm nằm sau token admin/quản lý. Nên giới hạn IP hoặc đặt VPN cho trang `/admin` nếu cần. Trang `/customer` cũng công khai — chỉ chứa món đang chọn và QR thanh toán hiện tại.

#### 10.5.1. Chạy thử nhanh bằng Cloudflare Quick Tunnel (chưa cần tên miền riêng)

Khi chưa deploy VPS, có thể mở backend đang chạy trên máy này ra Internet qua **Cloudflare Quick Tunnel** — có ngay một tên miền HTTPS tạm dạng `https://<từ-ngẫu-nhiên>.trycloudflare.com`, không cần tài khoản Cloudflare hay cấu hình DNS:

1. Chạy backend bản production trên cổng 4000 (phục vụ luôn giao diện web đã build): `npm run build` (nếu chưa build) rồi `npm start`.
2. Chạy `start-tunnel.cmd` (hoặc `powershell -NoProfile -ExecutionPolicy Bypass -File start-tunnel.ps1`). Script kiểm tra `/api/health`, khởi động `cloudflared` (đã cài sẵn tại `C:\Program Files (x86)\cloudflared\cloudflared.exe`) trỏ tới `http://localhost:4000` và in ra URL HTTPS; URL cũng được lưu ở `.tunnel\tunnel-url.txt`.
3. Mở trên điện thoại/máy khác (kể cả 4G): `https://<...>.trycloudflare.com/` (quầy thu ngân), `https://<...>.trycloudflare.com/admin` (quản trị). Có thể dùng chính URL này làm máy chủ cho APK:
   - Nhập URL trong màn hình **Kết nối máy chủ POS** lần đầu, hoặc
   - Build APK test nhúng sẵn URL: `build-apk.cmd -ServerUrl https://<...>.trycloudflare.com -Release -OutputDir release-test` → `release-test\BaoMinh-POS-v2.1.3-release.apk` (không ghi đè APK chung trong `release/`).
4. Dừng tunnel: `stop-tunnel.cmd` (hoặc tắt `cloudflared.exe`).

Lưu ý:

- URL Quick Tunnel **đổi mỗi lần khởi động lại** tunnel; khi đó nhập URL mới trong app (nút **máy in** → **Đổi máy chủ POS**) hoặc build lại APK test.
- Tunnel chỉ hoạt động khi máy tính này bật, backend chạy ở cổng 4000 và `cloudflared` đang chạy. HTTPS được Cloudflare kết thúc ở biên; đoạn `cloudflared → localhost:4000` nằm trong máy.
- **Bảo mật:** tunnel mở cả POS lẫn `/admin` ra Internet. Đổi mật khẩu tài khoản `admin` và `manager` khỏi mặc định ngay trong **Quản trị → Người dùng** (lưu trong MySQL) trước khi dùng thử qua Internet, tạo tài khoản nhân viên ca riêng cho từng người và luôn chạy `stop-tunnel.cmd` khi xong.
- Khi có tên miền riêng đã trỏ DNS về Cloudflare, có thể dùng **Named Tunnel** ổn định: `cloudflared tunnel login` → `cloudflared tunnel create bm-pos` → `cloudflared tunnel route dns bm-pos pos.baominh.vn` → `cloudflared tunnel run --url http://localhost:4000 bm-pos` (hoặc cài `cloudflared service install` để chạy nền).

### 10.6. Kiểm thử & giới hạn hiện tại

- Đã kiểm tra: build web production, đồng bộ Capacitor, build & ký APK debug/release, manifest/quyền/plugin đăng ký bên trong APK, đối chiếu luồng in (chụp phiếu 576px, phiếu QR qua proxy), luồng web POS/Admin trên trình duyệt.
- Đã kiểm tra qua **Cloudflare Quick Tunnel**: `/api/health`, `/api/config`, `/api/catalog`, `/api/vietqr-image`, file JS/CSS và giao diện POS/Admin tải bình thường qua tên miền `trycloudflare.com`; đã build APK test nhúng sẵn URL tunnel (`release-test/BaoMinh-POS-v2.1.3-release.apk`, cùng chữ ký release).
- Đã kiểm tra bố cục bản 1.1/1.2 bằng Chrome headless ở các kích thước 853×475, 960×540, 1280×720, 1440×800, 640×360 (giả lập `html.is-native`) và 1366×768 (web): trang Tổng quan/Hóa đơn/Tồn kho, màn đăng nhập, thu ngân (chọn bàn → mở thực đơn → thêm món → hộp thanh toán) không tạo hóa đơn thử; `scrollWidth` trang bằng đúng bề rộng viewport; khung ảnh món vẫn 4:3 kể cả khi vô hiệu `aspect-ratio` để mô phỏng WebView LDPlayer cũ.
- Đã kiểm tra màn hình khách (bản 1.3): đồng bộ quầy thu ngân → `/customer` qua backend bằng Chrome headless; các trạng thái chờ / món / QR / cảm ơn ở 1280×720, 1024×600, 720×1280; APK v1.3 build thành công (plugin `CustomerDisplay` biên dịch cùng MainActivity).
- Đã kiểm tra “Món hiển thị” (bản 1.4): API lọc `/api/catalog` theo MINI MART (50/398 món, 0 món ngoài nhóm), lưu qua giao diện Admin, quầy 853×480 chỉ còn MINI MART, sau đó tự cập nhật lại đủ nhóm khi trả về “Hiển thị tất cả”; giao diện Admin xem ở 1366×820 và 853×475 (không tràn ngang).
- **Chưa kiểm thử trên thiết bị/máy in thật** (môi trường dựng APK không có thiết bị Android/giả lập và chưa kết nối trực tiếp máy in Xprinter XP-V230N_UL): cần cài APK v2.1.3 lên máy POS/tablet, đăng nhập ca bằng tài khoản nhân viên, mở menu **Thiết lập máy in** (nhập mật khẩu quản trị) kiểm tra bật **Tự cắt giấy sau mỗi liên**, bấm **In thử** để xác nhận dao cắt hoạt động, rồi in hóa đơn/báo cáo cuối ngày thật để kiểm tra tên nhân viên trên phiếu, cỡ chữ lớn, lề trên 5mm / **lề dưới 10mm** / trái-phải 2mm (chữ không còn sát đường cắt), khối QR Shopee, mẫu báo cáo cuối ngày mới, tốc độ phản hồi máy in và (nếu dùng) mẫu HTML tùy chỉnh. Logic cắt `ESC d 3` + `GS V 0` và luồng raster đã kiểm tra bằng unit test byte + giả lập plugin; thời gian in thực tế còn phụ thuộc USB/Bluetooth và cơ khí máy in. Nếu không in/cắt được hoặc vẫn chậm, xem thông báo lỗi trong app rồi gửi lại.
- **Chưa chạy APK trên máy POS 2 màn hình thật**: plugin `CustomerDisplay` đã biên dịch và có trong APK nhưng chưa kiểm chứng trên firmware POS 2 màn hình (một số máy dùng SDK riêng thay vì `Presentation` chuẩn).
- Chưa có cơ chế tự cập nhật APK; mỗi bản mới cài đè bằng file APK mới (cùng chữ ký). Chưa có bản iOS.
- Ảnh VietQR cần Internet; nếu mất mạng, phiếu QR có thể thiếu ảnh (các phần khác của hóa đơn vẫn in).

### 10.7. Màn hình khách (màn hình thứ hai) & cách thử trên giả lập

Chi tiết nghiệp vụ ở mục 4.8. Tóm tắt kỹ thuật: `/customer` là một trang web của SPA (cùng backend), poll trạng thái từ `/api/customer-display/state`. APK trên máy POS 2 màn hình dùng `CustomerDisplayPlugin` (`android.app.Presentation` + WebView) mở `${server}/customer` trên display phụ do `DisplayManager` trả về.

**Các trình giả lập Android và màn hình thứ hai:**

| Giả lập                                  | Xem được 2 màn hình riêng? | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Android Studio Emulator (AVD)**        | ✅ Có                      | Extended Controls (nút ⋯) → **Displays** → **Add secondary display** (tối đa 2 màn phụ) → chọn preset hoặc custom → **Apply changes**. Android 10+ hỗ trợ multi-display. Một số bản có display thêm không gắn cờ `FLAG_PRESENTATION`; khi đó bật thêm `Cài đặt → Hệ thống → Tùy chọn nhà phát triển → Simulate secondary displays` (màn phụ ảo dạng cửa sổ nổi, hỗ trợ `Presentation`). |
| **LDPlayer 9**                           | ❌ Không                   | Chỉ có 1 màn hình; tạo nhiều instance là nhiều máy Android riêng, không phải màn hình mở rộng. Có thể thử nội dung bằng cách mở `/customer` trên instance thứ 2 hoặc trình duyệt. Nếu bản Android 9 có `Simulate secondary displays` trong Tùy chọn nhà phát triển thì màn phụ chỉ là cửa sổ nổi.                                                                                       |
| **BlueStacks / MuMu / Nox**              | ❌ Không                   | Multi-instance = nhiều thiết bị ảo riêng biệt, không dùng được `Presentation` cho màn phụ.                                                                                                                                                                                                                                                                                              |
| **Máy POS 2 màn thật / thiết bị + HDMI** | ✅ Có                      | Android tạo display phụ; cài APK v2.1.3, app tự mở `/customer` trên màn phụ. Một số POS Trung Quốc dùng SDK riêng thay vì `Presentation` chuẩn.                                                                                                                                                                                                                                         |

**Thử nhanh bằng `/customer` trên trình duyệt (không cần 2 màn hình):**

1. Mở quầy thu ngân (APK v2.1.3 trên LDPlayer hoặc web), đăng nhập ca, và một cửa sổ trình duyệt khác (PC/điện thoại) vào `https://<server>/customer` — với tunnel hiện tại là `https://announced-turn-regular-wilderness.trycloudflare.com/customer`.
2. Vào **Quản trị → Màn hình khách** để tải lên ảnh chờ / ảnh đơn hàng (tối đa 9 ảnh mỗi nhóm; khung xem trước bên phải cập nhật ngay). Khi quầy rảnh, `/customer` phủ toàn màn hình ảnh chờ.
3. Trên quầy chọn bàn, thêm món → cửa sổ `/customer` hiện **ảnh đơn hàng bên trái + bảng món bên phải**.
4. Mở **Thanh toán** → chọn **Chuyển khoản** → `/customer` hiện thẻ QR bên phải bảng món (giữ nguyên, không nhá ảnh chờ); đóng hộp thanh toán → về bảng món. Sau khi thanh toán xong → về ảnh chờ toàn màn hình.
5. Có thể mở 2 cửa sổ cạnh nhau trên cùng màn hình, hoặc mở `/customer` trên instance LDPlayer thứ hai (LDMultiPlayer).

**Thử đúng cơ chế màn hình phụ bằng Android Studio Emulator:**

1. Cài Android Studio/Android Emulator, tạo AVD Android 10+ (nên dùng tablet ngang).
2. Chạy emulator → mở **Extended Controls** (dấu ⋯) → **Displays** → **Add secondary display** → chọn kích thước (ví dụ 1280×720 hoặc custom) → **Apply changes**; một cửa sổ màn hình phụ xuất hiện.
3. Cài APK `BaoMinh-POS-v2.1.3-release.apk` (hoặc bản test tunnel), mở app, nhập địa chỉ máy chủ nếu cần.
4. App sẽ tự gọi plugin `CustomerDisplay` và mở `/customer` trên cửa sổ màn hình phụ khi bạn thêm món / chọn chuyển khoản. Nếu emulator không nhận display mới, dùng Tùy chọn nhà phát triển → **Simulate secondary displays** như bảng trên.

Lưu ý: LDPlayer vẫn là công cụ chính để thử nhanh giao diện thu ngân; phần “đẩy đúng trang ra màn phụ” chỉ kiểm chứng được trên emulator nhiều màn hình hoặc máy POS 2 màn thật. Nếu máy POS thật không trả display phụ qua `DisplayManager` (firmware riêng), cần model máy để bổ sung cầu nối theo SDK của hãng.

---

© BẢO MINH LEGACY POS — phiên bản 2.1.3
