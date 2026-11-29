// Supabase của tính năng chia sẻ. Hai giá trị này công khai theo thiết kế (khóa publishable/anon chỉ gọi được 4 hàm trong
// supabase/schema.sql). Để trống = ẩn tính năng chia sẻ. KHÔNG dán khóa secret/service_role vào đây.
// Trang công khai của tool: link chia sẻ luôn trỏ về đây khi tạo từ APK (địa chỉ nội bộ của app không mở được từ máy khác).
export const PUBLIC_PAGE = "https://vuongwork.github.io/public-tools/tools/expense-splitter/";
export const SUPABASE_URL = "https://ldeelegxlkwovxomspwl.supabase.co";
export const SUPABASE_KEY = "sb_publishable_R2Q_MKMbw5SEzTtekFW_sQ_j9PyXZ4K";
