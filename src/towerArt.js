// Cấp 1 dùng chung hình với cửa hàng và bản xem trước khi đặt tháp.
export function towerFrame(type, level) {
  return level === 1 ? type : `${type}-${level}`;
}
