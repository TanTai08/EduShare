// Lọc nội dung phản hồi kiểm duyệt hiển thị cho người đăng.
// Older AI approvals stored the policy version alongside optional PDF rewards.
export function visibleFeedback(note?: string | null) {
  return note?.replace(/^Tự duyệt theo cấu hình v\d+(?:$| (?=Thưởng PDF ))/u, '');
}
