export interface ShortcutEntry {
  id: string;
  keys: string[];
  separator?: '+' | '/';
  desc: string;
  readOnlyDesc?: string;
  writeOnly?: boolean;
  hintLabel?: string;
}

export interface ShortcutGroup {
  id: string;
  title: string;
  items: ShortcutEntry[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    id: 'tools',
    title: 'Công cụ & khung',
    items: [
      {
        id: 'select',
        keys: ['V'],
        desc: 'Chọn, di chuyển hoặc đổi kích thước BBox',
        readOnlyDesc: 'Chọn khung',
        hintLabel: 'Chọn',
      },
      {
        id: 'draw',
        keys: ['B'],
        desc: 'Vẽ BBox mới cho Finding đang chọn',
        writeOnly: true,
        hintLabel: 'Vẽ',
      },
      {
        id: 'esc',
        keys: ['Esc'],
        desc: 'Dừng vẽ hoặc bỏ chọn khung',
        readOnlyDesc: 'Bỏ chọn khung',
      },
      {
        id: 'history',
        keys: ['Ctrl', 'Z'],
        desc: 'Hoàn tác / Ctrl + Y để làm lại chỉnh sửa BBox',
        writeOnly: true,
      },
      {
        id: 'delete',
        keys: ['Delete'],
        desc: 'Xóa BBox đang chọn (hoặc Backspace)',
        writeOnly: true,
      },
    ],
  },
  {
    id: 'viewport',
    title: 'Xem phim',
    items: [
      {
        id: 'zoom',
        keys: ['Cuộn chuột'],
        desc: 'Phóng to / thu nhỏ tại vị trí con trỏ',
      },
      {
        id: 'space-pan',
        keys: ['Space', 'Kéo'],
        separator: '+',
        desc: 'Giữ Space và kéo để di chuyển ảnh khi zoom lớn',
      },
      {
        id: 'pan',
        keys: ['H'],
        desc: 'Chuyển sang công cụ Kéo ảnh (Pan)',
      },
      {
        id: 'fit',
        keys: ['0', 'R'],
        separator: '/',
        desc: 'Đưa ảnh vừa khít khung nhìn (Fit)',
      },
      {
        id: 'invert',
        keys: ['I'],
        desc: 'Đảo ngược âm bản / dương bản phim X-quang',
      },
      {
        id: 'labels',
        keys: ['L'],
        desc: 'Hiện / ẩn nhãn RF trên ảnh',
      },
    ],
  },
  {
    id: 'navigation',
    title: 'Điều hướng',
    items: [
      {
        id: 'finding-nav',
        keys: ['↑', '↓'],
        separator: '/',
        desc: 'Chuyển nhanh giữa các Finding trên cùng ảnh',
        hintLabel: 'Finding',
      },
      {
        id: 'case-nav',
        keys: ['[', ']'],
        separator: '/',
        desc: 'Chuyển sang ca trước / ca tiếp theo',
        hintLabel: 'Ca',
      },
    ],
  },
  {
    id: 'review',
    title: 'Xác nhận nhanh',
    items: [
      {
        id: 'approve-finding',
        keys: ['1'],
        desc: 'Xác nhận Finding đang chọn',
        writeOnly: true,
      },
      {
        id: 'verify-case',
        keys: ['Ctrl', 'Enter'],
        separator: '+',
        desc: 'Xác nhận toàn bộ Finding của ca & qua ca tiếp',
        writeOnly: true,
        hintLabel: 'Hoàn tất',
      },
      {
        id: 'help',
        keys: ['?'],
        desc: 'Mở / đóng bảng phím tắt',
      },
    ],
  },
];

export function getVisibleShortcutGroups(readOnly: boolean): ShortcutGroup[] {
  return SHORTCUT_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => !readOnly || !item.writeOnly)
      .map((item) => ({
        ...item,
        desc: readOnly && item.readOnlyDesc ? item.readOnlyDesc : item.desc,
      })),
  })).filter((group) => group.items.length > 0);
}

export function getCoreHintShortcuts(readOnly: boolean): ShortcutEntry[] {
  return getVisibleShortcutGroups(readOnly)
    .flatMap((group) => group.items)
    .filter((item) => Boolean(item.hintLabel));
}
