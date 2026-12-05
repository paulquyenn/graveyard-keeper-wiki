# Sổ tay Graveyard Keeper

Web tra cứu Graveyard Keeper bằng tiếng Việt, dạng sơ đồ (mindmap): vật phẩm, công thức, bàn chế tạo, cây công nghệ, NPC, địa điểm.

- `scraper/` — tải dữ liệu từ Graveyard Keeper Wiki (Fandom) qua MediaWiki API và dựng đồ thị `data/graph.json`.
- `glossary/vi.*.json` — bảng thuật ngữ Anh → Việt (bản dịch nháp, cần duyệt).
- `site/` — web tĩnh (Vite + React + Cytoscape.js + MiniSearch).
- `build.sh` — chạy toàn bộ: tải dữ liệu → dựng đồ thị → tải icon → build web (dùng làm build command trên Vercel).

Dữ liệu: Graveyard Keeper Wiki, CC BY-NC-SA. Hình ảnh trong game © Lazy Bear Games / tinyBuild. Dự án phi lợi nhuận.
