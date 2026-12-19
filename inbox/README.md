# Thêm project mới

1. Copy folder `_MAU`, đổi tên thành tên project, ví dụ `freechild`.
2. Thả file vào các folder con:

| Folder | Thả gì vào | Yêu cầu |
|---|---|---|
| `cover/` | 1 ảnh ngang 16:9 | Nên rộng từ 2560 px. Nếu chữ trên ảnh sát mép, thả thêm 1 bản vuông |
| `clip/` | 1 video của bạn | Dài bao nhiêu cũng được, Claude cắt còn tối đa 10 giây và bỏ tiếng |
| `stills/` | 3-8 ảnh | JPG, PNG, WebP hoặc TIFF. Không cần nén trước |
| `breakdown/` | Video breakdown | MP4 hoặc MOV, tối đa 60 giây, Claude tự nén và bỏ tiếng |
| | hoặc cặp ảnh trước / sau | Đặt tên `01_plate.jpg` + `01_final.jpg`, cùng kích thước. Dùng cả hai cũng được |

3. Mở `thong-tin.txt` và điền.
4. Nhắn Claude: `add freechild`.

Cần tối thiểu: các dòng có dấu * và 1 ảnh cover. Thiếu clip, breakdown hay credits vẫn lên được, bổ sung sau.

Không thả file EXR; xuất ra PNG, TIFF hoặc JPG trước.

Folder này chỉ nằm trên máy bạn: git bỏ qua mọi thứ ở đây trừ hướng dẫn và folder mẫu. Claude chỉ đọc và copy, không xoá file của bạn.
