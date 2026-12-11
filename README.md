# SnapPDF — 100% 本機離線專業 PDF 編輯器

**SnapPDF** 是一款免上傳、完全在您裝置本機運行的跨平台 PDF 工具，支援 **Windows 桌面版** 與 **手機／電腦瀏覽器（PWA 離線安裝）**。

- 🌐 **線上版 / 手機 PWA 安裝**：[https://leelide.github.io/snappdf/](https://leelide.github.io/snappdf/)
- 🔒 **隱私承諾**：所有 PDF 壓縮、合併、簽名、塗黑、辨識與轉檔皆於您的裝置記憶體內完成，**不會上傳任何檔案至外部伺服器**。

---

## 核心功能（共 14 項工具）

1. **最佳化與轉檔**
   - **壓縮 PDF**：支援「智慧壓縮（Ghostscript WASM，保留可選取文字）」與「極致轉圖壓縮」，提供 `72 / 150 / 300 DPI` 三段強度。
   - **OCR 與 Word 匯出**：整合本地 `Tesseract.js` 辨識掃描檔（繁體中文、英文、日文），並可匯出可編輯 `.docx` 與 `.txt`。
   - **圖片轉 PDF**：支援 JPG / PNG 多圖排序，提供「A4 留白」或「原圖滿版」裝訂。
   - **PDF 轉圖片**：逐頁匯出高解析 JPEG / PNG 圖片。

2. **編輯與安全防護**
   - **手寫電子簽名**：支援滑鼠與手機觸控手寫簽名（或上傳簽名圖檔），直接點擊頁面蓋印並燒錄匯出。
   - **個資塗黑遮罩（Redaction）**：框選敏感區域後以純黑光柵化燒錄，徹底銷毀底下可選取文字。
   - **密碼加密 / 解密**：支援 128-bit 開啟密碼加密與解除已知密碼保護。
   - **浮水印 / 頁首頁尾**：支援中英文文字浮水印、公司 Logo 圖片、頁首頁尾、自動頁碼與頁面底色。
   - **貝氏編號（Bates Numbering）**：支援單份或跨多份 PDF 連續專屬識別碼。

3. **頁面組織**
   - **合併與拆分**：左側縮圖拖曳調序、旋轉、刪除、勾選擷取，以及依每 N 頁自動拆分成 `.zip`。
   - **裁切白邊（CropBox）**：自訂上下左右公釐（mm）裁切邊距與即時虛線預覽。

4. **審閱與圖面測量**
   - **審閱標註**：雲朵框（Revision Cloud）、箭頭、螢光筆、文字方塊與工程圖章。
   - **比例尺測量**：支援 `1:1`、`1:50`、`1:100`、`1:200` 或自訂比例尺，量測距離、折線周長與面積。
   - **版本比較**：兩版 PDF 逐頁像素差異高亮疊圖與左右並排對照。

5. **閱讀與導覽**
   - 支援文件內文搜尋（`Ctrl+F`）、書籤目錄大綱、手形平移、旋轉視圖與快照截圖。

---

## 手機安裝方式（PWA 離線 App）

1. 用手機開啟 [https://leelide.github.io/snappdf/](https://leelide.github.io/snappdf/)
   - **iPhone**：請使用 **Safari** → 點下方「分享」→「**加入主畫面**」。
   - **Android**：請使用 **Chrome** → 點右上角選單 →「**安裝應用程式**」。
2. 安裝完成後即可從桌面獨立開啟，無網址列且支援離線使用。

---

## 本機開發與打包

```bash
# 安裝依賴
npm install

# 開發預覽
npm run dev

# 建置網頁 / PWA (輸出至 dist/)
npm run build

# 打包 Windows 免安裝執行檔 (輸出至 release/)
npm run electron:build
```

---

## 開源授權與致謝

本專案採用 **[GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE)** 授權開源，並感謝以下開源專案：

- [`@bentopdf/gs-wasm`](https://github.com/alam00000/bentopdf-gs-wasm) / **Ghostscript** (AGPL-3.0)
- [`pdfjs-dist`](https://github.com/mozilla/pdf.js) (Apache-2.0)
- [`pdf-lib`](https://github.com/Hopding/pdf-lib) (MIT)
- [`tesseract.js`](https://github.com/naptha/tesseract.js) (Apache-2.0)
- [`docx`](https://github.com/dolanmiu/docx) (MIT)
- [`jszip`](https://github.com/Stuk/jszip) (MIT / GPLv3)
- **React** / **Vite** / **Tailwind CSS** / **Electron**

> **免責聲明**：本工具所有文件處理皆於使用者裝置本機執行，開發者不對任何資料遺失或檔案內容負擔保責任；重要文件編輯前請務必自行保留備份。
